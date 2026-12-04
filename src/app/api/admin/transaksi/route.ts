import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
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
import { parseJsonObject, validateTransaksiInput } from "@/lib/validators";

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await ensureAlokasiColumns();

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
        bulanIuran
      );
      if (duplicates.length > 0) {
        const daftar = duplicates.map(formatBulanSingkat).join(", ");
        return NextResponse.json(
          {
            error: `Bulan ${daftar} sudah tercatat lunas untuk kepala keluarga ini.`,
          },
          { status: 409 }
        );
      }
    }

    const pengaturan =
      kepalaKeluargaId !== null && bulanIuran.length > 0
        ? await getPengaturanIuran()
        : null;

    const created = await db.transaction(async (tx) => {
      const [insertedTx] = await tx
        .insert(transaksiKas)
        .values({
          tanggal,
          tipe,
          kategori,
          uraian,
          nominal,
          kepalaKeluargaId,
        })
        .returning();

      if (kepalaKeluargaId !== null && bulanIuran.length > 0 && pengaturan) {
        await tx
          .insert(kategoriKas)
          .values([
            { nama: "Alokasi Rukem", tipe: "keluar" },
            { nama: "Alokasi RW", tipe: "keluar" },
          ])
          .onConflictDoNothing();

        await tx.insert(pembayaranIuran).values(
          bulanIuran.map((bulan) => ({
            transaksiId: insertedTx.id,
            kepalaKeluargaId,
            bulan,
            nominalRt: pengaturan.alokasiRt,
            nominalRukem: pengaturan.alokasiRukem,
            nominalRw: pengaturan.alokasiRw,
          }))
        );

        await syncPotonganIuranBulanan(tx, bulanIuran);
      }

      return insertedTx;
    });

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");

    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    console.error("Gagal menambah transaksi:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan transaksi." },
      { status: 500 }
    );
  }
}
