export const DEFAULT_ALOKASI_RT = 10000;
export const DEFAULT_ALOKASI_RUKEM = 7000;
export const DEFAULT_ALOKASI_RW = 3000;
export const DEFAULT_TARIF_IURAN =
  DEFAULT_ALOKASI_RT + DEFAULT_ALOKASI_RUKEM + DEFAULT_ALOKASI_RW;
export const DEFAULT_MULAI_BULAN = "2026-09";

export interface PengaturanAlokasiIuran {
  nominalPerBulan: number;
  alokasiRt: number;
  alokasiRukem: number;
  alokasiRw: number;
  mulaiPeriodeBulan: string;
}

const BULAN_SINGKAT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const BULAN_LENGKAP = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function isValidBulan(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function getCurrentYearMonth(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
    }).formatToParts(now);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    if (y && m) return `${y}-${m}`;
  } catch {
    // Fallback ke waktu lokal server bila Intl timezone tidak tersedia
  }
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function addMonths(ym: string, offset: number): string {
  if (!isValidBulan(ym)) return ym;
  const [yStr, mStr] = ym.split("-");
  const totalMonths = Number(yStr) * 12 + (Number(mStr) - 1) + offset;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12;
  return `${nextYear}-${String(nextMonth + 1).padStart(2, "0")}`;
}

export function generateMonthRange(startYm: string, endYm: string): string[] {
  if (!isValidBulan(startYm) || !isValidBulan(endYm) || startYm > endYm) {
    return [];
  }
  const result: string[] = [];
  let cursor = startYm;
  let guard = 0;
  while (cursor <= endYm && guard < 120) {
    result.push(cursor);
    cursor = addMonths(cursor, 1);
    guard += 1;
  }
  return result;
}

export function formatBulanSingkat(ym: string): string {
  if (!isValidBulan(ym)) return ym;
  const [thn, bln] = ym.split("-");
  const idx = parseInt(bln, 10) - 1;
  return `${BULAN_SINGKAT[idx] ?? bln} ${thn}`;
}

export function formatBulanLengkap(ym: string): string {
  if (!isValidBulan(ym)) return ym;
  const [thn, bln] = ym.split("-");
  const idx = parseInt(bln, 10) - 1;
  return `${BULAN_LENGKAP[idx] ?? bln} ${thn}`;
}

export function getMonthsForYear(year: number): { ym: string; label: string }[] {
  return BULAN_SINGKAT.map((label, idx) => ({
    ym: `${year}-${String(idx + 1).padStart(2, "0")}`,
    label,
  }));
}

export interface StatusIuranKeluarga {
  tunggakanBulan: string[];
  bulanDiMuka: string[];
  bulanLunasTotal: string[];
  totalNominalTunggakan: number;
  status: "menunggak" | "lunas" | "bayar_di_muka";
}

export function hitungStatusIuranKeluarga(
  mulaiIuranBulan: string,
  paidMonths: Iterable<string>,
  currentYm: string,
  tarifPerBulan: number
): StatusIuranKeluarga {
  const paidSet = new Set(Array.from(paidMonths).filter(isValidBulan));
  const start = isValidBulan(mulaiIuranBulan) ? mulaiIuranBulan : currentYm;
  const wajibBulan = generateMonthRange(start, currentYm);
  const tunggakanBulan = wajibBulan.filter((ym) => !paidSet.has(ym));
  const bulanLunasTotal = Array.from(paidSet).sort();
  const bulanDiMuka = bulanLunasTotal.filter((ym) => ym > currentYm);

  const status: StatusIuranKeluarga["status"] =
    tunggakanBulan.length > 0
      ? "menunggak"
      : bulanDiMuka.length > 0
        ? "bayar_di_muka"
        : "lunas";

  return {
    tunggakanBulan,
    bulanDiMuka,
    bulanLunasTotal,
    totalNominalTunggakan: tunggakanBulan.length * tarifPerBulan,
    status,
  };
}

export type SetoranTujuanType = "rukem" | "rw";

export function buildSetoranAutoKey(
  tujuan: SetoranTujuanType,
  bulan: string
): string {
  return `auto:${tujuan}:${bulan}`;
}

export function getSetoranAutoKategori(tujuan: SetoranTujuanType): string {
  return tujuan === "rukem" ? "Alokasi Rukem" : "Alokasi RW";
}

export function buildSetoranAutoUraian(params: {
  tujuan: SetoranTujuanType;
  bulan: string;
  jumlahKk: number;
  isEarlyDeposit?: boolean;
}): string {
  const labelTujuan = params.tujuan === "rukem" ? "Alokasi Rukem" : "Alokasi Kas RW";
  const labelBulan = formatBulanLengkap(params.bulan);
  if (params.isEarlyDeposit) {
    return `${labelTujuan} — ${labelBulan} (Setor Lebih Awal)`;
  }
  return `${labelTujuan} — ${labelBulan} (${params.jumlahKk} KK)`;
}

