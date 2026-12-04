import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const;
const MAX_PASSWORD_LENGTH = 128;

// Hash dummy untuk menyamakan waktu komputasi ketika username tidak ditemukan (anti user-enumeration timing attack)
const DUMMY_PASSWORD_HASH =
  "000102030405060708090a0b0c0d0e0f:" + "0".repeat(SCRYPT_KEYLEN * 2);

/**
 * Menghasilkan hash kata sandi menggunakan scrypt (N=16384, r=8, p=1) dengan salt acak 16-byte.
 */
export function hashPassword(password: string): string {
  if (typeof password !== "string" || password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
    throw new Error("Kata sandi tidak memenuhi batas panjang yang diizinkan.");
  }
  const salt = randomBytes(16).toString("hex");
  const derivedKey = scryptSync(
    password,
    salt,
    SCRYPT_KEYLEN,
    SCRYPT_OPTIONS
  ).toString("hex");
  return `${salt}:${derivedKey}`;
}

/**
 * Memverifikasi kata sandi mentah terhadap hash yang tersimpan di database secara constant-time.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  if (
    typeof password !== "string" ||
    typeof storedHash !== "string" ||
    password.length === 0 ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    return false;
  }

  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;

  const [salt, keyHex] = parts;
  if (
    !/^[0-9a-f]{32}$/i.test(salt) ||
    !/^[0-9a-f]{128}$/i.test(keyHex)
  ) {
    return false;
  }

  try {
    const keyBuffer = Buffer.from(keyHex, "hex");
    const derivedBuffer = scryptSync(
      password,
      salt,
      SCRYPT_KEYLEN,
      SCRYPT_OPTIONS
    );

    if (keyBuffer.length !== derivedBuffer.length) return false;
    return timingSafeEqual(keyBuffer, derivedBuffer);
  } catch {
    return false;
  }
}

/**
 * Menjalankan verifikasi dummy saat username tidak ditemukan agar jeda respons setara dengan password salah.
 */
export function verifyDummyPassword(password: string): void {
  const safePassword =
    typeof password === "string" && password.length > 0
      ? password.slice(0, MAX_PASSWORD_LENGTH)
      : "dummy-password";
  verifyPassword(safePassword, DUMMY_PASSWORD_HASH);
}
