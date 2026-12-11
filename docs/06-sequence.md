# 06. Sequence Diagram

Diagram urutan berikut menggambarkan alur komunikasi pesan secara kronologis antar komponen frontend, backend Next.js, layanan eksternal, cache, dan database Turso pada skenario-skenario inti **PancaGuyub**.

## A. Sequence Diagram — Login dengan Cloudflare Turnstile & Rate Limiting

```mermaid
sequenceDiagram
    actor User as Pengurus / Warga
    participant UI as Browser LoginClient
    participant CF as Cloudflare Turnstile
    participant API as API Auth Login
    participant DB as Turso DB

    User->>UI: Buka halaman /login
    UI->>CF: Muat api.js dengan render explicit dan action login
    CF-->>UI: Render widget dan kembalikan token cf-turnstile-response

    User->>UI: Masukkan username dan password lalu klik Masuk
    UI->>API: POST /api/auth/login dengan username, password, dan token

    API->>DB: checkLoginRateLimit untuk IP klien
    DB-->>API: Status blokir IP

    alt IP sedang diblokir
        API-->>UI: 429 Too Many Requests dan header Retry-After
        UI->>CF: turnstile.reset(widgetId)
        UI-->>User: Tampilkan pesan tunggu blokir
    else IP diizinkan
        API->>CF: POST /turnstile/v0/siteverify dengan secret, token, dan remoteip
        CF-->>API: Hasil success, action, dan hostname

        alt Turnstile gagal atau hostname tidak diizinkan
            API-->>UI: 403 Forbidden verifikasi keamanan gagal
            UI->>CF: turnstile.reset(widgetId)
            UI-->>User: Minta ulangi verifikasi keamanan
        else Turnstile valid
            API->>DB: checkLoginRateLimit untuk IP dan username
            API->>DB: SELECT user dari tabel users berdasarkan username
            DB-->>API: Data user atau kosong
            API->>API: verifyPassword scrypt atau verifyDummyPassword

            alt Kredensial salah
                API->>DB: recordFailedLoginAttempt untuk IP dan username
                DB-->>API: Sisa percobaan atau status lockout 15 menit
                API-->>UI: 401 Unauthorized atau 429 Locked
                UI->>CF: turnstile.reset(widgetId)
                UI-->>User: Tampilkan pesan error dan sisa percobaan
            else Kredensial valid
                API->>DB: resetLoginRateLimit untuk IP dan username
                API->>API: createSessionToken HMAC-SHA256 berlaku 24 jam
                API-->>UI: 200 OK data user dan cookie pancaguyub_session HttpOnly
                UI->>CF: turnstile.reset(widgetId)
                UI->>UI: Dispatch event pancaguyub-auth-changed dan arahkan ke /admin
                UI-->>User: Masuk ke Dashboard Admin
            end
        end
    end
```

## B. Sequence Diagram — Pencatatan Transaksi Iuran & Sinkronisasi Potongan Otomatis

```mermaid
sequenceDiagram
    actor Admin as Admin Pengurus RT
    participant UI as AdminDashboardClient
    participant API as API Admin Transaksi
    participant Auth as AuthService
    participant DB as Turso DB Transaction
    participant Cache as Next.js Cache

    Admin->>UI: Isi form transaksi iuran KK dan bulan lalu klik Simpan
    UI->>API: POST /api/admin/transaksi dengan cookie sesi dan JSON

    API->>Auth: requireAdminApi()
    Auth->>DB: Validasi cookie HMAC dan cek role terbaru di tabel users
    DB-->>Auth: SessionUser role admin
    Auth-->>API: Terotorisasi

    API->>DB: ensureAlokasiColumns() dan verifyKepalaKeluargaExists(kkId)
    API->>DB: findDuplicatePaidMonths(kkId, bulanIuran)

    alt Ada bulan yang sudah lunas
        DB-->>API: Daftar bulan duplikat
        API-->>UI: 409 Conflict bulan sudah tercatat lunas
        UI-->>Admin: Tampilkan notifikasi konflik
    else Tidak ada duplikasi
        API->>DB: getPengaturanIuran() tarif RT, Rukem, RW aktif
        DB-->>API: PengaturanAlokasiIuran

        API->>DB: BEGIN TRANSACTION
        API->>DB: INSERT INTO transaksi_kas RETURNING transaksi baru
        API->>DB: INSERT OR IGNORE kategori Alokasi Rukem dan Alokasi RW
        API->>DB: INSERT INTO pembayaran_iuran snapshot nominal RT, Rukem, RW
        API->>DB: syncPotonganIuranBulanan(tx, bulanIuran)
        Note over DB: Untuk bulan ≤ currentYm, upsert baris keluar auto rukem dan auto rw
        API->>DB: COMMIT TRANSACTION
        DB-->>API: Transaksi berhasil disimpan

        API->>Cache: revalidateTag kas-data, revalidatePath /kas dan /admin
        API-->>UI: 201 Created data transaksi baru
        UI-->>Admin: Tampilkan notifikasi sukses dan muat ulang tabel
    end
```

