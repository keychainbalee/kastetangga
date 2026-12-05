import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { setoranWajib } from "@/db/schema";
import { requireAdminApi } from "@/lib/auth";
import {
  ensureAlokasiColumns,
  syncPotonganIuranBulanan,
} from "@/lib/kepala-keluarga";
import {
  isValidYearMonthInRange,
  parseJsonObject,
  validateSetoranWajibInput,
} from "@/lib/validators";

/**
 * Mencatat status penyetoran fisik ke Rukem/RW.
 * - Untuk bulan berjalan/lampau: murni pengingat (tidak membuat baris pengeluaran dobel di Buku Kas).
 * - Untuk bulan mendatang ("Setor Lebih Awal"): otomatis memunculkan baris pengeluaran di Buku Kas
 *   pada tanggal setor (dan tidak dobel saat bulannya tiba); otomatis dihapus bila dibatalkan sebelum jatuh tempo.
 */
export async function PUT(request: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await ensureAlokasiColumns();

    const parsedBody = await parseJsonObject(request, 8192);
    if (!parsedBody.data) {
      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status }
      );
    }

    const validation = validateSetoranWajibInput(parsedBody.data);
    if (!validation.data) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const { bulan, tujuan, nominalDisetor, tanggalSetor, penerima, catatan } =
      validation.data;

    const saved = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: setoranWajib.id })
        .from(setoranWajib)
        .where(
          and(eq(setoranWajib.bulan, bulan), eq(setoranWajib.tujuan, tujuan))
        )
        .limit(1);

      let result;
      if (existing) {
        const [updated] = await tx
          .update(setoranWajib)
          .set({
            nominalDisetor,
            tanggalSetor,
            penerima,
            catatan,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(setoranWajib.id, existing.id))
          .returning();
        result = updated;
      } else {
        const [created] = await tx
          .insert(setoranWajib)
          .values({
            bulan,
            tujuan,
            nominalDisetor,
            tanggalSetor,
            penerima,
            catatan,
          })
          .returning();
        result = created;
      }

      await syncPotonganIuranBulanan(tx, [bulan]);

      return result;
    });

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");

    return NextResponse.json({ data: saved });
  } catch (err) {
    console.error("Gagal menyimpan status setoran wajib:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan data penyetoran." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await ensureAlokasiColumns();

    const url = new URL(request.url);
    const bulan = (url.searchParams.get("bulan") ?? "").trim();
    const tujuan = url.searchParams.get("tujuan");

    if (!isValidYearMonthInRange(bulan) || (tujuan !== "rukem" && tujuan !== "rw")) {
      return NextResponse.json(
        { error: "Parameter bulan atau tujuan setoran tidak valid." },
        { status: 400 }
      );
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(setoranWajib)
        .where(
          and(eq(setoranWajib.bulan, bulan), eq(setoranWajib.tujuan, tujuan))
        );

      await syncPotonganIuranBulanan(tx, [bulan]);
    });

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Gagal membatalkan status setoran wajib:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat membatalkan status penyetoran." },
      { status: 500 }
    );
  }
}
