import Link from "next/link";
import { redirect } from "next/navigation";
import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import {
  kategoriKas,
  kepalaKeluarga,
  metodePembayaran,
  pembayaranIuran,
  pengaturanIuran,
  setoranWajib,
  transaksiKas,
  users,
} from "@/db/schema";
import { getSession } from "@/lib/auth";
import {
  DEFAULT_ALOKASI_RT,
  DEFAULT_ALOKASI_RUKEM,
  DEFAULT_ALOKASI_RW,
  DEFAULT_MULAI_BULAN,
  DEFAULT_TARIF_IURAN,
  type PengaturanAlokasiIuran,
} from "@/lib/iuran";
import { ensureAlokasiColumns } from "@/lib/kepala-keluarga";
import {
  buildKonfirmasiWaConfig,
  type MetodePembayaranItem,
} from "@/lib/pembayaran-config";
import AdminAccessDenied from "@/components/AdminAccessDenied";
import AdminDashboardClient from "@/components/AdminDashboardClient";

export const dynamic = "force-dynamic";

async function fetchAdminDashboardData() {
  await ensureAlokasiColumns();

  return db.batch([
    db
      .select({
        id: transaksiKas.id,
        tanggal: transaksiKas.tanggal,
        tipe: transaksiKas.tipe,
        kategori: transaksiKas.kategori,
        uraian: transaksiKas.uraian,
        nominal: transaksiKas.nominal,
        kepalaKeluargaId: transaksiKas.kepalaKeluargaId,
        autoKey: transaksiKas.autoKey,
      })
      .from(transaksiKas)
      .orderBy(desc(transaksiKas.tanggal), desc(transaksiKas.id)),
    db
      .select({
        id: users.id,
        nama: users.nama,
        username: users.username,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(asc(users.id)),
    db
      .select({
        id: kategoriKas.id,
        nama: kategoriKas.nama,
        tipe: kategoriKas.tipe,
      })
      .from(kategoriKas)
      .orderBy(asc(kategoriKas.tipe), asc(kategoriKas.nama)),
    db
      .select({
        id: kepalaKeluarga.id,
        namaKepalaKeluarga: kepalaKeluarga.namaKepalaKeluarga,
        namaRumah: kepalaKeluarga.namaRumah,
        blok: kepalaKeluarga.blok,
        mulaiIuranBulan: kepalaKeluarga.mulaiIuranBulan,
      })
      .from(kepalaKeluarga)
      .orderBy(
        asc(kepalaKeluarga.blok),
        asc(kepalaKeluarga.namaRumah),
        asc(kepalaKeluarga.namaKepalaKeluarga)
      ),
    db
      .select({
        id: pembayaranIuran.id,
        transaksiId: pembayaranIuran.transaksiId,
        kepalaKeluargaId: pembayaranIuran.kepalaKeluargaId,
        bulan: pembayaranIuran.bulan,
        nominalRt: pembayaranIuran.nominalRt,
        nominalRukem: pembayaranIuran.nominalRukem,
        nominalRw: pembayaranIuran.nominalRw,
      })
      .from(pembayaranIuran)
      .orderBy(asc(pembayaranIuran.bulan)),
    db
      .select({
        id: setoranWajib.id,
        bulan: setoranWajib.bulan,
        tujuan: setoranWajib.tujuan,
        nominalDisetor: setoranWajib.nominalDisetor,
        tanggalSetor: setoranWajib.tanggalSetor,
        penerima: setoranWajib.penerima,
        catatan: setoranWajib.catatan,
      })
      .from(setoranWajib)
      .orderBy(desc(setoranWajib.bulan)),
    db
      .select({
        nominalPerBulan: pengaturanIuran.nominalPerBulan,
        alokasiRt: pengaturanIuran.alokasiRt,
        alokasiRukem: pengaturanIuran.alokasiRukem,
        alokasiRw: pengaturanIuran.alokasiRw,
        mulaiPeriodeBulan: pengaturanIuran.mulaiPeriodeBulan,
        waNamaPenerima: pengaturanIuran.waNamaPenerima,
        waJabatan: pengaturanIuran.waJabatan,
        waNomor: pengaturanIuran.waNomor,
      })
      .from(pengaturanIuran)
      .limit(1),
    db
      .select({
        id: metodePembayaran.id,
        jenis: metodePembayaran.jenis,
        provider: metodePembayaran.provider,
        nomor: metodePembayaran.nomor,
        atasNama: metodePembayaran.atasNama,
        aktif: metodePembayaran.aktif,
      })
      .from(metodePembayaran)
      .orderBy(asc(metodePembayaran.jenis), asc(metodePembayaran.id)),
  ]);
}

export default async function AdminPage() {
  const session = await getSession();

  // Belum login -> arahkan ke halaman login
  if (!session) {
    redirect("/login");
  }

  // Sudah login tetapi bukan role admin -> tolak akses ke dashboard admin
  if (session.role !== "admin") {
    return <AdminAccessDenied user={session} />;
  }

  let batchResult: Awaited<ReturnType<typeof fetchAdminDashboardData>> | null =
    null;
  let hasDbError = false;

  try {
    batchResult = await fetchAdminDashboardData();
  } catch (firstErr) {
    // Retry sekali bila terjadi gangguan koneksi sesaat ke Turso/LibSQL
    try {
      await new Promise((resolve) => setTimeout(resolve, 200));
      batchResult = await fetchAdminDashboardData();
    } catch (retryErr) {
      console.error("Gagal memuat data dashboard admin:", firstErr, retryErr);
      hasDbError = true;
    }
  }

  if (hasDbError || !batchResult) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 animate-fade-in">
        <div className="bg-white border border-rose-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-4">
          <span className="inline-block px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-bold uppercase tracking-wider">
            Gagal Memuat Dashboard Admin
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Koneksi ke database sedang terkendala
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Terjadi gangguan sementara saat mengambil data pengelolaan RT.
            Silakan coba muat ulang beberapa saat lagi atau periksa log server.
          </p>
          <div className="pt-2 flex flex-wrap gap-2.5">
            <Link
              href="/admin"
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-sm font-semibold transition-colors"
            >
              Coba Muat Ulang
            </Link>
            <Link
              href="/"
              className="px-4 py-2 rounded-xl bg-white hover:bg-sky-50 border border-sky-200 text-sky-800 text-sm font-semibold transition-colors"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const [
    transaksiRows,
    userRows,
    kategoriRows,
    keluargaRows,
    pembayaranRows,
    setoranRows,
    pengaturanRows,
    metodeRows,
  ] = batchResult;

  const rawPengaturan = pengaturanRows[0];
  const pengaturanIuranData: PengaturanAlokasiIuran = rawPengaturan
    ? {
        nominalPerBulan:
          rawPengaturan.alokasiRt +
            rawPengaturan.alokasiRukem +
            rawPengaturan.alokasiRw >
          0
            ? rawPengaturan.alokasiRt +
              rawPengaturan.alokasiRukem +
              rawPengaturan.alokasiRw
            : rawPengaturan.nominalPerBulan,
        alokasiRt: rawPengaturan.alokasiRt,
        alokasiRukem: rawPengaturan.alokasiRukem,
        alokasiRw: rawPengaturan.alokasiRw,
        mulaiPeriodeBulan: rawPengaturan.mulaiPeriodeBulan,
      }
    : {
        nominalPerBulan: DEFAULT_TARIF_IURAN,
        alokasiRt: DEFAULT_ALOKASI_RT,
        alokasiRukem: DEFAULT_ALOKASI_RUKEM,
        alokasiRw: DEFAULT_ALOKASI_RW,
        mulaiPeriodeBulan: DEFAULT_MULAI_BULAN,
      };

  const konfirmasiWa = buildKonfirmasiWaConfig(rawPengaturan);
  const metodePembayaranList: MetodePembayaranItem[] = metodeRows.map(
    (row) => ({
      id: row.id,
      jenis: row.jenis,
      provider: row.provider,
      nomor: row.nomor,
      atasNama: row.atasNama,
      aktif: row.aktif === 1,
    })
  );

  return (
    <AdminDashboardClient
      currentUser={session}
      transaksiList={transaksiRows}
      usersList={userRows}
      kategoriList={kategoriRows}
      keluargaList={keluargaRows}
      pembayaranIuranList={pembayaranRows}
      setoranWajibList={setoranRows}
      pengaturanIuran={pengaturanIuranData}
      metodePembayaranList={metodePembayaranList}
      konfirmasiWa={konfirmasiWa}
    />
  );
}
