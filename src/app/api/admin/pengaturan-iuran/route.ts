import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { kategoriKas, pengaturanIuran } from "@/db/schema";
import { requireAdminApi } from "@/lib/auth";
import {
  ensureAlokasiColumns,
  syncSemuaPotonganIuran,
} from "@/lib/kepala-keluarga";
import {
  parseJsonObject,
  validatePengaturanIuranInput,
} from "@/lib/validators";

export async function PATCH(request: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    await ensureAlokasiColumns();

    const parsedBody = await parseJsonObject(request, 4096);
    if (!parsedBody.data) {
      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status }
      );
    }

    const validation = validatePengaturanIuranInput(parsedBody.data);
    if (!validation.data) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const saved = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: pengaturanIuran.id })
        .from(pengaturanIuran)
        .limit(1);

      let result;
      if (existing) {
        const [updated] = await tx
          .update(pengaturanIuran)
          .set({
            nominalPerBulan: validation.data!.nominalPerBulan,
            alokasiRt: validation.data!.alokasiRt,
            alokasiRukem: validation.data!.alokasiRukem,
            alokasiRw: validation.data!.alokasiRw,
            mulaiPeriodeBulan: validation.data!.mulaiPeriodeBulan,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(pengaturanIuran.id, existing.id))
          .returning();
        result = updated;
      } else {
        const [created] = await tx
          .insert(pengaturanIuran)
          .values(validation.data!)
          .returning();
        result = created;
      }

      await tx
        .insert(kategoriKas)
        .values([
          { nama: "Alokasi Rukem", tipe: "keluar" },
          { nama: "Alokasi RW", tipe: "keluar" },
        ])
        .onConflictDoNothing();

      await syncSemuaPotonganIuran(tx);

      return result;
    });

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");
    return NextResponse.json({ data: saved });
  } catch (err) {
    console.error("Gagal memperbarui pengaturan iuran:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan pengaturan iuran." },
      { status: 500 }
    );
  }
}
