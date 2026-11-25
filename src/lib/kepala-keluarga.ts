import { and, eq, inArray, like, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  kepalaKeluarga,
  pembayaranIuran,
  pengaturanIuran,
  transaksiKas,
} from "@/db/schema";
import {
  DEFAULT_ALOKASI_RT,
  DEFAULT_ALOKASI_RUKEM,
  DEFAULT_ALOKASI_RW,
  DEFAULT_MULAI_BULAN,
  DEFAULT_TARIF_IURAN,
  formatBulanLengkap,
  isValidBulan,
  type PengaturanAlokasiIuran,
} from "./iuran";

type DbExecutor =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];

let alokasiSchemaReady = false;
let alokasiSchemaPromise: Promise<void> | null = null;

/**
 * Memastikan kolom alokasi & potongan otomatis tersedia di database (idempoten, jalan sekali per proses)
 * sehingga aplikasi tetap berjalan mulus meskipun `npx drizzle-kit push` belum dijalankan.
 */
export async function ensureAlokasiColumns(): Promise<void> {
  if (alokasiSchemaReady) return;
  if (alokasiSchemaPromise) return alokasiSchemaPromise;

  alokasiSchemaPromise = (async () => {
    const tableColumns: Array<{
      table: string;
      columns: Array<{ name: string; ddl: string }>;
    }> = [
      {
        table: "transaksi_kas",
        columns: [
          {
            name: "auto_key",
            ddl: "ALTER TABLE transaksi_kas ADD COLUMN auto_key text",
          },
        ],
      },
      {
        table: "pembayaran_iuran",
        columns: [
          {
            name: "nominal_rt",
            ddl: "ALTER TABLE pembayaran_iuran ADD COLUMN nominal_rt integer NOT NULL DEFAULT 10000",
          },
          {
            name: "nominal_rukem",
            ddl: "ALTER TABLE pembayaran_iuran ADD COLUMN nominal_rukem integer NOT NULL DEFAULT 7000",
          },
          {
            name: "nominal_rw",
            ddl: "ALTER TABLE pembayaran_iuran ADD COLUMN nominal_rw integer NOT NULL DEFAULT 3000",
          },
        ],
      },
      {
        table: "pengaturan_iuran",
        columns: [
          {
            name: "alokasi_rt",
            ddl: "ALTER TABLE pengaturan_iuran ADD COLUMN alokasi_rt integer NOT NULL DEFAULT 10000",
          },
          {
            name: "alokasi_rukem",
            ddl: "ALTER TABLE pengaturan_iuran ADD COLUMN alokasi_rukem integer NOT NULL DEFAULT 7000",
          },
          {
            name: "alokasi_rw",
            ddl: "ALTER TABLE pengaturan_iuran ADD COLUMN alokasi_rw integer NOT NULL DEFAULT 3000",
          },
        ],
      },
    ];

    for (const spec of tableColumns) {
      const existingCols = new Set<string>();
      try {
        const rows = await db.all<{ name: string }>(
          sql.raw(`PRAGMA table_info(${spec.table})`)
        );
        for (const r of rows) {
          if (r && typeof r.name === "string") {
            existingCols.add(r.name);
          }
        }
      } catch {
        // Lanjut coba ALTER dengan penanganan duplicate column
      }

      for (const col of spec.columns) {
        if (existingCols.has(col.name)) continue;
        try {
          await db.run(sql.raw(col.ddl));
        } catch (err) {
          const msg = [
            err instanceof Error ? err.message : String(err),
            err instanceof Error && "cause" in err && err.cause instanceof Error
              ? err.cause.message
              : "",
          ]
            .join(" ")
            .toLowerCase();
          if (!msg.includes("duplicate column")) {
            throw err;
          }
        }
      }
    }

    await db.run(
      sql.raw(`CREATE TABLE IF NOT EXISTS setoran_wajib (
        id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
        bulan text NOT NULL,
        tujuan text NOT NULL,
        nominal_disetor integer NOT NULL,
        tanggal_setor text NOT NULL,
        penerima text,
        catatan text,
        updated_at text
      )`)
    );
    await db.run(
      sql.raw(
        `CREATE UNIQUE INDEX IF NOT EXISTS setoran_wajib_bulan_tujuan_idx ON setoran_wajib (bulan, tujuan)`
      )
    );

    // Perbarui format uraian lama ("Potongan Otomatis ... (X bln iuran)") bila masih ada di DB
    try {
      const legacyAutoRows = await db
        .select({ id: transaksiKas.id })
        .from(transaksiKas)
        .where(
          and(
            like(transaksiKas.autoKey, "auto:%"),
            like(transaksiKas.uraian, "Potongan Otomatis %")
          )
        )
        .limit(1);

      if (legacyAutoRows.length > 0) {
        await syncSemuaPotonganIuran(db);
      }
    } catch {
      // Abaikan jika gagal memeriksa uraian lama
    }

    alokasiSchemaReady = true;
  })().catch((err) => {
    alokasiSchemaPromise = null;
    throw err;
  });

  return alokasiSchemaPromise;
}

