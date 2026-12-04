import { and, eq, inArray, like, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  kategoriKas,
  kepalaKeluarga,
  metodePembayaran,
  pembayaranIuran,
  pengaturanIuran,
  transaksiKas,
} from "@/db/schema";
import { DEFAULT_REKENING_BANK } from "./pembayaran-config";
import {
  buildSetoranAutoKey,
  buildSetoranAutoUraian,
  DEFAULT_ALOKASI_RT,
  DEFAULT_ALOKASI_RUKEM,
  DEFAULT_ALOKASI_RW,
  DEFAULT_MULAI_BULAN,
  DEFAULT_TARIF_IURAN,
  getCurrentYearMonth,
  getSetoranAutoKategori,
  isValidBulan,
  resolveTanggalAutoBulan,
  type PengaturanAlokasiIuran,
} from "./iuran";

type DbExecutor =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];

let alokasiSchemaReady = false;
let alokasiSchemaPromise: Promise<void> | null = null;
let lastSyncedAutoYm: string | null = null;
let monthRolloverSyncPromise: Promise<void> | null = null;

/**
 * Memastikan kolom alokasi & potongan otomatis tersedia di database (idempoten, jalan sekali per proses)
 * sehingga aplikasi tetap berjalan mulus meskipun `npx drizzle-kit push` belum dijalankan.
 */
