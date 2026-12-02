export interface RekeningBankConfig {
  id: string;
  bank: string;
  namaBankLengkap: string;
  nomor: string;
  atasNama: string;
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
 * Ubah data di file ini untuk memperbarui nomor rekening bank atau WA konfirmasi.
 */
export const REKENING_BANK: RekeningBankConfig = {
  id: "rekening-bca",
  bank: "BCA",
  namaBankLengkap: "Bank Central Asia (BCA)",
  nomor: "5776240733",
  atasNama: "Irfan Pambudi",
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

export function buildKonfirmasiWaUrl(): string {
  const pesan = [
    `Halo ${KONFIRMASI_WA.jabatan} (${KONFIRMASI_WA.namaPenerima}),`,
    "",
    "Saya ingin mengonfirmasi pembayaran iuran kas RT 05 / RW 17:",
    "- Nama KK: [Isi Nama]",
    "- Blok / No. Rumah: [Isi Blok & No. Rumah]",
    "- Periode Bulan: [Isi Bulan]",
    `- Tujuan Bayar: Transfer ${REKENING_BANK.bank} (${REKENING_BANK.nomor} a.n. ${REKENING_BANK.atasNama})`,
    "- Nominal: [Isi Nominal]",
    "",
    "Berikut saya lampirkan bukti transfernya. Terima kasih.",
  ].join("\n");

  return `https://wa.me/${KONFIRMASI_WA.nomorWa}?text=${encodeURIComponent(pesan)}`;
}
