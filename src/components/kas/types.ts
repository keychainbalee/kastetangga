export interface KasTunggakanKkItem {
  id: number;
  namaKepalaKeluarga: string;
  tunggakanBulan: string[];
}

export interface KasIuranSkemaInfo {
  nominalPerBulan: number;
  alokasiRt: number;
  alokasiRukem: number;
  alokasiRw: number;
}

export function formatRupiah(num: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(num);
}