export async function ensureAlokasiColumns(): Promise<void> {
  if (alokasiSchemaReady) {
    const currentYm = getCurrentYearMonth();
    if (lastSyncedAutoYm !== currentYm) {
      if (!monthRolloverSyncPromise) {
        monthRolloverSyncPromise = (async () => {
          try {
            await syncSemuaPotonganIuran(db, currentYm);
            lastSyncedAutoYm = currentYm;
          } finally {
            monthRolloverSyncPromise = null;
          }
        })();
      }
      await monthRolloverSyncPromise;
    }
    return;
  }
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
          {
            name: "wa_nama_penerima",
            ddl: "ALTER TABLE pengaturan_iuran ADD COLUMN wa_nama_penerima text NOT NULL DEFAULT 'Irfan Pambudi'",
          },
          {
            name: "wa_jabatan",
            ddl: "ALTER TABLE pengaturan_iuran ADD COLUMN wa_jabatan text NOT NULL DEFAULT 'Bendahara Kas RT 05'",
          },
          {
            name: "wa_nomor",
            ddl: "ALTER TABLE pengaturan_iuran ADD COLUMN wa_nomor text NOT NULL DEFAULT '0895-2484-0719'",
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

    // Pastikan tabel metode_pembayaran tersedia; isi rekening default hanya jika tabel baru pertama kali dibuat
    let metodeTableExisted = false;
    try {
      const existingTbl = await db.all<{ name: string }>(
        sql.raw(
          `SELECT name FROM sqlite_master WHERE type='table' AND name='metode_pembayaran'`
        )
      );
      metodeTableExisted = existingTbl.length > 0;
    } catch {
      metodeTableExisted = false;
    }

    await db.run(
      sql.raw(`CREATE TABLE IF NOT EXISTS metode_pembayaran (
        id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
        jenis text NOT NULL,
        provider text NOT NULL,
        nomor text NOT NULL,
        atas_nama text NOT NULL,
        aktif integer NOT NULL DEFAULT 1,
        created_at text,
        updated_at text
      )`)
    );

    if (!metodeTableExisted) {
      try {
        const countRows = await db
          .select({ id: metodePembayaran.id })
          .from(metodePembayaran)
          .limit(1);
        if (countRows.length === 0) {
          await db.insert(metodePembayaran).values({
            jenis: DEFAULT_REKENING_BANK.jenis,
            provider: DEFAULT_REKENING_BANK.provider,
            nomor: DEFAULT_REKENING_BANK.nomor,
            atasNama: DEFAULT_REKENING_BANK.atasNama,
            aktif: 1,
          });
        }
      } catch {
        // Abaikan jika gagal mengisi default awal
      }
    }

    // Sinkronkan baris otomatis (auto:rukem:* & auto:rw:*) per bulan iuran (bulan <= bulan berjalan)
    try {
      const currentYm = getCurrentYearMonth();
      await syncSemuaPotonganIuran(db, currentYm);
      lastSyncedAutoYm = currentYm;
    } catch {
      // Abaikan jika gagal menyinkronkan saat inisialisasi awal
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
        createdAt: new Date().toISOString(),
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
 * berdasarkan bulan iuran (`pembayaran_iuran.bulan`) untuk setiap bulan yang terpengaruh.
 *
 * Aturan:
 * - Hanya bulan iuran yang sudah tiba (`ym <= currentYm`) yang dibuat baris otomatisnya di Buku Kas.
 * - Uang muka untuk bulan mendatang (`ym > currentYm`) TIDAK masuk ke bulan input dan belum muncul
 *   di Buku Kas hingga bulan tersebut tiba.
 * - Tanggal baris otomatis mengikuti tanggal inputan transaksi iuran terbaru di dalam bulan `ym`;
 *   jika belum ada inputan di dalam bulan `ym` (uang muka dari bulan sebelumnya), dipakai tanggal 1 (`${ym}-01`).
 * - Tab Setoran Wajib hanya berfungsi sebagai pengingat dan tidak memengaruhi baris otomatis ini.
 */
export async function syncPotonganIuranBulanan(
  executor: DbExecutor,
  ymList: string[],
  currentYm: string = getCurrentYearMonth()
): Promise<void> {
  const uniqueYms = Array.from(
    new Set(ymList.map((ym) => ym.trim()).filter(isValidBulan))
  );

  if (uniqueYms.length === 0) return;

  let ensuredCategories = false;

  for (const ym of uniqueYms) {
    const rukemKey = buildSetoranAutoKey("rukem", ym);
    const rwKey = buildSetoranAutoKey("rw", ym);
    const fallbackTanggalBulan = `${ym}-01`;

    // Bulan mendatang (uang muka): jangan tampilkan di Buku Kas sebelum bulannya tiba
    if (ym > currentYm) {
      await upsertOrDeleteAutoRow(executor, {
        autoKey: rukemKey,
        tanggal: fallbackTanggalBulan,
        kategori: getSetoranAutoKategori("rukem"),
        uraian: "",
        nominal: 0,
      });
      await upsertOrDeleteAutoRow(executor, {
        autoKey: rwKey,
        tanggal: fallbackTanggalBulan,
        kategori: getSetoranAutoKategori("rw"),
        uraian: "",
        nominal: 0,
      });
      continue;
    }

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
        and(eq(transaksiKas.tipe, "masuk"), eq(pembayaranIuran.bulan, ym))
      );

    const kkSet = new Set<number>();
    const txDates: string[] = [];
    let totalRukem = 0;
    let totalRw = 0;

    for (const r of rows) {
      kkSet.add(r.kepalaKeluargaId);
      txDates.push(r.tanggal);
      totalRukem += r.nominalRukem;
      totalRw += r.nominalRw;
    }

    const tanggalAuto = resolveTanggalAutoBulan(ym, txDates);
    const jumlahKk = kkSet.size;
    if ((totalRukem > 0 || totalRw > 0) && !ensuredCategories) {
      await executor
        .insert(kategoriKas)
        .values([
          { nama: getSetoranAutoKategori("rukem"), tipe: "keluar" },
          { nama: getSetoranAutoKategori("rw"), tipe: "keluar" },
        ])
        .onConflictDoNothing();
      ensuredCategories = true;
    }

    await upsertOrDeleteAutoRow(executor, {
      autoKey: rukemKey,
      tanggal: tanggalAuto,
      kategori: getSetoranAutoKategori("rukem"),
      uraian: buildSetoranAutoUraian({
        tujuan: "rukem",
        bulan: ym,
        jumlahKk,
      }),
      nominal: rows.length > 0 ? totalRukem : 0,
    });

    await upsertOrDeleteAutoRow(executor, {
      autoKey: rwKey,
      tanggal: tanggalAuto,
      kategori: getSetoranAutoKategori("rw"),
      uraian: buildSetoranAutoUraian({
        tujuan: "rw",
        bulan: ym,
        jumlahKk,
      }),
      nominal: rows.length > 0 ? totalRw : 0,
    });
  }
}

/**
 * Menyinkronkan seluruh bulan yang pernah memiliki pembayaran iuran atau baris otomatis
 * agar 100% konsisten dengan `pembayaran_iuran.bulan` (hanya untuk `bulan <= currentYm`,
 * tanggal mengikuti inputan terbaru di bulan tersebut atau `${ym}-01` untuk uang muka).
 */
export async function syncSemuaPotonganIuran(
  executor: DbExecutor,
  currentYm: string = getCurrentYearMonth()
): Promise<void> {
  const [payRows, existingAutoRows] = await Promise.all([
    executor
      .select({
        bulan: pembayaranIuran.bulan,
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
      .where(eq(transaksiKas.tipe, "masuk")),
    executor
      .select({
        id: transaksiKas.id,
        autoKey: transaksiKas.autoKey,
        tanggal: transaksiKas.tanggal,
        tipe: transaksiKas.tipe,
        kategori: transaksiKas.kategori,
        uraian: transaksiKas.uraian,
        nominal: transaksiKas.nominal,
        kepalaKeluargaId: transaksiKas.kepalaKeluargaId,
      })
      .from(transaksiKas)
      .where(like(transaksiKas.autoKey, "auto:%")),
  ]);

  const byBulan = new Map<
    string,
    { kkIds: Set<number>; txDates: string[]; totalRukem: number; totalRw: number }
  >();

  for (const r of payRows) {
    if (!isValidBulan(r.bulan) || r.bulan > currentYm) continue;
    let acc = byBulan.get(r.bulan);
    if (!acc) {
      acc = { kkIds: new Set<number>(), txDates: [], totalRukem: 0, totalRw: 0 };
      byBulan.set(r.bulan, acc);
    }
    acc.kkIds.add(r.kepalaKeluargaId);
    acc.txDates.push(r.tanggal);
    acc.totalRukem += r.nominalRukem;
    acc.totalRw += r.nominalRw;
  }

  const expectedByKey = new Map<
    string,
    {
      autoKey: string;
      tanggal: string;
      kategori: string;
      uraian: string;
      nominal: number;
    }
  >();

  for (const [ym, acc] of byBulan) {
    const tanggal = resolveTanggalAutoBulan(ym, acc.txDates);
    const jumlahKk = acc.kkIds.size;
    if (acc.totalRukem > 0) {
      const autoKey = buildSetoranAutoKey("rukem", ym);
      expectedByKey.set(autoKey, {
        autoKey,
        tanggal,
        kategori: getSetoranAutoKategori("rukem"),
        uraian: buildSetoranAutoUraian({ tujuan: "rukem", bulan: ym, jumlahKk }),
        nominal: acc.totalRukem,
      });
    }
    if (acc.totalRw > 0) {
      const autoKey = buildSetoranAutoKey("rw", ym);
      expectedByKey.set(autoKey, {
        autoKey,
        tanggal,
        kategori: getSetoranAutoKategori("rw"),
        uraian: buildSetoranAutoUraian({ tujuan: "rw", bulan: ym, jumlahKk }),
        nominal: acc.totalRw,
      });
    }
  }

  const existingByKey = new Map<string, typeof existingAutoRows>();
  const staleIds: number[] = [];

  for (const row of existingAutoRows) {
    const key = row.autoKey ?? "";
    if (!expectedByKey.has(key)) {
      staleIds.push(row.id);
      continue;
    }
    const bucket = existingByKey.get(key);
    if (bucket) bucket.push(row);
    else existingByKey.set(key, [row]);
  }

  if (staleIds.length > 0) {
    await executor
      .delete(transaksiKas)
      .where(inArray(transaksiKas.id, staleIds));
  }

  let needsCategorySeed = false;
  for (const [key, expected] of expectedByKey) {
    const matches = existingByKey.get(key) ?? [];
    if (matches.length === 0) {
      needsCategorySeed = true;
      break;
    }
    const [primary] = matches;
    if (
      primary.tanggal !== expected.tanggal ||
      primary.tipe !== "keluar" ||
      primary.kategori !== expected.kategori ||
      primary.uraian !== expected.uraian ||
      primary.nominal !== expected.nominal ||
      primary.kepalaKeluargaId !== null
    ) {
      needsCategorySeed = true;
      break;
    }
  }

  if (needsCategorySeed) {
    await executor
      .insert(kategoriKas)
      .values([
        { nama: getSetoranAutoKategori("rukem"), tipe: "keluar" },
        { nama: getSetoranAutoKategori("rw"), tipe: "keluar" },
      ])
      .onConflictDoNothing();
  }

  for (const [key, expected] of expectedByKey) {
    const matches = existingByKey.get(key) ?? [];
    if (matches.length === 0) {
      await executor.insert(transaksiKas).values({
        tanggal: expected.tanggal,
        tipe: "keluar",
        kategori: expected.kategori,
        uraian: expected.uraian,
        nominal: expected.nominal,
        kepalaKeluargaId: null,
        autoKey: expected.autoKey,
      });
      continue;
    }

    const [primary, ...duplicates] = matches;
    if (
      primary.tanggal !== expected.tanggal ||
      primary.tipe !== "keluar" ||
      primary.kategori !== expected.kategori ||
      primary.uraian !== expected.uraian ||
      primary.nominal !== expected.nominal ||
      primary.kepalaKeluargaId !== null
    ) {
      await executor
        .update(transaksiKas)
        .set({
          tanggal: expected.tanggal,
          tipe: "keluar",
          kategori: expected.kategori,
          uraian: expected.uraian,
          nominal: expected.nominal,
          kepalaKeluargaId: null,
          createdAt: new Date().toISOString(),
        })
        .where(eq(transaksiKas.id, primary.id));
    }

    if (duplicates.length > 0) {
      await executor.delete(transaksiKas).where(
        inArray(
          transaksiKas.id,
          duplicates.map((d) => d.id)
        )
      );
    }
  }
}
