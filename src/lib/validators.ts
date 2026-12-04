import { isValidBulan } from "./iuran";
import {
  EWALLET_PROVIDERS,
  normalizeWaNumber,
  type MetodePembayaranJenisType,
} from "./pembayaran-config";

const MAX_NOMINAL_RUPIAH = 1_000_000_000; // Rp 1 Miliar
const MAX_ALOKASI_PER_POS = 100_000_000; // Rp 100 Juta
const MAX_BULAN_PER_TX = 36;
const MIN_VALID_YEAR = 2000;
const MAX_VALID_YEAR = 2100;
const DEFAULT_MAX_JSON_BYTES = 64 * 1024; // 64 KB

// Karakter kontrol ASCII tidak wajar (termasuk null byte \x00)
const UNSAFE_CONTROL_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;

export function hasUnsafeControlChars(value: string): boolean {
  return UNSAFE_CONTROL_CHARS_RE.test(value);
}

/**
 * Membaca dan memvalidasi body JSON request agar pasti berupa object biasa (bukan null/array/primitif/oversized).
 */
export async function parseJsonObject(
  request: Request,
  maxBytes = DEFAULT_MAX_JSON_BYTES
): Promise<
  | { data: Record<string, unknown>; error?: never; status?: never }
  | { data?: never; error: string; status: number }
> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return {
        error: "Ukuran payload permintaan terlalu besar.",
        status: 413,
      };
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return { error: "Gagal membaca body permintaan.", status: 400 };
  }

  if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
    return {
      error: "Ukuran payload permintaan terlalu besar.",
      status: 413,
    };
  }

  if (!rawText.trim()) {
    return { error: "Body permintaan JSON tidak boleh kosong.", status: 400 };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { error: "Format JSON pada body permintaan tidak valid.", status: 400 };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      error: "Body permintaan harus berupa objek JSON yang valid.",
      status: 400,
    };
  }

  return { data: parsed as Record<string, unknown> };
}

/**
 * Memvalidasi ID numerik bulat positif secara ketat (menolak "1e2", "01", spasi, desimal, dll).
 */
export function parsePositiveIntId(rawId: string): number | null {
  if (typeof rawId !== "string" || !/^[1-9]\d{0,9}$/.test(rawId)) {
    return null;
  }
  const num = Number(rawId);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

/**
 * Mem-parse bilangan bulat secara ketat: menolak boolean, null, string kosong, array, desimal, & notasi ilmiah.
 */
export function parseStrictInt(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^-?\d{1,12}$/.test(trimmed)) return null;
    const num = Number(trimmed);
    return Number.isSafeInteger(num) ? num : null;
  }
  return null;
}

/**
 * Memvalidasi tanggal kalender nyata berformat YYYY-MM-DD (menolak 2026-02-31, tahun 0000, dsb).
 */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) {
    return false;
  }
  const [yStr, mStr, dStr] = value.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (y < MIN_VALID_YEAR || y > MAX_VALID_YEAR) return false;

  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Memvalidasi bulan berformat YYYY-MM dalam rentang tahun wajar (2000-2100).
 */
export function isValidYearMonthInRange(value: string): boolean {
  if (!isValidBulan(value)) return false;
  const year = Number(value.slice(0, 4));
  return year >= MIN_VALID_YEAR && year <= MAX_VALID_YEAR;
}

/**
 * Memvalidasi kekuatan kata sandi untuk pembuatan akun baru:
 * minimal 8 karakter (maks 128) serta wajib gabungan huruf (kata), angka, dan simbol.
 */
export function validatePasswordStrength(password: unknown): {
  valid: boolean;
  error?: string;
} {
  if (typeof password !== "string") {
    return { valid: false, error: "Kata sandi wajib berupa teks." };
  }
  if (hasUnsafeControlChars(password)) {
    return {
      valid: false,
      error: "Kata sandi mengandung karakter kontrol yang tidak diizinkan.",
    };
  }
  if (password.length < 8 || password.length > 128) {
    return {
      valid: false,
      error: "Kata sandi harus 8-128 karakter.",
    };
  }

  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(password);

  if (!hasLetter || !hasNumber || !hasSymbol) {
    return {
      valid: false,
      error:
        "Kata sandi wajib menggabungkan huruf/kata, angka, dan simbol (contoh: Warga#2026!).",
    };
  }

  return { valid: true };
}

