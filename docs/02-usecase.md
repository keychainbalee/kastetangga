# 02. Use Case Diagram

Diagram berikut memetakan seluruh aktor (manusia maupun sistem eksternal) beserta fitur yang dapat diakses pada **PancaGuyub — Sistem Transparansi Kas RT 05 / RW 17**.

```mermaid
flowchart LR
    %% Aktor
    Warga["Warga / Pengunjung (Publik)"]
    AkunWarga["Pengguna Login (Role: user)"]
    Admin["Pengurus RT (Role: admin)"]
    Turnstile["Sistem Eksternal: Cloudflare Turnstile"]
    WhatsApp["Sistem Eksternal: WhatsApp"]

    %% Pewarisan Aktor
    AkunWarga -->|mewarisi akses| Warga
    Admin -->|mewarisi akses| Warga

    subgraph Sistem["Sistem PancaGuyub (Next.js App Router)"]
        subgraph Publik["Portal Publik & Transparansi"]
            UC1(["Melihat Beranda, Galeri, Kegiatan, & Tata Tertib"])
            UC2(["Melihat Profil & Struktur Pengurus RT"])
            UC3(["Melihat Saldo, Grafik Arus Kas, & Mutasi Kas"])
            UC4(["Melihat & Mencari Daftar Tunggakan KK"])
            UC5(["Melihat Tujuan Pembayaran & Salin Rekening/E-Wallet"])
            UC6(["Konfirmasi Pembayaran via WhatsApp"])
        end

        subgraph Auth["Autentikasi & Sesi"]
            UC7(["Login ke Sistem"])
            UC8(["Verifikasi Anti-Bot Turnstile & Rate Limit"])
            UC9(["Logout / Keluar Akun"])
            UC10(["Melihat Notice Akses Terbatas Non-Admin"])
        end

        subgraph AdminPanel["Dashboard Admin Pengurus"]
            UC11(["Kelola Transaksi Kas Masuk & Keluar"])
            UC12(["Catat Pembayaran Iuran Multi-Bulan / Bayar Cepat"])
            UC13(["Sinkronisasi Potongan Otomatis Rukem & RW"])
            UC14(["Pantau Status Iuran per KK"])
            UC15(["Kelola Setoran Wajib Fisik Rukem & RW"])
            UC16(["Catat Setor Lebih Awal Bulan Mendatang"])
            UC17(["Kelola Data Kepala Keluarga"])
            UC18(["Atur Tarif, Alokasi RT/Rukem/RW, & Periode Mulai"])
            UC19(["Kelola Metode Pembayaran & Kontak WA Bendahara"])
            UC20(["Kelola Kategori Kas Masuk & Keluar"])
            UC21(["Kelola Akun Pengguna & Role"])
            UC22(["Ekspor Laporan Excel Iuran & Buku Kas"])
            UC23(["Revalidasi Cache Halaman Publik /kas"])
        end
    end

    %% Relasi Aktor -> Use Case
    Warga --> UC1
    Warga --> UC2
    Warga --> UC3
    Warga --> UC4
    Warga --> UC5
    Warga --> UC6
    Warga --> UC7

    AkunWarga --> UC9
    AkunWarga --> UC10

    Admin --> UC9
    Admin --> UC11
    Admin --> UC12
    Admin --> UC14
    Admin --> UC15
    Admin --> UC17
    Admin --> UC18
    Admin --> UC19
    Admin --> UC20
    Admin --> UC21
    Admin --> UC22

    %% Relasi include & extend
    UC7 -. "«include»" .-> UC8
    UC12 -. "«extend»" .-> UC11
    UC12 -. "«include»" .-> UC13
    UC11 -. "«include»" .-> UC23
    UC15 -. "«include»" .-> UC13
    UC15 -. "«include»" .-> UC23
    UC16 -. "«extend»" .-> UC15
    UC18 -. "«include»" .-> UC13
    UC18 -. "«include»" .-> UC23
    UC17 -. "«include»" .-> UC23
    UC19 -. "«include»" .-> UC23

    %% Sistem Eksternal
    UC8 --> Turnstile
    UC6 --> WhatsApp
```

## Ringkasan Aktor & Hak Akses

| Aktor | Halaman / Endpoint yang Dapat Diakses | Keterangan |
| ----- | ------------------------------------- | ---------- |
| **Warga / Pengunjung (Publik)** | `/`, `/tentang`, `/kas`, `/login`, `POST /api/auth/login`, `GET /api/auth/me` | Akses baca penuh transparansi kas, daftar tunggakan (tanpa nomor rumah/blok demi privasi), tujuan bayar aktif, serta tautan konfirmasi WhatsApp. |
| **Pengguna Login (`role: user`)** | Seluruh akses publik + `POST /api/auth/logout` | Jika membuka `/admin`, ditampilkan komponen `AdminAccessDenied` (403 UI) dan pada `/login` diarahkan opsi keluar untuk berpindah ke akun admin. |
| **Pengurus RT (`role: admin`)** | `/admin` (8 tab manajemen) + seluruh `/api/admin/*` | Memiliki hak penuh CRUD transaksi kas, iuran KK, setoran wajib Rukem/RW, data KK, pengaturan tarif, metode pembayaran, kategori kas, akun pengguna (dengan proteksi *anti self-demotion* & *anti self-delete*), serta ekspor `.xlsx`. |
| **Cloudflare Turnstile** | `POST challenges.cloudflare.com/turnstile/v0/siteverify` | Memvalidasi token anti-bot (`action: "login"` + whitelist `TURNSTILE_HOSTNAMES`) pada setiap upaya login. |
| **WhatsApp** | `https://wa.me/{nomorWa}?text=...` | Menerima pesan konfirmasi pembayaran pra-isi dari warga ke Bendahara Kas RT 05. |