/**
 * Memastikan kepalaKeluargaId valid dan ada di database jika dipilih.
 */
export async function verifyKepalaKeluargaExists(
  kepalaKeluargaId: number | null
): Promise<boolean> {
  if (kepalaKeluargaId === null) return true;

  const [row] = await db
    .select({ id: kepalaKeluarga.id })
    .from(kepalaKeluarga)
    .where(eq(kepalaKeluarga.id, kepalaKeluargaId))
    .limit(1);

  return Boolean(row);
}

/**
 * Mengecek apakah ada bulan iuran yang sudah lunas pada transaksi lain untuk kepala keluarga terkait.
 */
export async function findDuplicatePaidMonths(
  kepalaKeluargaId: number,
  bulanIuran: string[],
  excludeTransaksiId?: number
): Promise<string[]> {
  if (bulanIuran.length === 0) return [];

  const conditions = [
    eq(pembayaranIuran.kepalaKeluargaId, kepalaKeluargaId),
    inArray(pembayaranIuran.bulan, bulanIuran),
  ];

  if (excludeTransaksiId !== undefined) {
    conditions.push(ne(pembayaranIuran.transaksiId, excludeTransaksiId));
  }

  const rows = await db
    .select({ bulan: pembayaranIuran.bulan })
    .from(pembayaranIuran)
    .where(and(...conditions));

  return rows.map((r) => r.bulan).sort();
}

/**
 * Mengambil pengaturan standar iuran RT beserta rincian alokasi (RT, Rukem, RW).
 */
export async function getPengaturanIuran(): Promise<PengaturanAlokasiIuran> {
  try {
    const [row] = await db
      .select({
        nominalPerBulan: pengaturanIuran.nominalPerBulan,
        alokasiRt: pengaturanIuran.alokasiRt,
        alokasiRukem: pengaturanIuran.alokasiRukem,
        alokasiRw: pengaturanIuran.alokasiRw,
        mulaiPeriodeBulan: pengaturanIuran.mulaiPeriodeBulan,
      })
      .from(pengaturanIuran)
      .limit(1);

    if (row) {
      const sumAlokasi = row.alokasiRt + row.alokasiRukem + row.alokasiRw;
      return {
        nominalPerBulan: sumAlokasi > 0 ? sumAlokasi : row.nominalPerBulan,
        alokasiRt: row.alokasiRt,
        alokasiRukem: row.alokasiRukem,
        alokasiRw: row.alokasiRw,
        mulaiPeriodeBulan: row.mulaiPeriodeBulan,
      };
    }
  } catch {
    // Fallback default bila baris/kolom pengaturan belum dibuat
  }

  return {
    nominalPerBulan: DEFAULT_TARIF_IURAN,
    alokasiRt: DEFAULT_ALOKASI_RT,
    alokasiRukem: DEFAULT_ALOKASI_RUKEM,
    alokasiRw: DEFAULT_ALOKASI_RW,
    mulaiPeriodeBulan: DEFAULT_MULAI_BULAN,
  };
}

async function upsertOrDeleteAutoRow(
  executor: DbExecutor,
  params: {
    autoKey: string;
    tanggal: string;
    kategori: string;
    uraian: string;
    nominal: number;
  }
) {
  const existingRows = await executor
    .select({ id: transaksiKas.id })
    .from(transaksiKas)
    .where(eq(transaksiKas.autoKey, params.autoKey));

  if (params.nominal <= 0) {
    if (existingRows.length > 0) {
      await executor
        .delete(transaksiKas)
        .where(eq(transaksiKas.autoKey, params.autoKey));
    }
    return;
  }

  if (existingRows.length > 0) {
    const [primary, ...duplicates] = existingRows;
    await executor
      .update(transaksiKas)
      .set({
        tanggal: params.tanggal,
        tipe: "keluar",
        kategori: params.kategori,
        uraian: params.uraian,
        nominal: params.nominal,
        kepalaKeluargaId: null,
      })
      .where(eq(transaksiKas.id, primary.id));

    if (duplicates.length > 0) {
      await executor.delete(transaksiKas).where(
        inArray(
          transaksiKas.id,
          duplicates.map((d) => d.id)
        )
      );
    }
  } else {
    await executor.insert(transaksiKas).values({
      tanggal: params.tanggal,
      tipe: "keluar",
      kategori: params.kategori,
      uraian: params.uraian,
      nominal: params.nominal,
      kepalaKeluargaId: null,
      autoKey: params.autoKey,
    });
  }
}