/**
 * Menentukan tanggal baris Kas Keluar otomatis untuk bulan periode `ym`:
 * - Jika ada transaksi iuran yang diinput di dalam bulan `ym`, gunakan tanggal inputan terbaru di bulan tersebut.
 * - Jika belum ada inputan di dalam bulan `ym`, tetapi sebelumnya sudah pernah disetor lebih awal sebelum bulan `ym`,
 *   pertahankan `earlySetorTanggal` agar arus kas bulan sebelumnya tidak bergeser.
 * - Jika berasal dari uang muka dan belum disetor lebih awal, gunakan tanggal 1 pada bulan `ym` (`${ym}-01`).
 */
export function resolveTanggalAutoBulan(
  ym: string,
  txDates: Iterable<string>,
  earlySetorTanggal?: string | null
): string {
  const prefix = `${ym}-`;
  let latestInMonth = "";
  for (const tanggal of txDates) {
    if (tanggal.startsWith(prefix) && tanggal > latestInMonth) {
      latestInMonth = tanggal;
    }
  }
  if (latestInMonth) return latestInMonth;
  if (earlySetorTanggal && earlySetorTanggal < `${ym}-01`) {
    return earlySetorTanggal;
  }
  return `${ym}-01`;
}

export interface SetoranWajibItem {
  id: number;
  bulan: string;
  tujuan: SetoranTujuanType;
  nominalDisetor: number;
  tanggalSetor: string;
  penerima: string | null;
  catatan: string | null;
}

export type SetoranPosStatus =
  | "kosong"
  | "belum_disetor"
  | "ada_susulan"
  | "sudah_disetor"
  | "lebih_catat";

export interface SetoranPosDetail {
  tujuan: SetoranTujuanType;
  targetNominal: number;
  realisasiNominal: number;
  selisihTarget: number;
  nominalDisetor: number;
  sisaBelumDisetor: number;
  status: SetoranPosStatus;
  tanggalSetor: string | null;
  penerima: string | null;
  catatan: string | null;
  setoranId: number | null;
}

export interface KontribusiKkBulanan {
  transaksiId: number;
  tanggal: string;
  kepalaKeluargaId: number;
  namaKepalaKeluarga: string;
  blok: string;
  namaRumah: string;
  jumlahBulan: number;
  bulanIuran: string[];
  nominalRukem: number;
  nominalRw: number;
  sifatBayar: "tepat_waktu" | "bayar_di_muka" | "susulan";
}

export interface RekapSetoranBulananItem {
  bulan: string;
  isFuture: boolean;
  jumlahKkTarget: number;
  jumlahBulanIuranMasuk: number;
  rukem: SetoranPosDetail;
  rw: SetoranPosDetail;
  kontribusiList: KontribusiKkBulanan[];
}

function buildSetoranPosDetail(
  tujuan: SetoranTujuanType,
  targetNominal: number,
  realisasiNominal: number,
  setoran: SetoranWajibItem | undefined
): SetoranPosDetail {
  const nominalDisetor = setoran?.nominalDisetor ?? 0;
  const selisihTarget = Math.max(0, targetNominal - realisasiNominal);

  let status: SetoranPosStatus;
  let sisaBelumDisetor = 0;

  if (realisasiNominal === 0 && !setoran) {
    status = "kosong";
  } else if (!setoran) {
    status = "belum_disetor";
    sisaBelumDisetor = realisasiNominal;
  } else if (realisasiNominal > nominalDisetor) {
    status = "ada_susulan";
    sisaBelumDisetor = realisasiNominal - nominalDisetor;
  } else if (realisasiNominal < nominalDisetor) {
    status = "lebih_catat";
    sisaBelumDisetor = 0;
  } else {
    status = "sudah_disetor";
  }

  return {
    tujuan,
    targetNominal,
    realisasiNominal,
    selisihTarget,
    nominalDisetor,
    sisaBelumDisetor,
    status,
    tanggalSetor: setoran?.tanggalSetor ?? null,
    penerima: setoran?.penerima ?? null,
    catatan: setoran?.catatan ?? null,
    setoranId: setoran?.id ?? null,
  };
}

