import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireAdminApi } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { checkBurstRateLimit, getClientIp } from "@/lib/rate-limit";
import { parseJsonObject, validateCreateUserInput } from "@/lib/validators";

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const burst = checkBurstRateLimit(
    `admin:users:${getClientIp(request)}`,
    30,
    60_000
  );
  if (!burst.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Coba lagi sebentar lagi." },
      { status: 429, headers: { "Retry-After": String(burst.retryAfterSeconds) } }
    );
  }

  try {
    const parsedBody = await parseJsonObject(request, 8192);
    if (!parsedBody.data) {
      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status }
      );
    }

    const validation = validateCreateUserInput(parsedBody.data);
    if (!validation.data) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const { nama, username, password, role } = validation.data;

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, username))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "Username sudah terdaftar. Gunakan username lain." },
        { status: 409 }
      );
    }

    const [created] = await db
      .insert(users)
      .values({
        nama,
        username,
        passwordHash: hashPassword(password),
        role,
      })
      .returning({
        id: users.id,
        nama: users.nama,
        username: users.username,
        role: users.role,
        createdAt: users.createdAt,
      });

    revalidatePath("/admin");
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    console.error("Gagal menambah user:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat membuat akun pengguna." },
      { status: 500 }
    );
  }
}
