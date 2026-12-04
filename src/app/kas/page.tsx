import Link from "next/link";
import { unstable_cache } from "next/cache";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  kepalaKeluarga,
  metodePembayaran,
  pembayaranIuran,
  pengaturanIuran,
  transaksiKas,
} from "@/db/schema";
import KasTransparansiClient from "@/components/KasTransparansiClient";
import SystemDateTimeBadge from "@/components/SystemDateTimeBadge";
import type {
  KasIuranSkemaInfo,
  KasTunggakanKkItem,
} from "@/components/kas/types";
import {
  DEFAULT_ALOKASI_RT,
  DEFAULT_ALOKASI_RUKEM,
  DEFAULT_ALOKASI_RW,
  DEFAULT_MULAI_BULAN,
  DEFAULT_TARIF_IURAN,
  getCurrentYearMonth,
  hitungStatusIuranKeluarga,
  type PengaturanAlokasiIuran,
} from "@/lib/iuran";
import { ensureAlokasiColumns } from "@/lib/kepala-keluarga";
import {
  buildKonfirmasiWaConfig,
  type MetodePembayaranItem,
} from "@/lib/pembayaran-config";

export const revalidate = 300;

const getCachedKasPageData = unstable_cache(
  async () => {
    await ensureAlokasiColumns();

    const [
      transaksiRows,
      keluargaRows,
      pembayaranRows,
      pengaturanRows,
      metodeRows,
    ] = await db.batch([
        db
          .select({
            id: transaksiKas.id,
            tanggal: transaksiKas.tanggal,
            tipe: transaksiKas.tipe,
            kategori: transaksiKas.kategori,
            uraian: transaksiKas.uraian,
            nominal: transaksiKas.nominal,
            autoKey: transaksiKas.autoKey,
            namaKepalaKeluarga: kepalaKeluarga.namaKepalaKeluarga,
            namaRumah: kepalaKeluarga.namaRumah,
            blok: kepalaKeluarga.blok,
          })
          .from(transaksiKas)
          .leftJoin(
            kepalaKeluarga,
            eq(transaksiKas.kepalaKeluargaId, kepalaKeluarga.id)
          )
          .orderBy(asc(transaksiKas.tanggal), asc(transaksiKas.id)),
        db
          .select({
            id: kepalaKeluarga.id,
            namaKepalaKeluarga: kepalaKeluarga.namaKepalaKeluarga,
            mulaiIuranBulan: kepalaKeluarga.mulaiIuranBulan,
          })
          .from(kepalaKeluarga)
          .orderBy(asc(kepalaKeluarga.namaKepalaKeluarga)),
        db
          .select({
            kepalaKeluargaId: pembayaranIuran.kepalaKeluargaId,
            bulan: pembayaranIuran.bulan,
          })
          .from(pembayaranIuran)
          .orderBy(asc(pembayaranIuran.bulan)),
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
          .where(eq(metodePembayaran.aktif, 1))
          .orderBy(asc(metodePembayaran.jenis), asc(metodePembayaran.id)),
      ]);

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

    return {
      transaksiRows,
      keluargaRows,
      pembayaranRows,
      pengaturanIuran: pengaturanIuranData,
      metodePembayaranList,
      konfirmasiWa,
    };
  },
  ["kas-public-data"],
  {
    tags: ["kas-data"],
    revalidate: 300,
  }
);

const bulanSingkat = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

function formatTanggalSingkat(dateStr: string) {
  const [thn, bln, tgl] = dateStr.split("-");
  const nama = bulanSingkat[parseInt(bln, 10) - 1] ?? bln;
  return `${tgl} ${nama} ${thn}`;
}