export interface LoginPayload {
  username: string;
  password: string;
}

export function validateLoginInput(body: Record<string, unknown>): {
  data?: LoginPayload;
  error?: string;
} {
  if (typeof body.username !== "string" || typeof body.password !== "string") {
    return { error: "Username dan kata sandi wajib diisi dengan format teks." };
  }

  const username = body.username.trim().toLowerCase();
  const password = body.password;

  if (!username || !password) {
    return { error: "Username dan kata sandi wajib diisi." };
  }
  if (
    username.length > 50 ||
    hasUnsafeControlChars(username) ||
    !/^[a-z0-9_.-]+$/.test(username)
  ) {
    return { error: "Format username tidak valid." };
  }
  if (password.length > 128 || hasUnsafeControlChars(password)) {
    return { error: "Format kata sandi tidak valid." };
  }

  return { data: { username, password } };
}

export interface CreateUserPayload {
  nama: string;
  username: string;
  password: string;
  role: "admin" | "user";
}

export function validateCreateUserInput(body: Record<string, unknown>): {
  data?: CreateUserPayload;
  error?: string;
} {
  if (typeof body.nama !== "string") {
    return { error: "Nama lengkap wajib diisi." };
  }
  const nama = body.nama.trim();
  if (nama.length < 2 || nama.length > 100 || hasUnsafeControlChars(nama)) {
    return { error: "Nama lengkap harus 2-100 karakter valid." };
  }

  if (typeof body.username !== "string") {
    return { error: "Username wajib diisi." };
  }
  const username = body.username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,30}$/.test(username)) {
    return {
      error:
        "Username harus 3-30 karakter (huruf kecil, angka, titik, strip, atau garis bawah).",
    };
  }

  const passwordCheck = validatePasswordStrength(body.password);
  if (!passwordCheck.valid) {
    return { error: passwordCheck.error };
  }

  if (body.role !== "admin" && body.role !== "user") {
    return { error: "Role harus 'admin' atau 'user'." };
  }

  return {
    data: {
      nama,
      username,
      password: body.password as string,
      role: body.role,
    },
  };
}

