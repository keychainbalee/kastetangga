import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { metodePembayaran, pengaturanIuran } from "@/db/schema";
import { requireAdminApi } from "@/lib/auth";
import {
  DEFAULT_ALOKASI_RT,
  DEFAULT_ALOKASI_RUKEM,
  DEFAULT_ALOKASI_RW,
  DEFAULT_MULAI_BULAN,
  DEFAULT_TARIF_IURAN,
} from "@/lib/iuran";
import { ensureAlokasiColumns } from "@/lib/kepala-keluarga";
import {
  parseJsonObject,
  validateCreateMetodePembayaranBatchInput,
  validateKonfirmasiWaInput,
} from "@/lib/validators";

/**
 * Menambahkan 1 atau lebih metode pembayaran tujuan transfer (No Rekening Bank atau E-Wallet DANA/GoPay/ShopeePay).
 */
export async function POST(request: Request) {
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

    const validation = validateCreateMetodePembayaranBatchInput(parsedBody.data);
    if (!validation.data) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const createdRows = await db.transaction(async (tx) => {
      return tx
        .insert(metodePembayaran)
        .values(
          validation.data!.map((item) => ({
            jenis: item.jenis,
            provider: item.provider,
            nomor: item.nomor,
            atasNama: item.atasNama,
            aktif: item.aktif ? 1 : 0,
          }))
        )
        .returning();
    });

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");

    return NextResponse.json(
      {
        data: createdRows.map((row) => ({
          id: row.id,
          jenis: row.jenis,
          provider: row.provider,
          nomor: row.nomor,
          atasNama: row.atasNama,
          aktif: row.aktif === 1,
        })),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Gagal menambah metode pembayaran:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan metode pembayaran." },
      { status: 500 }
    );
  }
}

/**
 * Memperbarui informasi kontak WhatsApp konfirmasi pembayaran.
 */
export async function PUT(request: Request) {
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

    const validation = validateKonfirmasiWaInput(parsedBody.data);
    if (!validation.data) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const [existing] = await db
      .select({ id: pengaturanIuran.id })
      .from(pengaturanIuran)
      .limit(1);

    let saved;
    if (existing) {
      const [updated] = await db
        .update(pengaturanIuran)
        .set({
          waNamaPenerima: validation.data.waNamaPenerima,
          waJabatan: validation.data.waJabatan,
          waNomor: validation.data.waNomor,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(pengaturanIuran.id, existing.id))
        .returning();
      saved = updated;
    } else {
      const [created] = await db
        .insert(pengaturanIuran)
        .values({
          nominalPerBulan: DEFAULT_TARIF_IURAN,
          alokasiRt: DEFAULT_ALOKASI_RT,
          alokasiRukem: DEFAULT_ALOKASI_RUKEM,
          alokasiRw: DEFAULT_ALOKASI_RW,
          mulaiPeriodeBulan: DEFAULT_MULAI_BULAN,
          waNamaPenerima: validation.data.waNamaPenerima,
          waJabatan: validation.data.waJabatan,
          waNomor: validation.data.waNomor,
        })
        .returning();
      saved = created;
    }

    revalidateTag("kas-data", { expire: 0 });
    revalidatePath("/kas");
    revalidatePath("/admin");

    return NextResponse.json({ data: saved });
  } catch (err) {
    console.error("Gagal memperbarui kontak konfirmasi WhatsApp:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan kontak WhatsApp." },
      { status: 500 }
    );
  }
}
