import * as dotenv from "dotenv";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { kepalaKeluarga } from "./schema";

dotenv.config();

const STANDAR_GANG = new Set(
  Array.from({ length: 9 }, (_, idx) => `Ciliwung ${idx + 1}`)
);

async function main() {
  const dbUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (!dbUrl) {
    throw new Error(
      "Variabel lingkungan TURSO_DATABASE_URL belum diatur di file .env"
    );
  }

  const client = createClient({
    url: dbUrl,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });

  const db = drizzle(client);

  try {
    const rows = await db
      .select({
        id: kepalaKeluarga.id,
        namaKepalaKeluarga: kepalaKeluarga.namaKepalaKeluarga,
        namaRumah: kepalaKeluarga.namaRumah,
        blok: kepalaKeluarga.blok,
      })
      .from(kepalaKeluarga);

    const groups = new Map<
      string,
      { count: number; samples: string[] }
    >();

    for (const row of rows) {
      const key = row.blok;
      const existing = groups.get(key) ?? { count: 0, samples: [] };
      existing.count += 1;
      if (existing.samples.length < 3) {
        existing.samples.push(`${row.namaKepalaKeluarga} (${row.namaRumah})`);
      }
      groups.set(key, existing);
    }

    const sortedEntries = Array.from(groups.entries()).sort(([a], [b]) =>
      a.localeCompare(b, "id", { numeric: true })
    );

    console.log(
      `[READ-ONLY] Total data kepala_keluarga di database: ${rows.length} KK`
    );
    console.log(
      `Jumlah variasi nilai kolom blok/gang saat ini: ${sortedEntries.length}\n`
    );

    let sudahStandar = 0;
    let perluDiperbarui = 0;

    for (const [nilai, info] of sortedEntries) {
      const isStandard = STANDAR_GANG.has(nilai);
      if (isStandard) sudahStandar += info.count;
      else perluDiperbarui += info.count;

      const badge = isStandard ? "[SUDAH CILIWUNG]" : "[FORMAT LAMA]";
      console.log(
        `- "${nilai}" -> ${info.count} KK ${badge} | Contoh: ${info.samples.join(", ")}`
      );
    }

    console.log(
      `\nRingkasan: ${sudahStandar} KK sudah format Ciliwung 1-9, ${perluDiperbarui} KK masih format lama.`
    );
    console.log(
      "Catatan: Script ini hanya membaca data (tidak mengubah isi database)."
    );
  } finally {
    client.close();
  }
}

main().catch((err) => {
  console.error("Gagal memeriksa daftar gang kepala keluarga:", err);
  process.exitCode = 1;
});
