export type MetodePembayaranJenisType = "rekening" | "ewallet";

export const EWALLET_PROVIDERS = ["DANA", "GoPay", "ShopeePay"] as const;
export type EwalletProviderType = (typeof EWALLET_PROVIDERS)[number];

export const BANK_SUGGESTIONS = [
  "BCA",
  "BRI",
  "BNI",
  "Mandiri",
  "BSI",
  "BTN",
  "CIMB Niaga",
  "SeaBank",
  "Bank Jago",
] as const;

export interface MetodePembayaranItem {
  id: number;
  jenis: MetodePembayaranJenisType;
  provider: string;
  nomor: string;
  atasNama: string;
  aktif: boolean;
}

export interface KonfirmasiWaConfig {
  namaPenerima: string;
  jabatan: string;
  nomorDisplay: string;
  /** Format internasional tanpa tanda +, misal: 6289524840719 */
  nomorWa: string;
}

export const DEFAULT_REKENING_BANK: Omit<MetodePembayaranItem, "id"> = {
  jenis: "rekening",
  provider: "BCA",
  nomor: "5776240733",
  atasNama: "Irfan Pambudi",
  aktif: true,
};

export const DEFAULT_KONFIRMASI_WA: KonfirmasiWaConfig = {
  namaPenerima: "Irfan Pambudi",
  jabatan: "Bendahara Kas RT 05",
  nomorDisplay: "0895-2484-0719",
  nomorWa: "6289524840719",
};

export function normalizeCopyNumber(nomor: string): string {
  return nomor.replace(/[\s-]+/g, "");
}

/**
 * Menormalkan nomor telepon Indonesia (08xx / +628xx / 628xx) ke format internasional WhatsApp (628xx).
 */
export function normalizeWaNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith("62")) {
    return digits;
  }
  if (digits.startsWith("8")) {
    return `62${digits}`;
  }
  return digits;
}

export function buildKonfirmasiWaConfig(raw?: {
  waNamaPenerima?: string | null;
  waJabatan?: string | null;
  waNomor?: string | null;
}): KonfirmasiWaConfig {
  const namaPenerima =
    raw?.waNamaPenerima?.trim() || DEFAULT_KONFIRMASI_WA.namaPenerima;
  const jabatan = raw?.waJabatan?.trim() || DEFAULT_KONFIRMASI_WA.jabatan;
  const nomorDisplay =
    raw?.waNomor?.trim() || DEFAULT_KONFIRMASI_WA.nomorDisplay;
  const nomorWa =
    normalizeWaNumber(nomorDisplay) || DEFAULT_KONFIRMASI_WA.nomorWa;

  return {
    namaPenerima,
    jabatan,
    nomorDisplay,
    nomorWa,
  };
}

export function getProviderBadgeStyle(
  jenis: MetodePembayaranJenisType,
  provider: string
): string {
  const key = provider.trim().toLowerCase();
  if (jenis === "ewallet") {
    if (key === "dana") return "bg-[#118EEA] text-white";
    if (key === "gopay") return "bg-[#00AA13] text-white";
    if (key === "shopeepay" || key === "shopee") return "bg-[#EE4D2D] text-white";
    return "bg-emerald-600 text-white";
  }

  if (key.includes("bca")) return "bg-[#0060AF] text-white";
  if (key.includes("bri")) return "bg-[#00529C] text-white";
  if (key.includes("bni")) return "bg-[#F15A23] text-white";
  if (key.includes("mandiri")) return "bg-[#003D79] text-white";
  if (key.includes("bsi")) return "bg-[#00A39D] text-white";
  if (key.includes("btn")) return "bg-[#004A8F] text-white";
  if (key.includes("cimb")) return "bg-[#790008] text-white";
  return "bg-sky-700 text-white";
}

export function buildKonfirmasiWaUrl(
  waConfig: KonfirmasiWaConfig = DEFAULT_KONFIRMASI_WA,
  metodeList: MetodePembayaranItem[] = [],
  selectedMetode?: MetodePembayaranItem
): string {
  let tujuanText = "[Isi Metode Pembayaran]";
  if (selectedMetode) {
    const prefix = selectedMetode.jenis === "rekening" ? "Transfer" : "";
    tujuanText = `${prefix ? `${prefix} ` : ""}${selectedMetode.provider} (${selectedMetode.nomor} a.n. ${selectedMetode.atasNama})`;
  } else if (metodeList.length === 1) {
    const only = metodeList[0];
    const prefix = only.jenis === "rekening" ? "Transfer" : "";
    tujuanText = `${prefix ? `${prefix} ` : ""}${only.provider} (${only.nomor} a.n. ${only.atasNama})`;
  } else if (metodeList.length > 1) {
    const names = Array.from(new Set(metodeList.map((m) => m.provider))).join(
      " / "
    );
    tujuanText = `[Pilih: ${names}]`;
  }

  const pesan = [
    `Halo ${waConfig.jabatan} (${waConfig.namaPenerima}),`,
    "",
    "Saya ingin mengonfirmasi pembayaran iuran kas RT 05 / RW 17:",
    "- Nama KK: [Isi Nama]",
    "- Blok / No. Rumah: [Isi Blok & No. Rumah]",
    "- Periode Bulan: [Isi Bulan]",
    `- Tujuan Bayar: ${tujuanText}`,
    "- Nominal: [Isi Nominal]",
    "",
    "Berikut saya lampirkan bukti transfernya. Terima kasih.",
  ].join("\n");

  return `https://wa.me/${waConfig.nomorWa}?text=${encodeURIComponent(pesan)}`;
}