export function validateUpdateUserRoleInput(body: Record<string, unknown>): {
  data?: { role: "admin" | "user" };
  error?: string;
} {
  if (body.role !== "admin" && body.role !== "user") {
    return { error: "Role harus 'admin' atau 'user'." };
  }
  return { data: { role: body.role } };
}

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
  const nominalNum = parseStrictInt(body.nominal);

  if (!isValidIsoDate(tanggal)) {
    return {
      error: "Tanggal tidak valid (gunakan tanggal kalender YYYY-MM-DD yang benar).",
    };
  }
  if (tipe !== "masuk" && tipe !== "keluar") {
    return { error: "Tipe transaksi harus 'masuk' atau 'keluar'." };
  }
  if (
    kategori.length < 2 ||
    kategori.length > 50 ||
    hasUnsafeControlChars(kategori)
  ) {
    return { error: "Kategori transaksi harus 2-50 karakter valid." };
  }
  if (uraian.length < 2 || uraian.length > 250 || hasUnsafeControlChars(uraian)) {
    return { error: "Uraian transaksi harus 2-250 karakter valid." };
  }
  if (nominalNum === null || nominalNum <= 0 || nominalNum > MAX_NOMINAL_RUPIAH) {
    return {
      error: "Nominal harus berupa angka bulat positif (maksimal Rp 1.000.000.000).",
    };
  }

  let kepalaKeluargaId: number | null = null;
  const hasKkInput =
    body.kepalaKeluargaId !== null &&
    body.kepalaKeluargaId !== undefined &&
    body.kepalaKeluargaId !== "";

  if (hasKkInput) {
    if (tipe !== "masuk") {
      return {
        error: "Kepala keluarga hanya dapat dipilih untuk transaksi Kas Masuk.",
      };
    }
    const parsedKkId = parseStrictInt(body.kepalaKeluargaId);
    if (parsedKkId === null || parsedKkId <= 0) {
      return { error: "Pilihan kepala keluarga tidak valid." };
    }
    kepalaKeluargaId = parsedKkId;
  }

  let bulanIuran: string[] = [];
  if (body.bulanIuran !== undefined && body.bulanIuran !== null) {
    if (!Array.isArray(body.bulanIuran)) {
      return { error: "Format daftar bulan iuran harus berupa array." };
    }
    if (body.bulanIuran.length > MAX_BULAN_PER_TX) {
      return {
        error: `Maksimal ${MAX_BULAN_PER_TX} bulan iuran dalam satu transaksi.`,
      };
    }
    if (body.bulanIuran.length > 0) {
      if (tipe !== "masuk" || kepalaKeluargaId === null) {
        return {
          error:
            "Pilih tipe Kas Masuk dan Kepala Keluarga untuk mencatat bulan iuran.",
        };
      }

      const validMonths = new Set<string>();
      for (const item of body.bulanIuran) {
        if (typeof item !== "string" || !isValidYearMonthInRange(item.trim())) {
          return { error: "Format bulan iuran tidak valid (gunakan YYYY-MM)." };
        }
        validMonths.add(item.trim());
      }
      bulanIuran = Array.from(validMonths).sort();
    }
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

  if (nama.length < 2 || nama.length > 50 || hasUnsafeControlChars(nama)) {
    return { error: "Nama kategori harus 2-50 karakter valid." };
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

  const hasMulaiInput =
    body.mulaiIuranBulan !== undefined &&
    body.mulaiIuranBulan !== null &&
    body.mulaiIuranBulan !== "";

  if (
    namaKepalaKeluarga.length < 2 ||
    namaKepalaKeluarga.length > 100 ||
    hasUnsafeControlChars(namaKepalaKeluarga)
  ) {
    return { error: "Nama kepala keluarga harus 2-100 karakter valid." };
  }
  if (
    namaRumah.length < 1 ||
    namaRumah.length > 60 ||
    hasUnsafeControlChars(namaRumah)
  ) {
    return { error: "Nama / nomor rumah harus 1-60 karakter valid." };
  }
  if (blok.length < 1 || blok.length > 30 || hasUnsafeControlChars(blok)) {
    return { error: "Blok rumah harus 1-30 karakter valid." };
  }

  let mulaiIuranBulan: string | undefined;
  if (hasMulaiInput) {
    if (typeof body.mulaiIuranBulan !== "string") {
      return { error: "Format bulan mulai iuran tidak valid (gunakan YYYY-MM)." };
    }
    const trimmed = body.mulaiIuranBulan.trim();
    if (!isValidYearMonthInRange(trimmed)) {
      return { error: "Format bulan mulai iuran tidak valid (gunakan YYYY-MM)." };
    }
    mulaiIuranBulan = trimmed;
  }

  return {
    data: {
      namaKepalaKeluarga,
      namaRumah,
      blok,
      ...(mulaiIuranBulan ? { mulaiIuranBulan } : {}),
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
  const alokasiRt = parseStrictInt(body.alokasiRt);
  const alokasiRukem = parseStrictInt(body.alokasiRukem);
  const alokasiRw = parseStrictInt(body.alokasiRw);
  const mulaiPeriodeBulan =
    typeof body.mulaiPeriodeBulan === "string"
      ? body.mulaiPeriodeBulan.trim()
      : "";

  if (alokasiRt === null || alokasiRt < 0 || alokasiRt > MAX_ALOKASI_PER_POS) {
    return { error: "Alokasi Kas RT harus berupa angka bulat 0 atau positif." };
  }
  if (
    alokasiRukem === null ||
    alokasiRukem < 0 ||
    alokasiRukem > MAX_ALOKASI_PER_POS
  ) {
    return { error: "Potongan Rukem harus berupa angka bulat 0 atau positif." };
  }
  if (alokasiRw === null || alokasiRw < 0 || alokasiRw > MAX_ALOKASI_PER_POS) {
    return { error: "Potongan RW harus berupa angka bulat 0 atau positif." };
  }

  const nominalPerBulan = alokasiRt + alokasiRukem + alokasiRw;
  if (nominalPerBulan <= 0) {
    return {
      error: "Total tarif iuran per bulan (RT + Rukem + RW) harus lebih dari Rp 0.",
    };
  }
  if (!isValidYearMonthInRange(mulaiPeriodeBulan)) {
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
  const nominalDisetor = parseStrictInt(body.nominalDisetor);
  const tanggalSetor =
    typeof body.tanggalSetor === "string" ? body.tanggalSetor.trim() : "";

  if (!isValidYearMonthInRange(bulan)) {
    return { error: "Format bulan setoran tidak valid (gunakan YYYY-MM)." };
  }
  if (tujuan !== "rukem" && tujuan !== "rw") {
    return { error: "Tujuan setoran harus 'rukem' atau 'rw'." };
  }
  if (
    nominalDisetor === null ||
    nominalDisetor <= 0 ||
    nominalDisetor > MAX_NOMINAL_RUPIAH
  ) {
    return {
      error:
        "Nominal yang disetor harus angka bulat positif (maksimal Rp 1.000.000.000).",
    };
  }
  if (!isValidIsoDate(tanggalSetor)) {
    return {
      error: "Tanggal setor tidak valid (gunakan tanggal kalender YYYY-MM-DD yang benar).",
    };
  }

  let penerima: string | null = null;
  if (body.penerima !== undefined && body.penerima !== null) {
    if (typeof body.penerima !== "string") {
      return { error: "Nama penerima harus berupa teks." };
    }
    const trimmed = body.penerima.trim();
    if (trimmed.length > 100 || hasUnsafeControlChars(trimmed)) {
      return { error: "Nama penerima maksimal 100 karakter valid." };
    }
    penerima = trimmed || null;
  }

  let catatan: string | null = null;
  if (body.catatan !== undefined && body.catatan !== null) {
    if (typeof body.catatan !== "string") {
      return { error: "Catatan penyetoran harus berupa teks." };
    }
    const trimmed = body.catatan.trim();
    if (trimmed.length > 200 || hasUnsafeControlChars(trimmed)) {
      return { error: "Catatan penyetoran maksimal 200 karakter valid." };
    }
    catatan = trimmed || null;
  }

  return {
    data: {
      bulan,
      tujuan,
      nominalDisetor,
      tanggalSetor,
      penerima,
      catatan,
    },
  };
}

export interface MetodePembayaranPayload {
  jenis: MetodePembayaranJenisType;
  provider: string;
  nomor: string;
  atasNama: string;
  aktif: boolean;
}

const EWALLET_CANONICAL_MAP = new Map<string, string>(
  EWALLET_PROVIDERS.map((name) => [name.toLowerCase(), name])
);

function normalizeEwalletProvider(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const key = raw.trim().toLowerCase();
  if (key === "shopee") return "ShopeePay";
  return EWALLET_CANONICAL_MAP.get(key) ?? null;
}

/**
 * Memvalidasi 1 item metode pembayaran (No Rekening Bank atau E-Wallet DANA/GoPay/ShopeePay).
 */
export function validateMetodePembayaranInput(body: Record<string, unknown>): {
  data?: MetodePembayaranPayload;
  error?: string;
} {
  const jenis = body.jenis;
  if (jenis !== "rekening" && jenis !== "ewallet") {
    return { error: "Jenis metode pembayaran harus 'rekening' atau 'ewallet'." };
  }

  let provider = "";
  if (jenis === "ewallet") {
    const canonical = normalizeEwalletProvider(body.provider);
    if (!canonical) {
      return {
        error: "Pilih e-wallet yang valid: DANA, GoPay, atau ShopeePay.",
      };
    }
    provider = canonical;
  } else {
    if (typeof body.provider !== "string") {
      return { error: "Nama bank wajib diisi." };
    }
    const trimmed = body.provider.trim();
    if (trimmed.length < 2 || trimmed.length > 50 || hasUnsafeControlChars(trimmed)) {
      return { error: "Nama bank harus 2-50 karakter valid." };
    }
    provider = trimmed;
  }

  if (typeof body.nomor !== "string") {
    return {
      error:
        jenis === "rekening"
          ? "Nomor rekening wajib diisi."
          : "Nomor e-wallet wajib diisi.",
    };
  }
  const nomor = body.nomor.trim();
  if (!/^[0-9\s-]+$/.test(nomor)) {
    return {
      error:
        jenis === "rekening"
          ? "Nomor rekening hanya boleh berisi angka, spasi, atau tanda hubung."
          : "Nomor e-wallet hanya boleh berisi angka, spasi, atau tanda hubung.",
    };
  }
  const digitsOnly = nomor.replace(/\D/g, "");
  if (jenis === "ewallet") {
    if (digitsOnly.length < 8 || digitsOnly.length > 16) {
      return { error: "Nomor e-wallet harus berisi 8-16 digit angka." };
    }
  } else if (digitsOnly.length < 6 || digitsOnly.length > 25) {
    return { error: "Nomor rekening harus berisi 6-25 digit angka." };
  }

  if (typeof body.atasNama !== "string") {
    return { error: "Nama pemilik rekening/akun wajib diisi." };
  }
  const atasNama = body.atasNama.trim();
  if (atasNama.length < 2 || atasNama.length > 100 || hasUnsafeControlChars(atasNama)) {
    return { error: "Atas nama harus 2-100 karakter valid." };
  }

  let aktif = true;
  if (body.aktif !== undefined) {
    if (typeof body.aktif !== "boolean") {
      return { error: "Status aktif harus berupa boolean (true/false)." };
    }
    aktif = body.aktif;
  }

  return {
    data: {
      jenis,
      provider,
      nomor,
      atasNama,
      aktif,
    },
  };
}

/**
 * Memvalidasi input pembuatan 1 atau lebih metode pembayaran sekaligus
 * (mendukung pilihan multi e-wallet DANA/GoPay/ShopeePay dalam satu form).
 */
export function validateCreateMetodePembayaranBatchInput(
  body: Record<string, unknown>
): {
  data?: MetodePembayaranPayload[];
  error?: string;
} {
  if (body.jenis === "ewallet" && Array.isArray(body.providers)) {
    if (body.providers.length === 0) {
      return {
        error: "Pilih minimal 1 e-wallet (DANA, GoPay, atau ShopeePay).",
      };
    }
    if (body.providers.length > EWALLET_PROVIDERS.length) {
      return { error: "Jumlah pilihan e-wallet melebihi batas yang tersedia." };
    }

    const seen = new Set<string>();
    const items: MetodePembayaranPayload[] = [];
    for (const rawProvider of body.providers) {
      const check = validateMetodePembayaranInput({
        ...body,
        provider: rawProvider,
      });
      if (!check.data) {
        return { error: check.error };
      }
      if (!seen.has(check.data.provider)) {
        seen.add(check.data.provider);
        items.push(check.data);
      }
    }
    return { data: items };
  }

  const single = validateMetodePembayaranInput(body);
  if (!single.data) {
    return { error: single.error };
  }
  return { data: [single.data] };
}

export interface KonfirmasiWaPayload {
  waNamaPenerima: string;
  waJabatan: string;
  waNomor: string;
}

export function validateKonfirmasiWaInput(body: Record<string, unknown>): {
  data?: KonfirmasiWaPayload;
  error?: string;
} {
  if (typeof body.waNamaPenerima !== "string") {
    return { error: "Nama penerima konfirmasi WhatsApp wajib diisi." };
  }
  const waNamaPenerima = body.waNamaPenerima.trim();
  if (
    waNamaPenerima.length < 2 ||
    waNamaPenerima.length > 100 ||
    hasUnsafeControlChars(waNamaPenerima)
  ) {
    return { error: "Nama penerima WhatsApp harus 2-100 karakter valid." };
  }

  if (typeof body.waJabatan !== "string") {
    return { error: "Jabatan penerima konfirmasi WhatsApp wajib diisi." };
  }
  const waJabatan = body.waJabatan.trim();
  if (
    waJabatan.length < 2 ||
    waJabatan.length > 80 ||
    hasUnsafeControlChars(waJabatan)
  ) {
    return { error: "Jabatan penerima WhatsApp harus 2-80 karakter valid." };
  }

  if (typeof body.waNomor !== "string") {
    return { error: "Nomor WhatsApp konfirmasi wajib diisi." };
  }
  const waNomor = body.waNomor.trim();
  if (!/^\+?[0-9\s-]+$/.test(waNomor) || waNomor.length > 25) {
    return {
      error: "Nomor WhatsApp hanya boleh berisi angka, spasi, tanda hubung, atau awalan +.",
    };
  }
  const normalized = normalizeWaNumber(waNomor);
  if (normalized.length < 10 || normalized.length > 16) {
    return { error: "Nomor WhatsApp harus berisi 10-16 digit angka yang valid." };
  }

  return {
    data: {
      waNamaPenerima,
      waJabatan,
      waNomor,
    },
  };
}