export function hitungRekapSetoranWajibBulanan(params: {
  keluargaList: Array<{
    id: number;
    namaKepalaKeluarga: string;
    namaRumah: string;
    blok: string;
    mulaiIuranBulan: string;
  }>;
  transaksiList: Array<{
    id: number;
    tanggal: string;
    tipe: "masuk" | "keluar";
  }>;
  pembayaranList: Array<{
    transaksiId: number;
    kepalaKeluargaId: number;
    bulan: string;
    nominalRukem: number;
    nominalRw: number;
  }>;
  setoranList: SetoranWajibItem[];
  pengaturanIuran: PengaturanAlokasiIuran;
  currentYm: string;
}): RekapSetoranBulananItem[] {
  const {
    keluargaList,
    transaksiList,
    pembayaranList,
    setoranList,
    pengaturanIuran,
    currentYm,
  } = params;

  const kkById = new Map(keluargaList.map((kk) => [kk.id, kk]));
  const txById = new Map(transaksiList.map((tx) => [tx.id, tx]));
  const setoranMap = new Map<string, SetoranWajibItem>();
  for (const s of setoranList) {
    setoranMap.set(`${s.bulan}:${s.tujuan}`, s);
  }

  // Kumpulkan batas bulan awal & akhir yang relevan
  let minYm = isValidBulan(pengaturanIuran.mulaiPeriodeBulan)
    ? pengaturanIuran.mulaiPeriodeBulan
    : currentYm;
  let maxYm = currentYm;

  for (const kk of keluargaList) {
    if (isValidBulan(kk.mulaiIuranBulan) && kk.mulaiIuranBulan < minYm) {
      minYm = kk.mulaiIuranBulan;
    }
  }
  for (const s of setoranList) {
    if (isValidBulan(s.bulan)) {
      if (s.bulan < minYm) minYm = s.bulan;
      if (s.bulan > maxYm) maxYm = s.bulan;
    }
  }

  // Kelompokkan realisasi pembayaran iuran berdasarkan bulan iuran masing-masing (pay.bulan)
  // sehingga pembayaran multi-bulan (bayar di muka maupun tunggakan) tercatat pada bulan setorannya masing-masing
  const monthlyPayments = new Map<
    string,
    {
      jumlahBulan: number;
      realisasiRukem: number;
      realisasiRw: number;
      byTx: Map<number, KontribusiKkBulanan>;
    }
  >();

  for (const pay of pembayaranList) {
    const tx = txById.get(pay.transaksiId);
    if (!tx || tx.tipe !== "masuk") continue;
    const payYm = pay.bulan;
    if (!isValidBulan(payYm)) continue;

    if (payYm < minYm) minYm = payYm;
    if (payYm > maxYm) maxYm = payYm;

    let bucket = monthlyPayments.get(payYm);
    if (!bucket) {
      bucket = {
        jumlahBulan: 0,
        realisasiRukem: 0,
        realisasiRw: 0,
        byTx: new Map(),
      };
      monthlyPayments.set(payYm, bucket);
    }

    bucket.jumlahBulan += 1;
    bucket.realisasiRukem += pay.nominalRukem;
    bucket.realisasiRw += pay.nominalRw;

    const txYm = tx.tanggal.slice(0, 7);
    const sifatBayar: KontribusiKkBulanan["sifatBayar"] =
      isValidBulan(txYm) && txYm < payYm
        ? "bayar_di_muka"
        : isValidBulan(txYm) && txYm > payYm
          ? "susulan"
          : "tepat_waktu";

    const existingContrib = bucket.byTx.get(tx.id);
    if (existingContrib) {
      existingContrib.jumlahBulan += 1;
      existingContrib.bulanIuran.push(pay.bulan);
      existingContrib.nominalRukem += pay.nominalRukem;
      existingContrib.nominalRw += pay.nominalRw;
    } else {
      const kk = kkById.get(pay.kepalaKeluargaId);
      bucket.byTx.set(tx.id, {
        transaksiId: tx.id,
        tanggal: tx.tanggal,
        kepalaKeluargaId: pay.kepalaKeluargaId,
        namaKepalaKeluarga: kk?.namaKepalaKeluarga ?? "Kepala Keluarga",
        blok: kk?.blok ?? "-",
        namaRumah: kk?.namaRumah ?? "-",
        jumlahBulan: 1,
        bulanIuran: [pay.bulan],
        nominalRukem: pay.nominalRukem,
        nominalRw: pay.nominalRw,
        sifatBayar,
      });
    }
  }

  const allMonths = generateMonthRange(minYm, maxYm).reverse();

  return allMonths.map((ym) => {
    const jumlahKkTarget = keluargaList.filter((kk) => {
      const mulai = isValidBulan(kk.mulaiIuranBulan)
        ? kk.mulaiIuranBulan
        : pengaturanIuran.mulaiPeriodeBulan;
      return mulai <= ym;
    }).length;

    const targetRukem = jumlahKkTarget * pengaturanIuran.alokasiRukem;
    const targetRw = jumlahKkTarget * pengaturanIuran.alokasiRw;

    const bucket = monthlyPayments.get(ym);
    const realisasiRukem = bucket?.realisasiRukem ?? 0;
    const realisasiRw = bucket?.realisasiRw ?? 0;
    const kontribusiList = bucket
      ? Array.from(bucket.byTx.values())
          .map((item) => ({
            ...item,
            bulanIuran: [...item.bulanIuran].sort(),
          }))
          .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      : [];

    return {
      bulan: ym,
      isFuture: ym > currentYm,
      jumlahKkTarget,
      jumlahBulanIuranMasuk: bucket?.jumlahBulan ?? 0,
      rukem: buildSetoranPosDetail(
        "rukem",
        targetRukem,
        realisasiRukem,
        setoranMap.get(`${ym}:rukem`)
      ),
      rw: buildSetoranPosDetail(
        "rw",
        targetRw,
        realisasiRw,
        setoranMap.get(`${ym}:rw`)
      ),
      kontribusiList,
    };
  });
}