/**
 * Menyinkronkan 2 baris Kas Keluar otomatis (Alokasi Rukem & Alokasi RW)
 * untuk setiap bulan transaksi uang masuk (YYYY-MM) yang terpengaruh.
 */
export async function syncPotonganIuranBulanan(
  executor: DbExecutor,
  ymList: string[]
): Promise<void> {
  const uniqueYms = Array.from(
    new Set(ymList.map((ym) => ym.trim()).filter(isValidBulan))
  );

  for (const ym of uniqueYms) {
    const rows = await executor
      .select({
        tanggal: transaksiKas.tanggal,
        kepalaKeluargaId: pembayaranIuran.kepalaKeluargaId,
        nominalRukem: pembayaranIuran.nominalRukem,
        nominalRw: pembayaranIuran.nominalRw,
      })
      .from(pembayaranIuran)
      .innerJoin(
        transaksiKas,
        eq(pembayaranIuran.transaksiId, transaksiKas.id)
      )
      .where(
        and(
          eq(transaksiKas.tipe, "masuk"),
          like(transaksiKas.tanggal, `${ym}-%`)
        )
      );

    const jumlahIuran = rows.length;
    const kkSet = new Set<number>();
    let totalRukem = 0;
    let totalRw = 0;
    let latestTanggal = `${ym}-01`;

    for (const r of rows) {
      kkSet.add(r.kepalaKeluargaId);
      totalRukem += r.nominalRukem;
      totalRw += r.nominalRw;
      if (r.tanggal > latestTanggal) {
        latestTanggal = r.tanggal;
      }
    }

    const jumlahKk = kkSet.size;
    const labelBulan = formatBulanLengkap(ym);
    const ringkasanBayar = `${jumlahKk} KK • ${jumlahIuran}× iuran`;

    await upsertOrDeleteAutoRow(executor, {
      autoKey: `auto:rukem:${ym}`,
      tanggal: latestTanggal,
      kategori: "Alokasi Rukem",
      uraian: `Setoran Wajib Rukem — ${labelBulan} (${ringkasanBayar})`,
      nominal: jumlahIuran > 0 ? totalRukem : 0,
    });

    await upsertOrDeleteAutoRow(executor, {
      autoKey: `auto:rw:${ym}`,
      tanggal: latestTanggal,
      kategori: "Alokasi RW",
      uraian: `Setoran Wajib Kas RW — ${labelBulan} (${ringkasanBayar})`,
      nominal: jumlahIuran > 0 ? totalRw : 0,
    });
  }
}

/**
 * Menyinkronkan seluruh bulan yang pernah memiliki pembayaran iuran atau baris otomatis.
 */
export async function syncSemuaPotonganIuran(
  executor: DbExecutor
): Promise<void> {
  const [txRows, autoRows] = await Promise.all([
    executor
      .select({ tanggal: transaksiKas.tanggal })
      .from(pembayaranIuran)
      .innerJoin(
        transaksiKas,
        eq(pembayaranIuran.transaksiId, transaksiKas.id)
      ),
    executor
      .select({ autoKey: transaksiKas.autoKey })
      .from(transaksiKas)
      .where(like(transaksiKas.autoKey, "auto:%")),
  ]);

  const ymSet = new Set<string>();
  for (const r of txRows) {
    const ym = r.tanggal.slice(0, 7);
    if (isValidBulan(ym)) ymSet.add(ym);
  }
  for (const a of autoRows) {
    const parts = a.autoKey?.split(":");
    const ym = parts?.[2];
    if (ym && isValidBulan(ym)) ymSet.add(ym);
  }

  if (ymSet.size > 0) {
    await syncPotonganIuranBulanan(executor, Array.from(ymSet));
  }
}
