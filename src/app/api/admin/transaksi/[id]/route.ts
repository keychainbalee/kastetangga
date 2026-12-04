import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { kategoriKas, pembayaranIuran, transaksiKas } from "@/db/schema";
import { requireAdminApi } from "@/lib/auth";
import { formatBulanSingkat } from "@/lib/iuran";
import {
  ensureAlokasiColumns,
  findDuplicatePaidMonths,
  getPengaturanIuran,
  syncPotonganIuranBulanan,
  verifyKepalaKeluargaExists,
} from "@/lib/kepala-keluarga";
import {
  parseJsonObject,
  parsePositiveIntId,
  validateTransaksiInput,
} from "@/lib/validators";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const transaksiId = parsePositiveIntId(id);
  if (!transaksiId) {
    return NextResponse.json(
      { error: "ID transaksi tidak valid." },
      { status: 400 }
    );
  }

  try {
    await ensureAlokasiColumns();

    const [existingTx] = await db
      .select({
        id: transaksiKas.id,
        tanggal: transaksiKas.tanggal,
        autoKey: transaksiKas.autoKey,
      })
      .from(transaksiKas)
      .where(eq(transaksiKas.id, transaksiId))
      .limit(1);

    if (!existingTx) {
      return NextResponse.json(
        { error: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    if (existingTx.autoKey) {
      return NextResponse.json(
        {
          error:
            "Transaksi alokasi otomatis sistem tidak dapat diubah secara manual.",
        },
        { status: 403 }
      );
    }

    const parsedBody = await parseJsonObject(request, 16384);
    if (!parsedBody.data) {
      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status }
      );
    }

    const validation = validateTransaksiInput(parsedBody.data);
    if (!validation.data) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const { tanggal, tipe, kategori, uraian, nominal, kepalaKeluargaId, bulanIuran } =
      validation.data;

    const kkValid = await verifyKepalaKeluargaExists(kepalaKeluargaId);
    if (!kkValid) {
      return NextResponse.json(
        { error: "Data kepala keluarga yang dipilih tidak ditemukan." },
        { status: 400 }
      );
    }

    if (kepalaKeluargaId !== null && bulanIuran.length > 0) {
      const duplicates = await findDuplicatePaidMonths(
        kepalaKeluargaId,
        bulanIuran,
        transaksiId
      );
      if (duplicates.length > 0) {
        const daftar = duplicates.map(formatBulanSingkat).join(", ");
        return NextResponse.json(
          {
            error: `Bulan ${daftar} sudah tercatat lunas di transaksi lain untuk kepala keluarga ini.`,
          },
          { status: 409 }
        );
      }
    }

    const pengaturan =
      kepalaKeluargaId !== null && bulanIuran.length > 0
        ? await getPengaturanIuran()
        : null;

    const updated = await db.transaction(async (tx) => {
      const oldPembayaranRows = await tx
        .select({
          bulan: pembayaranIuran.bulan,
          nominalRt: pembayaranIuran.nominalRt,
          nominalRukem: pembayaranIuran.nominalRukem,
          nominalRw: pembayaranIuran.nominalRw,
        })
        .from(pembayaranIuran)
        .where(eq(pembayaranIuran.transaksiId, transaksiId));

      const oldSnapshotMap = new Map(
        oldPembayaranRows.map((row) => [row.bulan, row])
      );

      const [updatedTx] = await tx
        .update(transaksiKas)
        .set({
          tanggal,
          tipe,
          kategori,
          uraian,
          nominal,
          kepalaKeluargaId,
        })
        .where(eq(transaksiKas.id, transaksiId))
        .returning();

      if (!updatedTx) {
        return null;
      }

      await tx
        .delete(pembayaranIuran)
        .where(eq(pembayaranIuran.transaksiId, transaksiId));

      if (kepalaKeluargaId !== null && bulanIuran.length > 0 && pengaturan) {
        await tx
          .insert(kategoriKas)
          .values([
            { nama: "Alokasi Rukem", tipe: "keluar" },
            { nama: "Alokasi RW", tipe: "keluar" },
          ])
          .onConflictDoNothing();

        await tx.insert(pembayaranIuran).values(
          bulanIuran.map((bulan) => {
            const prev = oldSnapshotMap.get(bulan);
            return {
              transaksiId,
              kepalaKeluargaId,
              bulan,
              nominalRt: prev?.nominalRt ?? pengaturan.alokasiRt,
              nominalRukem: prev?.nominalRukem ?? pengaturan.alokasiRukem,
              nominalRw: prev?.nominalRw ?? pengaturan.alokasiRw,
            };
          })
        );
      }

      const affectedMonths = [
        ...oldPembayaranRows.map((row) => row.bulan),
        ...bulanIuran,
      ];
      if (affectedMonths.length > 0) {
        await syncPotonganIuranBulanan(tx, affectedMonths);
      }

      return updatedTx;
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");

    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error("Gagal memperbarui transaksi:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui transaksi." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const transaksiId = parsePositiveIntId(id);
  if (!transaksiId) {
    return NextResponse.json(
      { error: "ID transaksi tidak valid." },
      { status: 400 }
    );
  }

  try {
    await ensureAlokasiColumns();

    const [existingTx] = await db
      .select({
        id: transaksiKas.id,
        tanggal: transaksiKas.tanggal,
        autoKey: transaksiKas.autoKey,
      })
      .from(transaksiKas)
      .where(eq(transaksiKas.id, transaksiId))
      .limit(1);

    if (!existingTx) {
      return NextResponse.json(
        { error: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    if (existingTx.autoKey) {
      return NextResponse.json(
        {
          error:
            "Transaksi alokasi otomatis sistem tidak dapat dihapus secara manual.",
        },
        { status: 403 }
      );
    }

    await db.transaction(async (tx) => {
      const oldPembayaranRows = await tx
        .select({ bulan: pembayaranIuran.bulan })
        .from(pembayaranIuran)
        .where(eq(pembayaranIuran.transaksiId, transaksiId));

      await tx
        .delete(pembayaranIuran)
        .where(eq(pembayaranIuran.transaksiId, transaksiId));

      await tx
        .delete(transaksiKas)
        .where(eq(transaksiKas.id, transaksiId));

      if (oldPembayaranRows.length > 0) {
        await syncPotonganIuranBulanan(
          tx,
          oldPembayaranRows.map((row) => row.bulan)
        );
      }
    });

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Gagal menghapus transaksi:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menghapus transaksi." },
      { status: 500 }
    );
  }
}
