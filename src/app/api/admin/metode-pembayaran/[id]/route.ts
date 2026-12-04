import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { metodePembayaran } from "@/db/schema";
import { requireAdminApi } from "@/lib/auth";
import { ensureAlokasiColumns } from "@/lib/kepala-keluarga";
import {
  parseJsonObject,
  parsePositiveIntId,
  validateMetodePembayaranInput,
} from "@/lib/validators";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const metodeId = parsePositiveIntId(id);
  if (!metodeId) {
    return NextResponse.json(
      { error: "ID metode pembayaran tidak valid." },
      { status: 400 }
    );
  }

  try {
    await ensureAlokasiColumns();

    const parsedBody = await parseJsonObject(request, 8192);
    if (!parsedBody.data) {
      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status }
      );
    }

    // Dukung toggle status aktif saja ({ aktif: boolean }) maupun update lengkap
    const keys = Object.keys(parsedBody.data);
    const isToggleOnly =
      keys.length === 1 &&
      keys[0] === "aktif" &&
      typeof parsedBody.data.aktif === "boolean";

    let updated;
    if (isToggleOnly) {
      const [row] = await db
        .update(metodePembayaran)
        .set({
          aktif: parsedBody.data.aktif ? 1 : 0,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(metodePembayaran.id, metodeId))
        .returning();
      updated = row;
    } else {
      const validation = validateMetodePembayaranInput(parsedBody.data);
      if (!validation.data) {
        return NextResponse.json({ error: validation.error }, { status: 400 });
      }

      const [row] = await db
        .update(metodePembayaran)
        .set({
          jenis: validation.data.jenis,
          provider: validation.data.provider,
          nomor: validation.data.nomor,
          atasNama: validation.data.atasNama,
          aktif: validation.data.aktif ? 1 : 0,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(metodePembayaran.id, metodeId))
        .returning();
      updated = row;
    }

    if (!updated) {
      return NextResponse.json(
        { error: "Metode pembayaran tidak ditemukan." },
        { status: 404 }
      );
    }

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");

    return NextResponse.json({
      data: {
        id: updated.id,
        jenis: updated.jenis,
        provider: updated.provider,
        nomor: updated.nomor,
        atasNama: updated.atasNama,
        aktif: updated.aktif === 1,
      },
    });
  } catch (err) {
    console.error("Gagal memperbarui metode pembayaran:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui metode pembayaran." },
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
  const metodeId = parsePositiveIntId(id);
  if (!metodeId) {
    return NextResponse.json(
      { error: "ID metode pembayaran tidak valid." },
      { status: 400 }
    );
  }

  try {
    await ensureAlokasiColumns();

    const [deleted] = await db
      .delete(metodePembayaran)
      .where(eq(metodePembayaran.id, metodeId))
      .returning({ id: metodePembayaran.id });

    if (!deleted) {
      return NextResponse.json(
        { error: "Metode pembayaran tidak ditemukan." },
        { status: 404 }
      );
    }

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Gagal menghapus metode pembayaran:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menghapus metode pembayaran." },
      { status: 500 }
    );
  }
}
