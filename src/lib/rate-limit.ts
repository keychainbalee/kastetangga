import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";

export const LOGIN_MAX_ATTEMPTS = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 menit
export const LOGIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 menit

interface RateLimitEntry {
  count: number;
  resetAt: number;
  blockedUntil: number;
}

type DbExecutor = typeof db;

let rateLimitTableReady = false;
let rateLimitTablePromise: Promise<void> | null = null;

// Fallback in-memory bila database sementara tidak terjangkau + untuk API burst limiter
const memoryStore = new Map<string, RateLimitEntry>();
const MEMORY_MAX_KEYS = 5000;

function pruneMemoryStore(now: number) {
  if (memoryStore.size <= MEMORY_MAX_KEYS) return;
  for (const [k, v] of memoryStore) {
    if (v.resetAt <= now && v.blockedUntil <= now) {
      memoryStore.delete(k);
    }
  }
}

export async function ensureRateLimitTable(
  executor: DbExecutor = db
): Promise<void> {
  if (executor === db && rateLimitTableReady) return;
  if (executor === db && rateLimitTablePromise) return rateLimitTablePromise;

  const task = (async () => {
    await executor.run(
      sql.raw(`CREATE TABLE IF NOT EXISTS rate_limits (
        key text PRIMARY KEY NOT NULL,
        count integer NOT NULL DEFAULT 0,
        reset_at integer NOT NULL,
        blocked_until integer NOT NULL DEFAULT 0
      )`)
    );
    if (executor === db) {
      rateLimitTableReady = true;
    }
  })().catch((err) => {
    if (executor === db) {
      rateLimitTablePromise = null;
    }
    throw err;
  });

  if (executor === db) {
    rateLimitTablePromise = task;
  }
  return task;
}

/**
 * Mengambil alamat IP klien dari header proxy secara aman.
 */
export function getClientIp(request: Request): string {
  const candidates = [
    request.headers.get("cf-connecting-ip"),
    request.headers.get("x-real-ip"),
    request.headers.get("x-forwarded-for")?.split(",")[0],
  ];

  for (const raw of candidates) {
    const cleaned = raw?.trim() ?? "";
    if (
      cleaned &&
      cleaned.length <= 64 &&
      /^[0-9a-fA-F:.]+$/.test(cleaned)
    ) {
      return cleaned;
    }
  }

  return "unknown";
}

function buildLoginKeys(ip: string, username: string): string[] {
  const keys = [`login:ip:${ip}`];
  const normalizedUser = username.trim().toLowerCase();
  if (normalizedUser) {
    keys.push(`login:user:${normalizedUser}`);
  }
  return keys;
}

async function readEntry(
  key: string,
  executor: DbExecutor
): Promise<RateLimitEntry | null> {
  try {
    await ensureRateLimitTable(executor);
    const [row] = await executor
      .select({
        count: rateLimits.count,
        resetAt: rateLimits.resetAt,
        blockedUntil: rateLimits.blockedUntil,
      })
      .from(rateLimits)
      .where(eq(rateLimits.key, key))
      .limit(1);
    return row ?? null;
  } catch {
    return memoryStore.get(key) ?? null;
  }
}

async function writeEntry(
  key: string,
  entry: RateLimitEntry,
  now: number,
  executor: DbExecutor
): Promise<void> {
  pruneMemoryStore(now);
  memoryStore.set(key, entry);
  try {
    await ensureRateLimitTable(executor);
    await executor
      .insert(rateLimits)
      .values({
        key,
        count: entry.count,
        resetAt: entry.resetAt,
        blockedUntil: entry.blockedUntil,
      })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: {
          count: entry.count,
          resetAt: entry.resetAt,
          blockedUntil: entry.blockedUntil,
        },
      });
  } catch {
    // Fallback sudah disimpan di memoryStore
  }
}

async function deleteEntry(key: string, executor: DbExecutor): Promise<void> {
  memoryStore.delete(key);
  try {
    await ensureRateLimitTable(executor);
    await executor.delete(rateLimits).where(eq(rateLimits.key, key));
  } catch {
    // Abaikan jika gagal menghapus
  }
}

export interface LoginRateLimitStatus {
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
}

