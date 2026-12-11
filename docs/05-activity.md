# 05. Activity Diagram

Diagram aktivitas berikut memecah alur proses utama sistem menggunakan *swimlane* antar aktor dan komponen sistem.

## A. Activity Diagram — Autentikasi Login & Proteksi Keamanan

```mermaid
flowchart TD
    Start(("Mulai")) --> U1

    subgraph Browser["Pengguna / Browser (/login)"]
        U1["Buka halaman /login & muat widget Turnstile"]
        U2["Isi username, kata sandi, & selesaikan verifikasi Turnstile"]
        U3["Kirim POST /api/auth/login beserta cf-turnstile-response"]
        U4["Tampilkan pesan error & reset widget Turnstile di finally"]
        U5["Trigger event pancaguyub-auth-changed & redirect ke /admin"]
    end

    subgraph API["Backend API (/api/auth/login)"]
        B1["Ambil IP klien (getClientIp) & cek blokir IP"]
        B2{"IP sedang diblokir?"}
        B3["Parse JSON body (maks 4 KB)"]
        B4["Verifikasi token ke Cloudflare Turnstile siteverify"]
        B5{"Turnstile valid (success, action=login, hostname)?"}
        B6["Validasi format username & password"]
        B7["Cek rate limit kombinasi IP & username"]
        B8{"Batas 5x gagal tercapai?"}
        B9["Cari user di DB & verifikasi hash scrypt (atau dummy password)"]
        B10{"User ditemukan & password cocok?"}
        B11["Catat kegagalan di rate_limits (lockout 15 menit bila ke-5)"]
        B12["Reset rate_limits, buat token HMAC-SHA256, & set cookie HttpOnly"]
    end

    subgraph External["Cloudflare Turnstile & Turso DB"]
        E1["Validasi token anti-bot (timeout 10 detik)"]
        E2["Baca/tulis tabel users & rate_limits"]
    end

    U1 --> U2 --> U3 --> B1
    B1 --> E2
    E2 --> B2
    B2 -->|"Ya (429)"| U4
    B2 -->|Tidak| B3 --> B4 --> E1 --> B5
    B5 -->|"Tidak (403)"| U4
    B5 -->|Ya| B6 --> B7 --> B8
    B8 -->|"Ya (429)"| U4
    B8 -->|Tidak| B9 --> E2
    B9 --> B10
    B10 -->|"Tidak (401/429)"| B11 --> E2
    B11 --> U4
    B10 -->|"Ya (200)"| B12 --> E2
    B12 --> U5 --> End(("Selesai"))
    U4 --> End
```

## B. Activity Diagram — Pencatatan Transaksi Kas & Iuran Multi-Bulan

```mermaid
flowchart TD
    Start2(("Mulai")) --> AD1

    subgraph AdminUI["Admin Dashboard (/admin)"]
        AD1["Buka modal Tambah Transaksi (atau klik Bayar Cepat di Tab Iuran)"]
        AD2["Isi tanggal, tipe, kategori, uraian, nominal, KK, & bulan iuran"]
        AD3["Kirim POST /api/admin/transaksi"]
        AD4["Tampilkan notifikasi error"]
        AD5["Tampilkan notifikasi sukses & segarkan daftar transaksi/iuran"]
    end

    subgraph TxAPI["API Handler (/api/admin/transaksi)"]
        T1["Jalankan requireAdminApi()"]
        T2{"Sesi admin valid?"}
        T3["ensureAlokasiColumns() & parseJsonObject (maks 16 KB)"]
        T4["validateTransaksiInput() & verifyKepalaKeluargaExists()"]
        T5{"Input & KK valid?"}
        T6{"Ada bulan iuran yang dipilih?"}
        T7["findDuplicatePaidMonths() di pembayaran_iuran"]
        T8{"Ada bulan duplikat?"}
        T9["Ambil tarif aktif via getPengaturanIuran()"]
    end

    subgraph DBEngine["Turso DB Transaction & Cache"]
        D1["INSERT ke transaksi_kas"]
        D2["Pastikan kategori Alokasi Rukem & Alokasi RW ada"]
        D3["INSERT snapshot per bulan ke pembayaran_iuran"]
        D4["syncPotonganIuranBulanan() untuk setiap bulan terdampak"]
        D5["revalidateTag kas-data, revalidatePath /kas & /admin"]
    end

    AD1 --> AD2 --> AD3 --> T1 --> T2
    T2 -->|"Tidak (401/403)"| AD4
    T2 -->|Ya| T3 --> T4 --> T5
    T5 -->|"Tidak (400)"| AD4
    T5 -->|Ya| T6
    T6 -->|Tidak| D1
    T6 -->|Ya| T7 --> T8
    T8 -->|"Ya (409)"| AD4
    T8 -->|Tidak| T9 --> D1
    D1 --> D2 --> D3 --> D4 --> D5
    D1 -. "jika transaksi non-iuran" .-> D5
    D5 --> AD5 --> End2(("Selesai"))
    AD4 --> End2
```

## C. Activity Diagram — Setoran Wajib & Ekspor Laporan Excel

```mermaid
flowchart TD
    Start3(("Mulai")) --> EX0{"Pilih aktivitas Admin"}

    subgraph AdminPanel["Admin Dashboard (/admin)"]
        EX0 -->|"Setoran Wajib"| SW1["Pilih bulan & tujuan (Rukem / RW) di tab Setoran Wajib"]
        SW1 --> SW2["Isi nominal disetor, tanggal setor, penerima, & catatan"]
        SW2 --> SW3["Kirim PUT /api/admin/setoran-wajib"]
        SW4["Perbarui status setoran pada antarmuka"]

        EX0 -->|"Ekspor Excel"| X1["Buka dialog Ekspor Excel & pilih mode laporan"]
        X1 --> X2{"Mode laporan"}
        X2 -->|"Matriks Iuran"| X3["Pilih tahun & filter blok -> GET /api/admin/export-excel?mode=iuran_matriks"]
        X2 -->|"Buku Kas Transparansi"| X4["Pilih periode (harian/bulanan/tahunan/semua) -> GET /api/admin/export-excel?mode=transparansi"]
        X5["Browser mengunduh file .xlsx"]
    end

    subgraph ServerExec["API Server, Turso DB, & ExcelJS"]
        SB1["requireAdminApi() & validateSetoranWajibInput()"]
        SB2["Transaksi DB: upsert setoran_wajib & syncPotonganIuranBulanan()"]
        SB3["revalidateTag kas-data, /kas, & /admin"]

        XB1["requireAdminApi() & validasi parameter query"]
        XB2["Query kepala_keluarga, pembayaran_iuran, & transaksi_kas"]
        XB3["Sanitasi teks anti formula-injection (safeExcelText)"]
        XB4["Bangun workbook ExcelJS (1 sheet atau 2 sheet untuk tahunan)"]
        XB5["Kirim respons binary .xlsx (no-store & nosniff)"]
    end

    SW3 --> SB1 --> SB2 --> SB3 --> SW4 --> End3(("Selesai"))
    X3 --> XB1
    X4 --> XB1
    XB1 --> XB2 --> XB3 --> XB4 --> XB5 --> X5 --> End3
```
