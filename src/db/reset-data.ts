import * as dotenv from "dotenv";
import { createClient } from "@libsql/client";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import {
  kategoriKas,
  kepalaKeluarga,
  metodePembayaran,
  pembayaranIuran,
  pengaturanIuran,
  rateLimits,
  setoranWajib,
  transaksiKas,
  users,
} from "./schema";

dotenv.config();

type ClearableTable =
  | typeof pembayaranIuran
  | typeof transaksiKas
  | typeof setoranWajib
  | typeof kepalaKeluarga
  | typeof rateLimits
  | typeof metodePembayaran
  | typeof kategoriKas
  | typeof pengaturanIuran;

interface TableTarget {
  name: string;
  table: ClearableTable;
}

async function clearTable(
  db: ReturnType<typeof drizzle>,
  target: TableTarget
): Promise<number> {
  try {
    const res = await db.delete(target.table);
    try {
      await db.run(sql`DELETE FROM sqlite_sequence WHERE name = ${target.name}`);
    } catch {
      // Abaikan bila tabel sqlite_sequence belum tersedia
    }
    return res.rowsAffected ?? 0;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.toLowerCase().includes("no such table")) {
      return 0;
    }
    throw err;
  }
}

async function main() {
  const dbUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (!dbUrl) {
    throw new Error(
      "Variabel lingkungan TURSO_DATABASE_URL belum diatur di file .env"
    );
  }

  const clearAllExceptUsers = process.argv.includes("--all");

  const client = createClient({
    url: dbUrl,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });

  const db = drizzle(client);

  // Urutan hapus mengikuti relasi foreign key (child -> parent)
  const operationalTargets: TableTarget[] = [
    { name: "pembayaran_iuran", table: pembayaranIuran },
    { name: "transaksi_kas", table: transaksiKas },
    { name: "setoran_wajib", table: setoranWajib },
    { name: "kepala_keluarga", table: kepalaKeluarga },
    { name: "rate_limits", table: rateLimits },
  ];

  const configTargets: TableTarget[] = [
    { name: "metode_pembayaran", table: metodePembayaran },
    { name: "kategori_kas", table: kategoriKas },
    { name: "pengaturan_iuran", table: pengaturanIuran },
  ];

  const targets = clearAllExceptUsers
    ? [...operationalTargets, ...configTargets]
    : operationalTargets;

  try {
    console.log(
      clearAllExceptUsers
        ? "Mode: --all (mengosongkan seluruh tabel KECUALI users)..."
        : "Mode: default (mengosongkan data operasional/demo; mempertahankan users & pengaturan/master)..."
    );

    for (const target of targets) {
      const deletedCount = await clearTable(db, target);
      console.log(`- ${target.name}: ${deletedCount} baris dihapus (ID direset)`);
    }

    const preservedUsers = await db
      .select({
        id: users.id,
        username: users.username,
        role: users.role,
      })
      .from(users);

    console.log(
      `\nSelesai! Tabel users tetap aman (${preservedUsers.length} pengguna tersimpan: ${
        preservedUsers.map((u) => `${u.username} [${u.role}]`).join(", ") || "-"
      }).`
    );

    if (!clearAllExceptUsers) {
      console.log(
        "Tabel master dipertahankan: kategori_kas, pengaturan_iuran, metode_pembayaran."
      );
      console.log(
        'Gunakan "npm run db:clear:all" jika ingin mengosongkan tabel master tersebut juga.'
      );
    }
  } finally {
    client.close();
  }
}

main().catch((err) => {
  console.error("Gagal mereset data database:", err);
  process.exitCode = 1;
});
