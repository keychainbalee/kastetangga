export type EmoneyBrand = "gopay" | "dana";

export interface EmoneyItem {
  id: string;
  brand: EmoneyBrand;
  penyedia: string;
  nomor: string;
  atasNama: string;
}

export interface QrisStatisConfig {
  namaMerchant: string;
  nmid: string;
  imagePath: string;
  keterangan: string;
}

export interface KonfirmasiWaConfig {
  namaPenerima: string;
  jabatan: string;
  nomorDisplay: string;
  /** Format internasional tanpa tanda +, misal: 6289524840719 */
  nomorWa: string;
}

/**
 * Konfigurasi statis tujuan pembayaran iuran kas RT 05 / RW 17.
 * Ubah data di file ini untuk memperbarui nomor e-money, QRIS, atau WA konfirmasi.
 */
export const E_MONEY_LIST: EmoneyItem[] = [
  {
    id: "emoney-gopay",
    brand: "gopay",
    penyedia: "GoPay",
    nomor: "0895-2484-0719",
    atasNama: "Irfan Pambudi",
  },
  {
    id: "emoney-dana",
    brand: "dana",
    penyedia: "DANA",
    nomor: "0895-2484-0719",
    atasNama: "Irfan Pambudi",
  },
];

/**
 * Letakkan gambar QRIS statis di `public/qris-rt05.png` (atau ubah `imagePath` di bawah).
 */
export const QRIS_STATIS: QrisStatisConfig = {
  namaMerchant: "KAS RT 05 / RW 17 MUKTIWARI",
  nmid: "ID1020000000000",
  imagePath: "/qris-rt05.png",
  keterangan:
    "Pindai menggunakan aplikasi m-Banking atau e-money berlogo QRIS.",
};

export const KONFIRMASI_WA: KonfirmasiWaConfig = {
  namaPenerima: "Irfan Pambudi",
  jabatan: "Bendahara Kas RT 05",
  nomorDisplay: "0895-2484-0719",
  nomorWa: "6289524840719",
};

export function normalizeCopyNumber(nomor: string): string {
  return nomor.replace(/[\s-]+/g, "");
}

export function buildKonfirmasiWaUrl(nominalBulanan: number): string {
  const nominalText = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(nominalBulanan);

  const pesan = [
    `Halo ${KONFIRMASI_WA.jabatan} (${KONFIRMASI_WA.namaPenerima}),`,
    "",
    "Saya ingin mengonfirmasi pembayaran iuran kas RT 05 / RW 17:",
    "- Nama KK: [Isi Nama]",
    "- Blok / No. Rumah: [Isi Blok & No. Rumah]",
    "- Periode Bulan: [Isi Bulan]",
    "- Tujuan Bayar: [GoPay / DANA / QRIS]",
    `- Nominal: ${nominalText}`,
    "",
    "Berikut saya lampirkan bukti pembayarannya. Terima kasih.",
  ].join("\n");

  return `https://wa.me/${KONFIRMASI_WA.nomorWa}?text=${encodeURIComponent(pesan)}`;
}
