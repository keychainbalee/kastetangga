import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/db";
import { kepalaKeluarga } from "@/db/schema";
import { requireAdminApi } from "@/lib/auth";
import { getPengaturanIuran } from "@/lib/kepala-keluarga";
import {
  parseJsonObject,
  validateKepalaKeluargaInput,
} from "@/lib/validators";

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const parsedBody = await parseJsonObject(request, 8192);
    if (!parsedBody.data) {
      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status }
      );
    }

    const validation = validateKepalaKeluargaInput(parsedBody.data);
    if (!validation.data) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const pengaturan = await getPengaturanIuran();
    const mulaiIuranBulan =
      validation.data.mulaiIuranBulan ?? pengaturan.mulaiPeriodeBulan;

    const [created] = await db
      .insert(kepalaKeluarga)
      .values({
        namaKepalaKeluarga: validation.data.namaKepalaKeluarga,
        namaRumah: validation.data.namaRumah,
        blok: validation.data.blok,
        mulaiIuranBulan,
      })
      .returning();

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");

    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    console.error("Gagal menambah kepala keluarga:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan data kepala keluarga." },
      { status: 500 }
    );
  }
}
