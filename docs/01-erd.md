# 01. Entity Relationship Diagram (ERD)

Diagram berikut menggambarkan seluruh **9 tabel** pada skema database Drizzle ORM (`src/db/schema.ts`) di Turso/LibSQL beserta kunci utama (`PK`), kunci asing (`FK`), indeks unik (`UK`), dan relasi antar entitas.

```mermaid
erDiagram
    kepala_keluarga {
        integer id PK
        text nama_kepala_keluarga
        text nama_rumah
        text blok
        text mulai_iuran_bulan "Format YYYY-MM, default 2026-09"
        text created_at "ISO-8601 timestamp"
    }

    transaksi_kas {
        integer id PK
        text tanggal "Format YYYY-MM-DD"
        text tipe "Enum: masuk | keluar"
        text kategori "Nama kategori kas"
        text uraian
        integer nominal
        integer kepala_keluarga_id FK "Nullable, ON DELETE SET NULL"
        text auto_key "Nullable, contoh auto:rukem:2026-11"
        text created_at "ISO-8601 timestamp"
    }

    pembayaran_iuran {
        integer id PK
        integer transaksi_id FK "NOT NULL, ON DELETE CASCADE"
        integer kepala_keluarga_id FK "NOT NULL, ON DELETE CASCADE"
        text bulan UK "Unique(kepala_keluarga_id, bulan)"
        integer nominal_rt "Snapshot alokasi RT (default 10000)"
        integer nominal_rukem "Snapshot alokasi Rukem (default 7000)"
        integer nominal_rw "Snapshot alokasi RW (default 3000)"
        text created_at "ISO-8601 timestamp"
    }

    pengaturan_iuran {
        integer id PK "Singleton konfigurasi RT"
        integer nominal_per_bulan "Default 20000"
        integer alokasi_rt "Default 10000"
        integer alokasi_rukem "Default 7000"
        integer alokasi_rw "Default 3000"
        text mulai_periode_bulan "Format YYYY-MM, default 2026-09"
        text wa_nama_penerima "Default Irfan Pambudi"
        text wa_jabatan "Default Bendahara Kas RT 05"
        text wa_nomor "Default 0895-2484-0719"
        text updated_at "ISO-8601 timestamp"
    }

    metode_pembayaran {
        integer id PK
        text jenis "Enum: rekening | ewallet"
        text provider "BCA, BRI, DANA, GoPay, ShopeePay"
        text nomor
        text atas_nama
        integer aktif "1 = tampil di /kas, 0 = nonaktif"
        text created_at "ISO-8601 timestamp"
        text updated_at "ISO-8601 timestamp"
    }

    kategori_kas {
        integer id PK
        text nama UK "Unique(nama, tipe)"
        text tipe UK "Enum: masuk | keluar"
        text created_at "ISO-8601 timestamp"
    }

    setoran_wajib {
        integer id PK
        text bulan UK "Format YYYY-MM, Unique(bulan, tujuan)"
        text tujuan UK "Enum: rukem | rw"
        integer nominal_disetor
        text tanggal_setor "Format YYYY-MM-DD"
        text penerima "Nullable"
        text catatan "Nullable"
        text updated_at "ISO-8601 timestamp"
    }

    users {
        integer id PK
        text nama
        text username UK "Unique lowercase"
        text password_hash "Format scrypt salt:hash"
        text role "Enum: admin | user"
        text created_at "ISO-8601 timestamp"
    }

    rate_limits {
        text key PK "Contoh login:ip:x.x.x.x atau login:user:admin"
        integer count "Jumlah percobaan gagal"
        integer reset_at "Epoch ms akhir window"
        integer blocked_until "Epoch ms akhir blokir"
    }

    kepala_keluarga |o--o{ transaksi_kas : "dicatat pada transaksi kas (SET NULL)"
    kepala_keluarga ||--o{ pembayaran_iuran : "melunasi iuran bulanan (CASCADE)"
    transaksi_kas ||--o{ pembayaran_iuran : "merinci bulan iuran (CASCADE)"
    kategori_kas ||..o{ transaksi_kas : "referensi nama dan tipe kategori (logis)"
    pengaturan_iuran ||..o{ pembayaran_iuran : "sumber snapshot tarif RT/Rukem/RW (logis)"
    setoran_wajib |o..o{ transaksi_kas : "sinkron baris auto:tujuan:bulan (logis)"
    users ||..o{ rate_limits : "dilindungi counter login:user (logis)"
```

## Penjelasan Relasi & Aturan Integritas

1. **Relasi Fisik (Foreign Key):**
   - `transaksi_kas.kepala_keluarga_id -> kepala_keluarga.id` dengan **`ON DELETE SET NULL`**: riwayat mutasi kas tetap terjaga meskipun data kepala keluarga dihapus.
   - `pembayaran_iuran.transaksi_id -> transaksi_kas.id` dengan **`ON DELETE CASCADE`**: jika transaksi iuran dihapus, rincian bulan iuran ikut terhapus dan alokasi otomatis Rukem/RW disinkronkan ulang.
   - `pembayaran_iuran.kepala_keluarga_id -> kepala_keluarga.id` dengan **`ON DELETE CASCADE`**: rincian bulan iuran ikut terhapus bila KK dihapus, lalu alokasi otomatis dihitung ulang.
2. **Indeks Unik (Unique Constraints):**
   - `iuran_kk_bulan_idx` pada `pembayaran_iuran(kepala_keluarga_id, bulan)` mencegah satu KK membayar bulan yang sama dua kali.
   - `kategori_nama_tipe_idx` pada `kategori_kas(nama, tipe)` mencegah duplikasi kategori pada tipe arus kas yang sama.
   - `setoran_wajib_bulan_tujuan_idx` pada `setoran_wajib(bulan, tujuan)` memastikan setiap bulan hanya memiliki maksimal 1 catatan penyetoran untuk `rukem` dan 1 untuk `rw`.
   - `users.username` bersifat unik.
3. **Relasi Logis (Dikelola Aplikasi):**
   - **Snapshot Alokasi:** Saat pembayaran iuran dicatat, nilai `alokasi_rt`, `alokasi_rukem`, dan `alokasi_rw` dari `pengaturan_iuran` disalin ke `pembayaran_iuran` agar perubahan tarif di masa depan tidak merusak catatan historis.
   - **Baris Otomatis (`auto_key`):** Transaksi kas keluar dengan `auto_key` berpola `auto:rukem:YYYY-MM` atau `auto:rw:YYYY-MM` disinkronkan otomatis dari akumulasi `pembayaran_iuran` (untuk bulan berjalan/lampau) atau dari `setoran_wajib` (khusus skenario *Setor Lebih Awal* bulan mendatang) dan dikunci dari edit/hapus manual.
