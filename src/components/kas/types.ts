import type { SetoranPosDetail } from "@/lib/iuran";

export interface KasIuranKeluargaItem {
  id: number;
  namaKepalaKeluarga: string;
  namaRumah: string;
  blok: string;
  mulaiIuranBulan: string;
  status: "menunggak" | "lunas" | "bayar_di_muka";
  tunggakanBulan: string[];
  bulanDiMuka: string[];
  totalNominalTunggakan: number;
}

export interface KasIuranSummary {
  totalKk: number;
  totalKkMenunggak: number;
  totalKkLunas: number;
  persenKepatuhan: number;
  totalBulanTunggakan: number;
  totalNominalTunggakan: number;
  nominalPerBulan: number;
  alokasiRt: number;
  alokasiRukem: number;
  alokasiRw: number;
  mulaiPeriodeBulan: string;
  totalBulanTerbayar: number;
  akumulasiRt: number;
  akumulasiRukem: number;
  akumulasiRw: number;
}

export interface KasBlokRekap {
  blok: string;
  totalKk: number;
  lunasKk: number;
  menunggakKk: number;
  totalNominalTunggakan: number;
  persenKepatuhan: number;
}

export interface KasSetoranBulananItem {
  bulan: string;
  jumlahKkTarget: number;
  jumlahBulanIuranMasuk: number;
  rukem: SetoranPosDetail;
  rw: SetoranPosDetail;
}

export function formatRupiah(num: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(num);
}
