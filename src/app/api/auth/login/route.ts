import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { verifyDummyPassword, verifyPassword } from "@/lib/password";
import { attachSessionCookie, createSessionToken } from "@/lib/auth";
import {
  checkLoginRateLimit,
  formatRetryAfterIndo,
  getClientIp,
  LOGIN_MAX_ATTEMPTS,
  recordFailedLoginAttempt,
  resetLoginRateLimit,
} from "@/lib/rate-limit";
import { parseJsonObject, validateLoginInput } from "@/lib/validators";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const clientIp = getClientIp(request);

  try {
    // Cek blokir IP sebelum memproses body
    const ipLimit = await checkLoginRateLimit(clientIp, "");
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan login gagal (maksimal ${LOGIN_MAX_ATTEMPTS} kali). Silakan coba lagi dalam ${formatRetryAfterIndo(ipLimit.retryAfterSeconds)}.`,
          retryAfterSeconds: ipLimit.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_HEADERS,
            "Retry-After": String(ipLimit.retryAfterSeconds),
          },
        }
      );
    }

    const parsedBody = await parseJsonObject(request, 4096);
    if (!parsedBody.data) {
      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status, headers: NO_STORE_HEADERS }
      );
    }

    const validation = validateLoginInput(parsedBody.data);
    if (!validation.data) {
      return NextResponse.json(
        { error: validation.error },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { username, password } = validation.data;

    // Cek rate limit berdasarkan kombinasi IP & username (maks 5 kali percobaan gagal)
    const rateStatus = await checkLoginRateLimit(clientIp, username);
    if (!rateStatus.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan login gagal (maksimal ${LOGIN_MAX_ATTEMPTS} kali). Silakan coba lagi dalam ${formatRetryAfterIndo(rateStatus.retryAfterSeconds)}.`,
          retryAfterSeconds: rateStatus.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_HEADERS,
            "Retry-After": String(rateStatus.retryAfterSeconds),
          },
        }
      );
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.username, username))
      .limit(1);

    let passwordMatches = false;
    if (user) {
      passwordMatches = verifyPassword(password, user.passwordHash);
    } else {
      // Samakan waktu eksekusi scrypt agar penyerang tidak bisa menebak username yang terdaftar
      verifyDummyPassword(password);
    }

    if (!user || !passwordMatches) {
      const updatedLimit = await recordFailedLoginAttempt(clientIp, username);
      if (!updatedLimit.allowed) {
        return NextResponse.json(
          {
            error: `Percobaan login gagal mencapai batas maksimal ${LOGIN_MAX_ATTEMPTS} kali. Akun/IP diblokir sementara selama ${formatRetryAfterIndo(updatedLimit.retryAfterSeconds)}.`,
            retryAfterSeconds: updatedLimit.retryAfterSeconds,
          },
          {
            status: 429,
            headers: {
              ...NO_STORE_HEADERS,
              "Retry-After": String(updatedLimit.retryAfterSeconds),
            },
          }
        );
      }

      return NextResponse.json(
        {
          error: `Username atau kata sandi salah. Sisa percobaan: ${updatedLimit.remainingAttempts} kali.`,
          remainingAttempts: updatedLimit.remainingAttempts,
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    // Login berhasil: reset counter percobaan gagal
    await resetLoginRateLimit(clientIp, username);

    const token = createSessionToken({
      userId: user.id,
      username: user.username,
      nama: user.nama,
      role: user.role,
    });
    const response = NextResponse.json(
      {
        user: {
          id: user.id,
          username: user.username,
          nama: user.nama,
          role: user.role,
        },
      },
      { headers: NO_STORE_HEADERS }
    );

    attachSessionCookie(response, token);
    return response;
  } catch (err) {
    console.error("Error pada proses login:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan pada server saat login." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
