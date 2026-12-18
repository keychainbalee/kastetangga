import * as dotenv from "dotenv";
import { createClient } from "@libsql/client";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import {
  kategoriKas,
  kepalaKeluarga,
  metodePembayaran,
  pembayaranIuran,
  pengaturanIuran,
  rateLimits,
  setoranWajib,
  transaksiKas,
  users,
} from "./schema";
import { hashPassword } from "../lib/password";
import { validateCreateUserInput } from "../lib/validators";
import {
  DEFAULT_KONFIRMASI_WA,
  DEFAULT_REKENING_BANK,
} from "../lib/pembayaran-config";
import {
  addMonths,
  buildSetoranAutoKey,
  buildSetoranAutoUraian,
  DEFAULT_ALOKASI_RT,
  DEFAULT_ALOKASI_RUKEM,
  DEFAULT_ALOKASI_RW,
  DEFAULT_TARIF_IURAN,
  formatBulanSingkat,
  getCurrentYearMonth,
  getSetoranAutoKategori,
  resolveTanggalAutoBulan,
} from "../lib/iuran";

// Muat variabel dari file .env
dotenv.config();

interface SeedIuranTxSpec {
  kkIndex: number;
  tanggal: string;
  bulanIuran: string[];
}

async function main() {
  const dbUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (!dbUrl) {
    throw new Error(
      "Variabel lingkungan TURSO_DATABASE_URL belum diatur di file .env"
    );
  }

  const client = createClient({
    url: dbUrl,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });

  const db = drizzle(client);

  // Periode dinamis mengikuti bulan sistem saat seeder dijalankan
  const currentYm = getCurrentYearMonth();
  const prev1Ym = addMonths(currentYm, -1);
  const prev2Ym = addMonths(currentYm, -2);
  const next1Ym = addMonths(currentYm, 1);
  const next2Ym = addMonths(currentYm, 2);

  const todayDay = new Date().getDate();
  const safeCurrentDate = (day: number) =>
    `${currentYm}-${String(Math.min(day, todayDay)).padStart(2, "0")}`;

  try {
    const isReset = process.argv.includes("--reset");
    const isSyncAdminOnly = process.argv.includes("--sync-admin");

    // Pastikan tabel pendukung terbaru tersedia (aman jika drizzle-kit push belum dijalankan)
    await db.run(
      sql.raw(`CREATE TABLE IF NOT EXISTS rate_limits (
        key text PRIMARY KEY NOT NULL,
        count integer NOT NULL DEFAULT 0,
        reset_at integer NOT NULL,
        blocked_until integer NOT NULL DEFAULT 0
      )`)
    );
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

    for (const ddl of [
      "ALTER TABLE pengaturan_iuran ADD COLUMN wa_nama_penerima text NOT NULL DEFAULT 'Irfan Pambudi'",
      "ALTER TABLE pengaturan_iuran ADD COLUMN wa_jabatan text NOT NULL DEFAULT 'Bendahara Kas RT 05'",
      "ALTER TABLE pengaturan_iuran ADD COLUMN wa_nomor text NOT NULL DEFAULT '0895-2484-0719'",
    ]) {
      try {
        await db.run(sql.raw(ddl));
      } catch {
        // Abaikan bila kolom sudah ada
      }
    }

    // Validasi kredensial admin dari .env memakai aturan keamanan backend yang sama
    const adminValidation = validateCreateUserInput({
      nama: process.env.SEED_ADMIN_NAME ?? "",
      username: process.env.SEED_ADMIN_USERNAME ?? "",
      password: process.env.SEED_ADMIN_PASSWORD ?? "",
      role: "admin",
    });

    if (!adminValidation.data) {
      throw new Error(
        `Konfigurasi SEED_ADMIN_* di .env tidak valid: ${adminValidation.error}`
      );
    }

    const adminData = adminValidation.data;

    // Mode khusus --sync-admin: hanya memperbarui nama/password/role akun admin dari .env tanpa menyentuh data lain
    if (isSyncAdminOnly) {
      const [existingAdmin] = await db
        .select({ id: users.id, username: users.username })
        .from(users)
        .where(eq(users.username, adminData.username))
        .limit(1);

      if (existingAdmin) {
        await db
          .update(users)
          .set({
            nama: adminData.nama,
            passwordHash: hashPassword(adminData.password),
            role: "admin",
          })
          .where(eq(users.id, existingAdmin.id));
        console.log(
          `Password & profil akun admin "${adminData.username}" berhasil diperbarui dari .env.`
        );
      } else {
        await db.insert(users).values({
          nama: adminData.nama,
          username: adminData.username,
          passwordHash: hashPassword(adminData.password),
          role: "admin",
        });
        console.log(
          `Akun admin "${adminData.username}" belum ada dan berhasil dibuat dari .env.`
        );
      }

      // Bersihkan lockout rate limit untuk akun admin agar langsung bisa login
      await db
        .delete(rateLimits)
        .where(eq(rateLimits.key, `login:user:${adminData.username}`));

      return;
    }

    if (isReset) {
      console.log(
        "Menghapus data lama di tabel rate_limits, metode_pembayaran, setoran_wajib, pembayaran_iuran, transaksi_kas, kategori_kas, kepala_keluarga, pengaturan_iuran, dan users..."
      );
      await db.delete(rateLimits);
      await db.delete(metodePembayaran);
      await db.delete(setoranWajib);
      await db.delete(pembayaranIuran);
      await db.delete(transaksiKas);
      await db.delete(kategoriKas);
      await db.delete(kepalaKeluarga);
      await db.delete(pengaturanIuran);
      await db.delete(users);
    }

    // 1. Seed tabel users (role admin & user) — atau sinkronkan akun admin dari .env bila tabel sudah terisi
    const existingUsers = await db.select({ id: users.id }).from(users).limit(1);
    if (existingUsers.length > 0) {
      const [existingAdmin] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, adminData.username))
        .limit(1);

      if (existingAdmin) {
        await db
          .update(users)
          .set({
            nama: adminData.nama,
            passwordHash: hashPassword(adminData.password),
            role: "admin",
          })
          .where(eq(users.id, existingAdmin.id));
        await db
          .delete(rateLimits)
          .where(eq(rateLimits.key, `login:user:${adminData.username}`));
        console.log(
          `Tabel users sudah berisi data. Akun admin "${adminData.username}" disinkronkan dengan .env.`
        );
      } else {
        await db.insert(users).values({
          nama: adminData.nama,
          username: adminData.username,
          passwordHash: hashPassword(adminData.password),
          role: "admin",
        });
        console.log(
          `Tabel users sudah berisi data. Akun admin baru "${adminData.username}" ditambahkan dari .env.`
        );
      }
    } else {
      const userValidation = validateCreateUserInput({
        nama: "Warga RT 05",
        username: "warga",
        password: process.env.SEED_USER_PASSWORD || "WargaRT05#2026!",
        role: "user",
      });

      if (!userValidation.data) {
        throw new Error(
          `Konfigurasi SEED_USER_PASSWORD tidak valid: ${userValidation.error}`
        );
      }

      console.log("Mengisi data awal akun user & admin ke Turso...");
      await db.insert(users).values([
        {
          nama: adminData.nama,
          username: adminData.username,
          passwordHash: hashPassword(adminData.password),
          role: "admin",
        },
        {
          nama: userValidation.data.nama,
          username: userValidation.data.username,
          passwordHash: hashPassword(userValidation.data.password),
          role: "user",
        },
      ]);
      console.log("Berhasil mengisi 2 akun awal (admin dari .env & user).");
    }

    // 2. Seed tabel kategori_kas (masuk & keluar termasuk kategori alokasi otomatis)
    const existingKategori = await db.select().from(kategoriKas).limit(1);
    if (existingKategori.length > 0) {
      console.log("Tabel kategori_kas sudah berisi data. Seeding kategori_kas dilewati.");
    } else {
      console.log("Mengisi data awal kategori kas (masuk & keluar)...");
      await db.insert(kategoriKas).values([
        // Kategori Kas Masuk
        { nama: "Iuran Bulanan", tipe: "masuk" },
        { nama: "Donasi", tipe: "masuk" },
        { nama: "Lainnya", tipe: "masuk" },
        // Kategori Kas Keluar
        { nama: "Alokasi Rukem", tipe: "keluar" },
        { nama: "Alokasi RW", tipe: "keluar" },
        { nama: "Operasional", tipe: "keluar" },
        { nama: "Keamanan", tipe: "keluar" },
        { nama: "Pemeliharaan", tipe: "keluar" },
        { nama: "Sosial", tipe: "keluar" },
        { nama: "Lainnya", tipe: "keluar" },
      ]);
      console.log("Berhasil mengisi 10 kategori_kas.");
    }

    // 3. Seed pengaturan_iuran (Rp 20.000 = 10rb RT + 7rb Rukem + 3rb RW)
    const existingPengaturan = await db.select().from(pengaturanIuran).limit(1);
    if (existingPengaturan.length > 0) {
      console.log("Tabel pengaturan_iuran sudah berisi data. Seeding dilewati.");
    } else {
      console.log("Mengisi pengaturan iuran kas RT (10rb RT, 7rb Rukem, 3rb RW)...");
      await db.insert(pengaturanIuran).values({
        nominalPerBulan: DEFAULT_TARIF_IURAN,
        alokasiRt: DEFAULT_ALOKASI_RT,
        alokasiRukem: DEFAULT_ALOKASI_RUKEM,
        alokasiRw: DEFAULT_ALOKASI_RW,
        mulaiPeriodeBulan: prev2Ym,
        waNamaPenerima: DEFAULT_KONFIRMASI_WA.namaPenerima,
        waJabatan: DEFAULT_KONFIRMASI_WA.jabatan,
        waNomor: DEFAULT_KONFIRMASI_WA.nomorDisplay,
      });
      console.log(
        `Berhasil mengisi pengaturan_iuran (Rp ${DEFAULT_TARIF_IURAN}/bln mulai ${prev2Ym}).`
      );
    }

    // 3b. Seed metode_pembayaran (No Rekening Bank default)
    const existingMetode = await db
      .select({ id: metodePembayaran.id })
      .from(metodePembayaran)
      .limit(1);
    if (existingMetode.length > 0) {
      console.log(
        "Tabel metode_pembayaran sudah berisi data. Seeding metode_pembayaran dilewati."
      );
    } else {
      await db.insert(metodePembayaran).values({
        jenis: DEFAULT_REKENING_BANK.jenis,
        provider: DEFAULT_REKENING_BANK.provider,
        nomor: DEFAULT_REKENING_BANK.nomor,
        atasNama: DEFAULT_REKENING_BANK.atasNama,
        aktif: 1,
      });
      console.log(
        `Berhasil mengisi metode_pembayaran default (${DEFAULT_REKENING_BANK.provider} ${DEFAULT_REKENING_BANK.nomor}).`
      );
    }

    // 4. Seed tabel kepala_keluarga
    let keluargaRows = await db.select().from(kepalaKeluarga);
    if (keluargaRows.length > 0) {
      console.log("Tabel kepala_keluarga sudah berisi data. Seeding kepala_keluarga dilewati.");
    } else {
      console.log("Mengisi 8 data awal kepala keluarga lintas Gang Ciliwung 1 - 4...");
      keluargaRows = await db
        .insert(kepalaKeluarga)
        .values([
          {
            namaKepalaKeluarga: "Bpk. Bambang Sutrisno",
            namaRumah: "Rumah No. 01",
            blok: "Ciliwung 1",
            mulaiIuranBulan: prev2Ym,
          },
          {
            namaKepalaKeluarga: "Bpk. Rahmat Hidayat",
            namaRumah: "Rumah No. 05",
            blok: "Ciliwung 1",
            mulaiIuranBulan: prev2Ym,
          },
          {
            namaKepalaKeluarga: "Bpk. Agus Salim",
            namaRumah: "Rumah No. 09",
            blok: "Ciliwung 1",
            mulaiIuranBulan: prev2Ym,
          },
          {
            namaKepalaKeluarga: "Ibu Siti Aminah",
            namaRumah: "Rumah No. 02",
            blok: "Ciliwung 2",
            mulaiIuranBulan: prev2Ym,
          },
          {
            namaKepalaKeluarga: "Bpk. Hendra Wijaya",
            namaRumah: "Rumah No. 06",
            blok: "Ciliwung 2",
            mulaiIuranBulan: prev2Ym,
          },
          {
            namaKepalaKeluarga: "Bpk. Joko Susilo",
            namaRumah: "Rumah No. 08",
            blok: "Ciliwung 3",
            mulaiIuranBulan: prev2Ym,
          },
          {
            namaKepalaKeluarga: "Ibu Ratna Dewi",
            namaRumah: "Rumah No. 11",
            blok: "Ciliwung 3",
            mulaiIuranBulan: prev2Ym,
          },
          {
            namaKepalaKeluarga: "Bpk. Dedi Kurniawan",
            namaRumah: "Rumah No. 12",
            blok: "Ciliwung 4",
            mulaiIuranBulan: prev2Ym,
          },
        ])
        .returning();
      console.log(`Berhasil mengisi ${keluargaRows.length} kepala_keluarga.`);
    }

    // 5. Seed transaksi_kas, pembayaran_iuran (snapshot RT/Rukem/RW), & potongan otomatis bulanan
    const existingKas = await db.select().from(transaksiKas).limit(1);
    if (existingKas.length > 0) {
      console.log(
        "Tabel transaksi_kas sudah berisi data. Seeding transaksi_kas & pembayaran_iuran dilewati."
      );
    } else {
      console.log(
        "Mengisi transaksi kas, rincian pembayaran iuran warga, dan potongan otomatis Rukem & RW..."
      );

      // 5a. Transaksi umum (Donasi & Pengeluaran Operasional RT)
      await db.insert(transaksiKas).values([
        {
          tanggal: `${prev2Ym}-03`,
          tipe: "masuk",
          kategori: "Donasi",
          uraian: "Sumbangan Awal Kas Lingkungan Warga RT 05",
          nominal: 1500000,
          kepalaKeluargaId: null,
        },
        {
          tanggal: `${prev2Ym}-24`,
          tipe: "keluar",
          kategori: "Keamanan",
          uraian: "Pembelian Senter & Rompi Petugas Pos Ronda",
          nominal: 350000,
          kepalaKeluargaId: null,
        },
        {
          tanggal: `${prev1Ym}-08`,
          tipe: "masuk",
          kategori: "Donasi",
          uraian: "Donasi Sukarela Warga untuk Perbaikan Pos RT",
          nominal: 500000,
          kepalaKeluargaId: null,
        },
        {
          tanggal: `${prev1Ym}-14`,
          tipe: "keluar",
          kategori: "Operasional",
          uraian: "Honor Bulanan Petugas Kebersihan Sampah",
          nominal: 300000,
          kepalaKeluargaId: null,
        },
        {
          tanggal: `${prev1Ym}-26`,
          tipe: "keluar",
          kategori: "Pemeliharaan",
          uraian: "Penggantian Lampu Penerangan Jalan (3 Titik)",
          nominal: 250000,
          kepalaKeluargaId: null,
        },
        {
          tanggal: safeCurrentDate(6),
          tipe: "keluar",
          kategori: "Sosial",
          uraian: "Konsumsi Kerja Bakti Bersih Lingkungan RT 05",
          nominal: 200000,
          kepalaKeluargaId: null,
        },
      ]);

      // 5b. Transaksi Iuran Warga (terhubung ke kepala_keluarga & pembayaran_iuran)
      // Status akhir:
      // - Bayar di Muka: Bpk. Bambang (+1 bln), Bpk. Joko (+2 bln)
      // - Lunas: Bpk. Rahmat, Ibu Siti, Bpk. Dedi
      // - Menunggak: Bpk. Agus (1 bln), Bpk. Hendra (2 bln), Ibu Ratna (3 bln)
      const iuranTxSpecs: SeedIuranTxSpec[] = [
        // Bulan prev2Ym
        {
          kkIndex: 0, // Bpk. Bambang - bayar rapel 4 bulan sekaligus
          tanggal: `${prev2Ym}-05`,
          bulanIuran: [prev2Ym, prev1Ym, currentYm, next1Ym],
        },
        {
          kkIndex: 1, // Bpk. Rahmat
          tanggal: `${prev2Ym}-07`,
          bulanIuran: [prev2Ym],
        },
        {
          kkIndex: 2, // Bpk. Agus
          tanggal: `${prev2Ym}-09`,
          bulanIuran: [prev2Ym],
        },
        {
          kkIndex: 3, // Ibu Siti
          tanggal: `${prev2Ym}-10`,
          bulanIuran: [prev2Ym],
        },
        {
          kkIndex: 4, // Bpk. Hendra
          tanggal: `${prev2Ym}-12`,
          bulanIuran: [prev2Ym],
        },
        {
          kkIndex: 5, // Bpk. Joko - bayar 2 bulan sekaligus
          tanggal: `${prev2Ym}-14`,
          bulanIuran: [prev2Ym, prev1Ym],
        },
        {
          kkIndex: 7, // Bpk. Dedi
          tanggal: `${prev2Ym}-16`,
          bulanIuran: [prev2Ym],
        },

        // Bulan prev1Ym
        {
          kkIndex: 1, // Bpk. Rahmat
          tanggal: `${prev1Ym}-05`,
          bulanIuran: [prev1Ym],
        },
        {
          kkIndex: 2, // Bpk. Agus
          tanggal: `${prev1Ym}-08`,
          bulanIuran: [prev1Ym],
        },
        {
          kkIndex: 3, // Ibu Siti
          tanggal: `${prev1Ym}-11`,
          bulanIuran: [prev1Ym],
        },
        {
          kkIndex: 7, // Bpk. Dedi
          tanggal: `${prev1Ym}-15`,
          bulanIuran: [prev1Ym],
        },

        // Bulan currentYm
        {
          kkIndex: 1, // Bpk. Rahmat
          tanggal: safeCurrentDate(3),
          bulanIuran: [currentYm],
        },
        {
          kkIndex: 3, // Ibu Siti
          tanggal: safeCurrentDate(4),
          bulanIuran: [currentYm],
        },
        {
          kkIndex: 5, // Bpk. Joko - bayar di muka 3 bulan sekaligus
          tanggal: safeCurrentDate(5),
          bulanIuran: [currentYm, next1Ym, next2Ym],
        },
        {
          kkIndex: 7, // Bpk. Dedi
          tanggal: safeCurrentDate(7),
          bulanIuran: [currentYm],
        },
      ];

      const monthlyDeductionMap = new Map<
        string,
        {
          kkIds: Set<number>;
          txDates: string[];
          jumlahBulan: number;
          totalRukem: number;
          totalRw: number;
        }
      >();

      let totalBulanIuranSeeded = 0;

      for (const spec of iuranTxSpecs) {
        const kk = keluargaRows[spec.kkIndex];
        if (!kk) continue;

        const jumlahBulan = spec.bulanIuran.length;
        const daftarBulan = spec.bulanIuran.map(formatBulanSingkat).join(", ");
        const [insertedTx] = await db
          .insert(transaksiKas)
          .values({
            tanggal: spec.tanggal,
            tipe: "masuk",
            kategori: "Iuran Bulanan",
            uraian: `Iuran Kas ${kk.namaKepalaKeluarga} (${jumlahBulan} Bulan: ${daftarBulan})`,
            nominal: jumlahBulan * DEFAULT_TARIF_IURAN,
            kepalaKeluargaId: kk.id,
          })
          .returning();

        await db.insert(pembayaranIuran).values(
          spec.bulanIuran.map((bulan) => ({
            transaksiId: insertedTx.id,
            kepalaKeluargaId: kk.id,
            bulan,
            nominalRt: DEFAULT_ALOKASI_RT,
            nominalRukem: DEFAULT_ALOKASI_RUKEM,
            nominalRw: DEFAULT_ALOKASI_RW,
          }))
        );

        totalBulanIuranSeeded += jumlahBulan;

        for (const bulan of spec.bulanIuran) {
          const acc = monthlyDeductionMap.get(bulan) ?? {
            kkIds: new Set<number>(),
            txDates: [],
            jumlahBulan: 0,
            totalRukem: 0,
            totalRw: 0,
          };
          acc.kkIds.add(kk.id);
          acc.txDates.push(spec.tanggal);
          acc.jumlahBulan += 1;
          acc.totalRukem += DEFAULT_ALOKASI_RUKEM;
          acc.totalRw += DEFAULT_ALOKASI_RW;
          monthlyDeductionMap.set(bulan, acc);
        }
      }

      // 5c. Insert 2 baris Kas Keluar otomatis (Alokasi Rukem & Alokasi RW) per bulan iuran <= bulan berjalan
      // Tanggal mengikuti inputan terbaru di bulan tersebut, atau tanggal 1 (YYYY-MM-01) bila berasal dari uang muka
      const dueYms = Array.from(monthlyDeductionMap.keys())
        .filter((ym) => ym <= currentYm)
        .sort();

      for (const ym of dueYms) {
        const acc = monthlyDeductionMap.get(ym)!;
        const tanggalBulan = resolveTanggalAutoBulan(ym, acc.txDates);
        const jumlahKk = acc.kkIds.size;

        await db.insert(transaksiKas).values([
          {
            tanggal: tanggalBulan,
            tipe: "keluar",
            kategori: getSetoranAutoKategori("rukem"),
            uraian: buildSetoranAutoUraian({
              tujuan: "rukem",
              bulan: ym,
              jumlahKk,
            }),
            nominal: acc.totalRukem,
            kepalaKeluargaId: null,
            autoKey: buildSetoranAutoKey("rukem", ym),
          },
          {
            tanggal: tanggalBulan,
            tipe: "keluar",
            kategori: getSetoranAutoKategori("rw"),
            uraian: buildSetoranAutoUraian({
              tujuan: "rw",
              bulan: ym,
              jumlahKk,
            }),
            nominal: acc.totalRw,
            kepalaKeluargaId: null,
            autoKey: buildSetoranAutoKey("rw", ym),
          },
        ]);
      }

      // 5d. Seed contoh status pengingat penyetoran fisik wajib (Sudah Disetor, Ada Susulan, & Belum Disetor)
      const prev2Acc = monthlyDeductionMap.get(prev2Ym);
      const prev1Acc = monthlyDeductionMap.get(prev1Ym);
      const seedSetoranRows: Array<{
        bulan: string;
        tujuan: "rukem" | "rw";
        nominalDisetor: number;
        tanggalSetor: string;
        penerima: string;
        catatan: string;
      }> = [];

      if (prev2Acc) {
        seedSetoranRows.push(
          {
            bulan: prev2Ym,
            tujuan: "rukem",
            nominalDisetor: prev2Acc.totalRukem,
            tanggalSetor: `${prev2Ym}-28`,
            penerima: "Bpk. H. Sulaiman (Pengurus Rukem)",
            catatan: "Setoran lunas bulan berjalan",
          },
          {
            bulan: prev2Ym,
            tujuan: "rw",
            nominalDisetor: prev2Acc.totalRw,
            tanggalSetor: `${prev2Ym}-28`,
            penerima: "Ibu Rina (Bendahara RW 02)",
            catatan: "Setoran kas RW via transfer",
          }
        );
      }

      if (prev1Acc) {
        seedSetoranRows.push(
          {
            bulan: prev1Ym,
            tujuan: "rukem",
            nominalDisetor: prev1Acc.totalRukem,
            tanggalSetor: `${prev1Ym}-27`,
            penerima: "Bpk. H. Sulaiman (Pengurus Rukem)",
            catatan: "Diserahkan tunai saat rapat RT",
          },
          {
            bulan: prev1Ym,
            tujuan: "rw",
            nominalDisetor: Math.max(
              DEFAULT_ALOKASI_RW,
              prev1Acc.totalRw - DEFAULT_ALOKASI_RW
            ),
            tanggalSetor: `${prev1Ym}-20`,
            penerima: "Ibu Rina (Bendahara RW 02)",
            catatan: "Setoran tahap 1 (sebelum pembayaran susulan)",
          }
        );
      }

      if (seedSetoranRows.length > 0) {
        await db.insert(setoranWajib).values(seedSetoranRows);
      }

      console.log(
        `Berhasil mengisi transaksi kas, ${totalBulanIuranSeeded} bulan pembayaran_iuran, ${dueYms.length * 2} baris alokasi otomatis Rukem & RW, dan ${seedSetoranRows.length} catatan pengingat setoran wajib!`
      );
    }
  } finally {
    // Selalu tutup koneksi dengan rapi
    client.close();
  }
}

main().catch((err) => {
  console.error("Gagal melakukan seeding:", err);
  process.exitCode = 1;
});