## C. Sequence Diagram — Akses Halaman Publik `/kas` & Konfirmasi WhatsApp

```mermaid
sequenceDiagram
    actor Warga as Warga / Pengunjung
    participant UI as Browser Halaman Kas
    participant Page as Next.js Server KasPage
    participant Cache as Cache kas-public-data
    participant DB as Turso DB
    participant WA as WhatsApp

    Warga->>UI: Buka halaman /kas
    UI->>Page: GET /kas
    Page->>Cache: getCachedKasPageData() revalidate 300 detik

    alt Cache HIT
        Cache-->>Page: Data ter-cache transaksi, keluarga, pembayaran, pengaturan, metode
    else Cache MISS atau setelah revalidasi admin
        Cache->>DB: ensureAlokasiColumns()
        Cache->>DB: db.batch query 5 tabel publik secara paralel
        DB-->>Cache: Hasil batch query
        Cache-->>Page: Simpan ke cache dan kembalikan data
    end

    Page->>Page: Hitung runningSaldo, dataBulanan, dataProporsi, dan daftar tunggakan KK
    Page-->>UI: Render KasTransparansiClient dengan 2 tab utama

    Warga->>UI: Buka tab Daftar Tunggakan Warga dan salin nomor rekening atau e-wallet
    Warga->>UI: Klik tombol Konfirmasi via WhatsApp
    UI->>WA: Buka tautan wa.me dengan template pesan konfirmasi
    WA-->>Warga: Pesan konfirmasi pra-isi siap dikirim ke Bendahara
```

## D. Sequence Diagram — Pencatatan Setoran Wajib & Setor Lebih Awal

```mermaid
sequenceDiagram
    actor Admin as Admin Pengurus RT
    participant UI as AdminSetoranWajibTab
    participant API as API Setoran Wajib
    participant DB as Turso DB Transaction
    participant Cache as Next.js Cache

    Admin->>UI: Pilih bulan dan pos Rukem atau RW, isi nominal dan tanggal setor
    UI->>API: PUT /api/admin/setoran-wajib payload setoran

    API->>API: requireAdminApi() dan validateSetoranWajibInput()
    API->>DB: BEGIN TRANSACTION
    API->>DB: UPSERT setoran_wajib berdasarkan bulan dan tujuan
    API->>DB: syncPotonganIuranBulanan(tx, bulan)

    alt Bulan lebih besar dari bulan berjalan - Setor Lebih Awal
        Note over DB: Upsert baris Kas Keluar auto sebesar nominalDisetor pada tanggalSetor
    else Bulan berjalan atau lampau
        Note over DB: Sinkron tanggal dan realisasi potongan otomatis dari pembayaran_iuran
    end

    API->>DB: COMMIT TRANSACTION
    API->>Cache: revalidateTag kas-data, revalidatePath /kas dan /admin
    API-->>UI: 200 OK data setoran tersimpan
    UI-->>Admin: Perbarui badge status Sudah Disetor, Ada Susulan, atau Lebih Catat

    opt Pembatalan catatan setoran
        Admin->>UI: Klik Batalkan Setoran
        UI->>API: DELETE /api/admin/setoran-wajib dengan query bulan dan tujuan
        API->>DB: DELETE setoran_wajib dan syncPotonganIuranBulanan(tx, bulan)
        API->>Cache: revalidateTag kas-data, revalidatePath /kas dan /admin
        API-->>UI: 200 OK pembatalan berhasil
    end
```

## E. Sequence Diagram — Ekspor Laporan Excel (`.xlsx`)

```mermaid
sequenceDiagram
    actor Admin as Admin Pengurus RT
    participant UI as AdminExportExcelDialog
    participant API as API Export Excel
    participant Auth as AuthService
    participant DB as Turso DB
    participant Excel as ExcelJS Engine

    Admin->>UI: Pilih mode iuran_matriks atau transparansi dan filter periode atau blok
    UI->>API: GET /api/admin/export-excel dengan query parameter

    API->>Auth: requireAdminApi()
    Auth-->>API: Sesi admin valid

    API->>API: Validasi query parameter mode, tahun, bulan, tanggal, dan blok
    API->>DB: ensureAlokasiColumns() dan query kepala_keluarga, pembayaran_iuran, transaksi_kas
    DB-->>API: Dataset laporan

    API->>Excel: Sanitasi teks via safeExcelText() dan bangun workbook xlsx
    Note over Excel: Mode transparansi tahunan menghasilkan 2 sheet Buku Kas dan Rekap Bulanan
    Excel-->>API: Binary Buffer xlsx

    API-->>UI: 200 OK attachment xlsx dengan header no-store dan nosniff
    UI-->>Admin: Browser mengunduh file laporan Excel
```
