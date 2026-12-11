# 04. Workflow Diagram

Dokumentasi ini menggambarkan alur kerja bisnis dan operasional utama sistem **PancaGuyub — Transparansi Kas RT 05 / RW 17**.

## A. Workflow Siklus Iuran Warga & Transparansi Kas End-to-End

```mermaid
flowchart TD
    W1["Warga membuka halaman /kas"] --> W2["Cek tab Daftar Tunggakan Warga & Tujuan Pembayaran aktif"]
    W2 --> W3["Salin nomor rekening bank / e-wallet dan lakukan transfer"]
    W3 --> W4["Klik Konfirmasi via WhatsApp ke Bendahara RT 05"]
    W4 --> A1["Bendahara memeriksa mutasi & bukti transfer"]
    A1 --> A2["Admin login di /login (Cloudflare Turnstile + sesi HMAC)"]
    A2 --> A3["Buka Dashboard /admin (Tab Iuran Bayar Cepat atau Tab Transaksi)"]
    A3 --> A4["Input transaksi Kas Masuk, pilih KK, & centang bulan iuran"]
    A4 --> S1["API validasi payload, eksistensi KK, & anti duplikasi bulan"]
    S1 --> S2["Transaksi DB: insert transaksi_kas & snapshot pembayaran_iuran (RT/Rukem/RW)"]
    S2 --> S3{"Apakah ada bulan iuran ≤ bulan berjalan?"}
    S3 -->|Ya| S4["Upsert baris Kas Keluar otomatis auto:rukem:YYYY-MM & auto:rw:YYYY-MM"]
    S3 -->|"Tidak / Uang Muka"| S5["Simpan sebagai bayar di muka (belum dipotong sebelum bulan tiba)"]
    S4 --> S6["Revalidate cache tag kas-data, /kas, dan /admin"]
    S5 --> S6
    S6 --> O1["Saldo Kas Aktif, Grafik ECharts, & Daftar Tunggakan /kas otomatis terbarui"]
    S6 --> O2["Admin dapat mengekspor laporan Excel Matriks Iuran & Buku Kas"]
```

## B. Workflow Setoran Wajib Fisik (Rukem & RW) & Rollover Bulan

```mermaid
flowchart TD
    M1["Akumulasi pembayaran_iuran per bulan periode"] --> M2{"Posisi bulan periode vs bulan berjalan"}

    M2 -->|"Bulan berjalan / lampau (ym ≤ currentYm)"| P1["Buku Kas otomatis terpotong sebesar realisasi Rukem & RW"]
    P1 --> P2["Admin membuka tab Setoran Wajib di /admin"]
    P2 --> P3{"Bandingkan realisasi vs nominal_disetor"}
    P3 -->|"Belum ada catatan setor"| ST1["Status: Belum Disetor"]
    P3 -->|"Realisasi melebihi nominal disetor (ada susulan)"| ST2["Status: Ada Susulan"]
    P3 -->|"Realisasi sama dengan nominal disetor"| ST3["Status: Sudah Disetor"]
    P3 -->|"Realisasi kurang dari nominal disetor"| ST4["Status: Lebih Catat"]
    ST1 --> P4["Bendahara serahkan dana fisik lalu simpan PUT /api/admin/setoran-wajib"]
    ST2 --> P4
    ST4 --> P4
    P4 --> P5["Catatan setoran_wajib tersimpan & status diperbarui"]

    M2 -->|"Bulan mendatang / uang muka (ym setelah currentYm)"| F1["Dana masuk ke kas sementara, belum dipotong otomatis"]
    F1 --> F2{"Apakah Bendahara memilih Setor Lebih Awal?"}
    F2 -->|Ya| F3["PUT /api/admin/setoran-wajib -> buat baris auto:tujuan:ym di transaksi_kas"]
    F2 -->|Tidak| F4["Menunggu pergantian bulan (rollover)"]
    F3 --> F5["Saat bulan ym tiba, syncSemuaPotonganIuran memakai autoKey sama (tidak dobel)"]
    F4 --> F5
```

## C. Workflow Operasional Database & Pemeliharaan

```mermaid
flowchart LR
    ENV["Konfigurasi .env / Vercel Env (TURSO, AUTH_SECRET, TURNSTILE)"] --> PUSH["Skema DB: npx drizzle-kit push & ensureAlokasiColumns()"]
    PUSH --> OPS{"Kebutuhan Operasional DB"}
    OPS -->|"Inisialisasi demo awal"| SEED["npm run db:seed / db:seed:reset"]
    OPS -->|"Sinkron password admin dari .env"| SYNC["npm run db:sync-admin"]
    OPS -->|"Kosongkan data demo untuk produksi"| CLR1["npm run db:clear (pertahankan users & master)"]
    OPS -->|"Kosongkan seluruh tabel kecuali users"| CLR2["npm run db:clear:all (hanya users tersisa)"]
    SEED --> TURSO[("Database Turso / LibSQL")]
    SYNC --> TURSO
    CLR1 --> TURSO
    CLR2 --> TURSO
    TURSO --> CACHE["Next.js /kas Cache (revalidate 300s / tag kas-data)"]
    CACHE --> LIVE["Portal Publik & Admin Live di Vercel"]
```