export default async function KasPage() {
  let cachedData: Awaited<ReturnType<typeof getCachedKasPageData>> | null =
    null;
  let hasDbError = false;

  try {
    cachedData = await getCachedKasPageData();
  } catch (err) {
    console.error("Gagal mengambil data transparansi kas di /kas:", err);
    hasDbError = true;
  }

  if (hasDbError || !cachedData) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 animate-fade-in">
        <div className="bg-white border border-rose-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-4">
          <span className="inline-block px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-bold uppercase tracking-wider">
            Gagal Memuat Data Kas
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Data kas sementara belum dapat ditampilkan
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Terjadi gangguan sementara pada layanan database. Silakan muat ulang
            halaman beberapa saat lagi atau hubungi pengurus RT jika kendala
            terus berlanjut.
          </p>
          <div className="pt-2 flex flex-wrap gap-2.5">
            <Link
              href="/kas"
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

  const {
    transaksiRows: rows,
    keluargaRows,
    pembayaranRows,
    pengaturanIuran: pengaturan,
    metodePembayaranList,
    konfirmasiWa,
  } = cachedData;

  let runningSaldo = 0;
  let totalMasuk = 0;
  let totalKeluar = 0;

  const transaksiDenganSaldo: Array<{
    id: number;
    date: string;
    tanggalText: string;
    tipe: "masuk" | "keluar";
    kategori: string;
    uraian: string;
    kepalaKeluargaText: string | null;
    nominal: number;
    saldo: number;
    isAuto: boolean;
  }> = [];

  for (const row of rows) {
    if (row.tipe === "masuk") {
      runningSaldo += row.nominal;
      totalMasuk += row.nominal;
    } else {
      runningSaldo -= row.nominal;
      totalKeluar += row.nominal;
    }
    const kepalaKeluargaText =
      row.tipe === "masuk" && row.namaKepalaKeluarga
        ? `${row.namaKepalaKeluarga} (${row.blok ?? ""}${row.namaRumah ? ` - ${row.namaRumah}` : ""})`
        : null;
    transaksiDenganSaldo.push({
      id: row.id,
      date: row.tanggal,
      tanggalText: formatTanggalSingkat(row.tanggal),
      tipe: row.tipe,
      kategori: row.kategori,
      uraian: row.uraian,
      kepalaKeluargaText,
      nominal: row.nominal,
      saldo: runningSaldo,
      isAuto: Boolean(row.autoKey),
    });
  }

  const transaksiTerbaru = [...transaksiDenganSaldo].reverse();

  const tahunAktif = new Date().getFullYear();
  const dataBulanan = bulanSingkat.map((nama, idx) => {
    const prefix = `${tahunAktif}-${String(idx + 1).padStart(2, "0")}`;
    const transaksiBulan = rows.filter((r) => r.tanggal.startsWith(prefix));
    const masuk = transaksiBulan
      .filter((r) => r.tipe === "masuk")
      .reduce((sum, r) => sum + r.nominal, 0);
    const keluar = transaksiBulan
      .filter((r) => r.tipe === "keluar")
      .reduce((sum, r) => sum + r.nominal, 0);
    return { bulan: nama, masuk, keluar };
  });

  const warnaKategori = ["#007db8", "#299fd3", "#f43f5e", "#f59e0b", "#454545", "#10b981"];
  const mapKategori = new Map<string, number>();
  for (const row of rows) {
    mapKategori.set(row.kategori, (mapKategori.get(row.kategori) ?? 0) + row.nominal);
  }
  const dataProporsi = Array.from(mapKategori.entries()).map(([label, nominal], idx) => ({
    label,
    nominal,
    colorHex: warnaKategori[idx % warnaKategori.length],
  }));

  // Daftar publik tunggakan: hanya Nama KK yang menunggak + bulan tunggakannya
  const currentYm = getCurrentYearMonth();
  const paidMonthsByKk = new Map<number, string[]>();
  for (const pay of pembayaranRows) {
    const list = paidMonthsByKk.get(pay.kepalaKeluargaId);
    if (list) list.push(pay.bulan);
    else paidMonthsByKk.set(pay.kepalaKeluargaId, [pay.bulan]);
  }

  const tunggakanKkList: KasTunggakanKkItem[] = keluargaRows
    .map((kk) => {
      const mulaiBulan = kk.mulaiIuranBulan || pengaturan.mulaiPeriodeBulan;
      const info = hitungStatusIuranKeluarga(
        mulaiBulan,
        paidMonthsByKk.get(kk.id) ?? [],
        currentYm,
        pengaturan.nominalPerBulan
      );
      return {
        id: kk.id,
        namaKepalaKeluarga: kk.namaKepalaKeluarga,
        tunggakanBulan: info.tunggakanBulan,
      };
    })
    .filter((item) => item.tunggakanBulan.length > 0)
    .sort((a, b) => {
      const diff = b.tunggakanBulan.length - a.tunggakanBulan.length;
      if (diff !== 0) return diff;
      return a.namaKepalaKeluarga.localeCompare(b.namaKepalaKeluarga, "id");
    });

  const iuranSkema: KasIuranSkemaInfo = {
    nominalPerBulan: pengaturan.nominalPerBulan,
    alokasiRt: pengaturan.alokasiRt,
    alokasiRukem: pengaturan.alokasiRukem,
    alokasiRw: pengaturan.alokasiRw,
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8 animate-fade-in">
      {/* Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-3xl font-extrabold text-slate-900">
            Transparansi Kas RT
          </h1>
          <p className="text-slate-500 text-xs sm:text-sm mt-1">
            Laporan arus kas masuk, kas keluar, daftar tunggakan, dan tujuan pembayaran iuran warga RT 05.
          </p>
        </div>
        <SystemDateTimeBadge />
      </div>

      <KasTransparansiClient
        runningSaldo={runningSaldo}
        totalMasuk={totalMasuk}
        totalKeluar={totalKeluar}
        dataBulanan={dataBulanan}
        dataProporsi={dataProporsi}
        tahunAktif={tahunAktif}
        transaksiTerbaru={transaksiTerbaru}
        tunggakanList={tunggakanKkList}
        iuranSkema={iuranSkema}
        currentYm={currentYm}
        metodePembayaranList={metodePembayaranList}
        konfirmasiWa={konfirmasiWa}
      />
    </div>
  );
}
