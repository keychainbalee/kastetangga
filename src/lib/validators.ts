import { isValidBulan } from "./iuran";

export interface TransaksiPayload {
  tanggal: string;
  tipe: "masuk" | "keluar";
  kategori: string;
  uraian: string;
  nominal: number;
  kepalaKeluargaId: number | null;
  bulanIuran: string[];
}

/**
 * Memvalidasi dan menormalkan payload transaksi kas dari body JSON.
 */
export function validateTransaksiInput(body: Record<string, unknown>): {
  data?: TransaksiPayload;
  error?: string;
} {
  const tanggal = typeof body.tanggal === "string" ? body.tanggal.trim() : "";
  const tipe = body.tipe;
  const kategori = typeof body.kategori === "string" ? body.kategori.trim() : "";
  const uraian = typeof body.uraian === "string" ? body.uraian.trim() : "";
  const nominalNum = Number(body.nominal);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
    return { error: "Format tanggal tidak valid (gunakan YYYY-MM-DD)." };
  }
  if (tipe !== "masuk" && tipe !== "keluar") {
    return { error: "Tipe transaksi harus 'masuk' atau 'keluar'." };
  }
  if (!kategori) {
    return { error: "Kategori transaksi wajib diisi." };
  }
  if (!uraian) {
    return { error: "Uraian transaksi wajib diisi." };
  }
  if (!Number.isInteger(nominalNum) || nominalNum <= 0) {
    return { error: "Nominal harus berupa angka bulat positif." };
  }

  let kepalaKeluargaId: number | null = null;
  if (
    tipe === "masuk" &&
    body.kepalaKeluargaId !== null &&
    body.kepalaKeluargaId !== undefined &&
    body.kepalaKeluargaId !== ""
  ) {
    const parsedKkId = Number(body.kepalaKeluargaId);
    if (!Number.isInteger(parsedKkId) || parsedKkId <= 0) {
      return { error: "Pilihan kepala keluarga tidak valid." };
    }
    kepalaKeluargaId = parsedKkId;
  }

  let bulanIuran: string[] = [];
  if (Array.isArray(body.bulanIuran) && body.bulanIuran.length > 0) {
    if (tipe !== "masuk" || kepalaKeluargaId === null) {
      return {
        error:
          "Pilih tipe Kas Masuk dan Kepala Keluarga untuk mencatat bulan iuran.",
      };
    }

    const validMonths = new Set<string>();
    for (const item of body.bulanIuran) {
      if (typeof item !== "string" || !isValidBulan(item.trim())) {
        return { error: "Format bulan iuran tidak valid (gunakan YYYY-MM)." };
      }
      validMonths.add(item.trim());
    }
    bulanIuran = Array.from(validMonths).sort();
  }

  return {
    data: {
      tanggal,
      tipe,
      kategori,
      uraian,
      nominal: nominalNum,
      kepalaKeluargaId,
      bulanIuran,
    },
  };
}

export interface KategoriPayload {
  nama: string;
  tipe: "masuk" | "keluar";
}

/**
 * Memvalidasi input kategori kas (nama & tipe arus kas).
 */
export function validateKategoriInput(body: Record<string, unknown>): {
  data?: KategoriPayload;
  error?: string;
} {
  const nama = typeof body.nama === "string" ? body.nama.trim() : "";
  const tipe = body.tipe;

  if (!nama || nama.length < 2 || nama.length > 50) {
    return { error: "Nama kategori harus 2-50 karakter." };
  }
  if (tipe !== "masuk" && tipe !== "keluar") {
    return { error: "Tipe kategori harus 'masuk' atau 'keluar'." };
  }

  return {
    data: {
      nama,
      tipe,
    },
  };
}

export interface KepalaKeluargaPayload {
  namaKepalaKeluarga: string;
  namaRumah: string;
  blok: string;
  mulaiIuranBulan?: string;
}

/**
 * Memvalidasi input data kepala keluarga (nama kepala keluarga, nama rumah, blok, dan bulan mulai iuran).
 */
