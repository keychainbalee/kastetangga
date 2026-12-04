import { sqliteTable, integer, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const nowIso = () => new Date().toISOString();

export const kepalaKeluarga = sqliteTable("kepala_keluarga", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  namaKepalaKeluarga: text("nama_kepala_keluarga").notNull(),
  namaRumah: text("nama_rumah").notNull(),
  blok: text("blok").notNull(),
  mulaiIuranBulan: text("mulai_iuran_bulan").notNull().default("2026-09"),
  createdAt: text("created_at").$defaultFn(nowIso),
});

export const transaksiKas = sqliteTable("transaksi_kas", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tanggal: text("tanggal").notNull(), // Format: YYYY-MM-DD (misal: "2026-11-05")
  tipe: text("tipe", { enum: ["masuk", "keluar"] }).notNull(),
  kategori: text("kategori").notNull(), // Contoh: "Iuran Bulanan", "Operasional"
  uraian: text("uraian").notNull(),
  nominal: integer("nominal").notNull(),
  kepalaKeluargaId: integer("kepala_keluarga_id").references(
    () => kepalaKeluarga.id,
    { onDelete: "set null" }
  ),
  autoKey: text("auto_key"), // Penanda baris otomatis sistem (misal: "auto:rukem:2026-11")
  createdAt: text("created_at").$defaultFn(nowIso),
});

export const pembayaranIuran = sqliteTable(
  "pembayaran_iuran",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    transaksiId: integer("transaksi_id")
      .notNull()
      .references(() => transaksiKas.id, { onDelete: "cascade" }),
    kepalaKeluargaId: integer("kepala_keluarga_id")
      .notNull()
      .references(() => kepalaKeluarga.id, { onDelete: "cascade" }),
    bulan: text("bulan").notNull(), // Format: YYYY-MM (misal: "2026-11")
    nominalRt: integer("nominal_rt").notNull().default(10000),
    nominalRukem: integer("nominal_rukem").notNull().default(7000),
    nominalRw: integer("nominal_rw").notNull().default(3000),
    createdAt: text("created_at").$defaultFn(nowIso),
  },
  (table) => [
    uniqueIndex("iuran_kk_bulan_idx").on(table.kepalaKeluargaId, table.bulan),
  ]
);

export const pengaturanIuran = sqliteTable("pengaturan_iuran", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nominalPerBulan: integer("nominal_per_bulan").notNull().default(20000),
  alokasiRt: integer("alokasi_rt").notNull().default(10000),
  alokasiRukem: integer("alokasi_rukem").notNull().default(7000),
  alokasiRw: integer("alokasi_rw").notNull().default(3000),
  mulaiPeriodeBulan: text("mulai_periode_bulan").notNull().default("2026-09"),
  waNamaPenerima: text("wa_nama_penerima").notNull().default("Irfan Pambudi"),
  waJabatan: text("wa_jabatan").notNull().default("Bendahara Kas RT 05"),
  waNomor: text("wa_nomor").notNull().default("0895-2484-0719"),
  updatedAt: text("updated_at").$defaultFn(nowIso),
});

export const metodePembayaran = sqliteTable("metode_pembayaran", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  jenis: text("jenis", { enum: ["rekening", "ewallet"] }).notNull(),
  provider: text("provider").notNull(), // Contoh: "BCA", "BRI", "DANA", "GoPay", "ShopeePay"
  nomor: text("nomor").notNull(),
  atasNama: text("atas_nama").notNull(),
  aktif: integer("aktif").notNull().default(1), // 1 = aktif ditampilkan di /kas, 0 = nonaktif
  createdAt: text("created_at").$defaultFn(nowIso),
  updatedAt: text("updated_at").$defaultFn(nowIso),
});

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nama: text("nama").notNull(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "user"] }).notNull().default("user"),
  createdAt: text("created_at").$defaultFn(nowIso),
});

export const kategoriKas = sqliteTable(
  "kategori_kas",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    nama: text("nama").notNull(),
    tipe: text("tipe", { enum: ["masuk", "keluar"] }).notNull(),
    createdAt: text("created_at").$defaultFn(nowIso),
  },
  (table) => [uniqueIndex("kategori_nama_tipe_idx").on(table.nama, table.tipe)]
);

export const setoranWajib = sqliteTable(
  "setoran_wajib",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    bulan: text("bulan").notNull(), // Format: YYYY-MM
    tujuan: text("tujuan", { enum: ["rukem", "rw"] }).notNull(),
    nominalDisetor: integer("nominal_disetor").notNull(),
    tanggalSetor: text("tanggal_setor").notNull(), // Format: YYYY-MM-DD
    penerima: text("penerima"),
    catatan: text("catatan"),
    updatedAt: text("updated_at").$defaultFn(nowIso),
  },
  (table) => [
    uniqueIndex("setoran_wajib_bulan_tujuan_idx").on(
      table.bulan,
      table.tujuan
    ),
  ]
);

export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: integer("reset_at").notNull(),
  blockedUntil: integer("blocked_until").notNull().default(0),
});

export type UserRole = "admin" | "user";
export type TransaksiTipe = "masuk" | "keluar";
export type SetoranTujuan = "rukem" | "rw";
export type MetodePembayaranJenis = "rekening" | "ewallet";
