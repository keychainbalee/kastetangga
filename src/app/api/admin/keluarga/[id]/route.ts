import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { kepalaKeluarga, pembayaranIuran } from "@/db/schema";
import { requireAdminApi } from "@/lib/auth";
import {
  ensureAlokasiColumns,
  syncPotonganIuranBulanan,
} from "@/lib/kepala-keluarga";
import {
  parseJsonObject,
  parsePositiveIntId,
  validateKepalaKeluargaInput,
} from "@/lib/validators";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const keluargaId = parsePositiveIntId(id);
  if (!keluargaId) {
    return NextResponse.json({ error: "ID kepala keluarga tidak valid." }, { status: 400 });
  }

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

    const [updated] = await db
      .update(kepalaKeluarga)
      .set(validation.data)
      .where(eq(kepalaKeluarga.id, keluargaId))
      .returning();

    if (!updated) {
      return NextResponse.json(
        { error: "Data kepala keluarga tidak ditemukan." },
        { status: 404 }
      );
    }

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");
    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error("Gagal memperbarui data kepala keluarga:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui data kepala keluarga." },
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
  const keluargaId = parsePositiveIntId(id);
  if (!keluargaId) {
    return NextResponse.json({ error: "ID kepala keluarga tidak valid." }, { status: 400 });
  }

  try {
    await ensureAlokasiColumns();

    const deleted = await db.transaction(async (tx) => {
      const oldPembayaranRows = await tx
        .select({ bulan: pembayaranIuran.bulan })
        .from(pembayaranIuran)
        .where(eq(pembayaranIuran.kepalaKeluargaId, keluargaId));

      const [deletedRow] = await tx
        .delete(kepalaKeluarga)
        .where(eq(kepalaKeluarga.id, keluargaId))
        .returning({ id: kepalaKeluarga.id });

      if (!deletedRow) return null;

      if (oldPembayaranRows.length > 0) {
        await syncPotonganIuranBulanan(
          tx,
          oldPembayaranRows.map((row) => row.bulan)
        );
      }

      return deletedRow;
    });

    if (!deleted) {
      return NextResponse.json(
        { error: "Data kepala keluarga tidak ditemukan." },
        { status: 404 }
      );
    }

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Gagal menghapus data kepala keluarga:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menghapus data kepala keluarga." },
      { status: 500 }
    );
  }
}