export function validateKepalaKeluargaInput(body: Record<string, unknown>): {
  data?: KepalaKeluargaPayload;
  error?: string;
} {
  const namaKepalaKeluarga =
    typeof body.namaKepalaKeluarga === "string"
      ? body.namaKepalaKeluarga.trim()
      : "";
  const namaRumah =
    typeof body.namaRumah === "string" ? body.namaRumah.trim() : "";
  const blok = typeof body.blok === "string" ? body.blok.trim() : "";
  const rawMulai =
    typeof body.mulaiIuranBulan === "string"
      ? body.mulaiIuranBulan.trim()
      : "";

  if (namaKepalaKeluarga.length < 2 || namaKepalaKeluarga.length > 100) {
    return { error: "Nama kepala keluarga harus 2-100 karakter." };
  }
  if (namaRumah.length < 1 || namaRumah.length > 60) {
    return { error: "Nama / nomor rumah harus 1-60 karakter." };
  }
  if (blok.length < 1 || blok.length > 30) {
    return { error: "Blok rumah harus 1-30 karakter." };
  }
  if (rawMulai && !isValidBulan(rawMulai)) {
    return { error: "Format bulan mulai iuran tidak valid (gunakan YYYY-MM)." };
  }

  return {
    data: {
      namaKepalaKeluarga,
      namaRumah,
      blok,
      ...(rawMulai ? { mulaiIuranBulan: rawMulai } : {}),
    },
  };
}

export interface PengaturanIuranPayload {
  nominalPerBulan: number;
  alokasiRt: number;
  alokasiRukem: number;
  alokasiRw: number;
  mulaiPeriodeBulan: string;
}

/**
 * Memvalidasi input pengaturan tarif, alokasi pos (RT, Rukem, RW), dan periode mulai iuran kas RT.
 */
export function validatePengaturanIuranInput(body: Record<string, unknown>): {
  data?: PengaturanIuranPayload;
  error?: string;
} {
  const alokasiRt = Number(body.alokasiRt);
  const alokasiRukem = Number(body.alokasiRukem);
  const alokasiRw = Number(body.alokasiRw);
  const mulaiPeriodeBulan =
    typeof body.mulaiPeriodeBulan === "string"
      ? body.mulaiPeriodeBulan.trim()
      : "";

  if (!Number.isInteger(alokasiRt) || alokasiRt < 0) {
    return { error: "Alokasi Kas RT harus berupa angka bulat 0 atau positif." };
  }
  if (!Number.isInteger(alokasiRukem) || alokasiRukem < 0) {
    return { error: "Potongan Rukem harus berupa angka bulat 0 atau positif." };
  }
  if (!Number.isInteger(alokasiRw) || alokasiRw < 0) {
    return { error: "Potongan RW harus berupa angka bulat 0 atau positif." };
  }

  const nominalPerBulan = alokasiRt + alokasiRukem + alokasiRw;
  if (nominalPerBulan <= 0) {
    return {
      error: "Total tarif iuran per bulan (RT + Rukem + RW) harus lebih dari Rp 0.",
    };
  }
  if (!isValidBulan(mulaiPeriodeBulan)) {
    return { error: "Format bulan mulai periode tidak valid (gunakan YYYY-MM)." };
  }

  return {
    data: {
      nominalPerBulan,
      alokasiRt,
      alokasiRukem,
      alokasiRw,
      mulaiPeriodeBulan,
    },
  };
}

export interface SetoranWajibPayload {
  bulan: string;
  tujuan: "rukem" | "rw";
  nominalDisetor: number;
  tanggalSetor: string;
  penerima: string | null;
  catatan: string | null;
}

/**
 * Memvalidasi input pencatatan penyetoran fisik wajib bulanan ke Rukem atau RW.
 */
export function validateSetoranWajibInput(body: Record<string, unknown>): {
  data?: SetoranWajibPayload;
  error?: string;
} {
  const bulan = typeof body.bulan === "string" ? body.bulan.trim() : "";
  const tujuan = body.tujuan;
  const nominalDisetor = Number(body.nominalDisetor);
  const tanggalSetor =
    typeof body.tanggalSetor === "string" ? body.tanggalSetor.trim() : "";
  const rawPenerima =
    typeof body.penerima === "string" ? body.penerima.trim() : "";
  const rawCatatan =
    typeof body.catatan === "string" ? body.catatan.trim() : "";

  if (!isValidBulan(bulan)) {
    return { error: "Format bulan setoran tidak valid (gunakan YYYY-MM)." };
  }
  if (tujuan !== "rukem" && tujuan !== "rw") {
    return { error: "Tujuan setoran harus 'rukem' atau 'rw'." };
  }
  if (!Number.isInteger(nominalDisetor) || nominalDisetor <= 0) {
    return { error: "Nominal yang disetor harus angka bulat positif." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalSetor)) {
    return { error: "Format tanggal setor tidak valid (gunakan YYYY-MM-DD)." };
  }
  if (rawPenerima.length > 100) {
    return { error: "Nama penerima maksimal 100 karakter." };
  }
  if (rawCatatan.length > 200) {
    return { error: "Catatan penyetoran maksimal 200 karakter." };
  }

  return {
    data: {
      bulan,
      tujuan,
      nominalDisetor,
      tanggalSetor,
      penerima: rawPenerima || null,
      catatan: rawCatatan || null,
    },
  };
}