/**
 * Mengecek apakah percobaan login dari IP / username sedang diblokir (melebihi 5 percobaan gagal).
 */
export async function checkLoginRateLimit(
  ip: string,
  username: string,
  options?: { now?: number; executor?: DbExecutor }
): Promise<LoginRateLimitStatus> {
  const now = options?.now ?? Date.now();
  const executor = options?.executor ?? db;
  const keys = buildLoginKeys(ip, username);

  let maxBlockedUntil = 0;
  let maxCount = 0;

  for (const key of keys) {
    const entry = await readEntry(key, executor);
    if (!entry) continue;

    if (entry.blockedUntil > now) {
      if (entry.blockedUntil > maxBlockedUntil) {
        maxBlockedUntil = entry.blockedUntil;
      }
      maxCount = LOGIN_MAX_ATTEMPTS;
    } else if (entry.resetAt > now) {
      if (entry.count > maxCount) {
        maxCount = entry.count;
      }
    }
  }

  if (maxBlockedUntil > now) {
    return {
      allowed: false,
      remainingAttempts: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((maxBlockedUntil - now) / 1000)),
    };
  }

  return {
    allowed: true,
    remainingAttempts: Math.max(0, LOGIN_MAX_ATTEMPTS - maxCount),
    retryAfterSeconds: 0,
  };
}

/**
 * Mencatat 1 percobaan login gagal; memblokir otomatis setelah mencapai 5 kali kegagalan.
 */
export async function recordFailedLoginAttempt(
  ip: string,
  username: string,
  options?: { now?: number; executor?: DbExecutor }
): Promise<LoginRateLimitStatus> {
  const now = options?.now ?? Date.now();
  const executor = options?.executor ?? db;
  const keys = buildLoginKeys(ip, username);

  let maxBlockedUntil = 0;
  let maxCount = 0;

  for (const key of keys) {
    const existing = await readEntry(key, executor);
    const isExpired =
      !existing || (existing.resetAt <= now && existing.blockedUntil <= now);

    const nextCount = isExpired ? 1 : existing.count + 1;
    const nextResetAt = isExpired ? now + LOGIN_WINDOW_MS : existing.resetAt;
    const nextBlockedUntil =
      nextCount >= LOGIN_MAX_ATTEMPTS
        ? Math.max(existing?.blockedUntil ?? 0, now + LOGIN_LOCKOUT_MS)
        : 0;

    await writeEntry(
      key,
      {
        count: nextCount,
        resetAt: nextResetAt,
        blockedUntil: nextBlockedUntil,
      },
      now,
      executor
    );

    if (nextCount > maxCount) maxCount = nextCount;
    if (nextBlockedUntil > maxBlockedUntil) maxBlockedUntil = nextBlockedUntil;
  }

  if (maxBlockedUntil > now) {
    return {
      allowed: false,
      remainingAttempts: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((maxBlockedUntil - now) / 1000)),
    };
  }

  return {
    allowed: true,
    remainingAttempts: Math.max(0, LOGIN_MAX_ATTEMPTS - maxCount),
    retryAfterSeconds: 0,
  };
}

/**
 * Mereset counter kegagalan login setelah autentikasi berhasil.
 */
export async function resetLoginRateLimit(
  ip: string,
  username: string,
  options?: { executor?: DbExecutor }
): Promise<void> {
  const executor = options?.executor ?? db;
  const keys = buildLoginKeys(ip, username);
  for (const key of keys) {
    await deleteEntry(key, executor);
  }
}

/**
 * Rate limiter ringan berbasis memori untuk melindungi endpoint API mutasi dari spam/burst.
 */
export function checkBurstRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000,
  now = Date.now()
): { allowed: boolean; retryAfterSeconds: number } {
  pruneMemoryStore(now);
  const existing = memoryStore.get(key);

  if (!existing || existing.resetAt <= now) {
    memoryStore.set(key, {
      count: 1,
      resetAt: now + windowMs,
      blockedUntil: 0,
    });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const nextCount = existing.count + 1;
  existing.count = nextCount;

  if (nextCount > limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function formatRetryAfterIndo(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} detik`;
  }
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} menit`;
}
