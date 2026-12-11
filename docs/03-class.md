# 03. Class Diagram

Dokumentasi ini dibagi menjadi dua diagram agar mudah dibaca:
1. **Model Domain & Entitas Database** (`src/db/schema.ts`, `src/lib/iuran.ts`, `src/lib/auth.ts`, `src/lib/pembayaran-config.ts`)
2. **Arsitektur Layanan, Keamanan, & Pelaporan** (`src/lib/*` dan route handler utama)

## A. Class Diagram — Model Domain & Entitas

```mermaid
classDiagram
    class User {
        +number id
        +string nama
        +string username
        +string passwordHash
        +UserRole role
        +string createdAt
    }

    class SessionUser {
        +number userId
        +string username
        +string nama
        +UserRole role
    }

    class KepalaKeluarga {
        +number id
        +string namaKepalaKeluarga
        +string namaRumah
        +string blok
        +string mulaiIuranBulan
        +string createdAt
    }

    class TransaksiKas {
        +number id
        +string tanggal
        +TransaksiTipe tipe
        +string kategori
        +string uraian
        +number nominal
        +number kepalaKeluargaId
        +string autoKey
        +string createdAt
    }

    class PembayaranIuran {
        +number id
        +number transaksiId
        +number kepalaKeluargaId
        +string bulan
        +number nominalRt
        +number nominalRukem
        +number nominalRw
        +string createdAt
    }

    class PengaturanIuran {
        +number id
        +number nominalPerBulan
        +number alokasiRt
        +number alokasiRukem
        +number alokasiRw
        +string mulaiPeriodeBulan
        +string waNamaPenerima
        +string waJabatan
        +string waNomor
        +string updatedAt
    }

    class MetodePembayaran {
        +number id
        +MetodePembayaranJenis jenis
        +string provider
        +string nomor
        +string atasNama
        +boolean aktif
        +string createdAt
        +string updatedAt
    }

    class KategoriKas {
        +number id
        +string nama
        +TransaksiTipe tipe
        +string createdAt
    }

    class SetoranWajib {
        +number id
        +string bulan
        +SetoranTujuan tujuan
        +number nominalDisetor
        +string tanggalSetor
        +string penerima
        +string catatan
        +string updatedAt
    }

    class RateLimit {
        +string key
        +number count
        +number resetAt
        +number blockedUntil
    }

    class StatusIuranKeluarga {
        +string[] tunggakanBulan
        +string[] bulanDiMuka
        +string[] bulanLunasTotal
        +number totalNominalTunggakan
        +string status
    }

    class RekapSetoranBulananItem {
        +string bulan
        +boolean isFuture
        +number jumlahKkTarget
        +number jumlahBulanIuranMasuk
        +SetoranPosDetail rukem
        +SetoranPosDetail rw
        +KontribusiKkBulanan[] kontribusiList
    }

    User "1" --> "0..*" SessionUser : menghasilkan sesi
    User "1" ..> "0..1" RateLimit : dilindungi rate limit login
    KepalaKeluarga "1" --> "0..*" TransaksiKas : terhubung opsional
    KepalaKeluarga "1" *-- "0..*" PembayaranIuran : melunasi iuran
    TransaksiKas "1" *-- "0..*" PembayaranIuran : merinci bulan
    KategoriKas "1" ..> "0..*" TransaksiKas : mengklasifikasi
    PengaturanIuran "1" ..> "0..*" PembayaranIuran : snapshot tarif alokasi
    SetoranWajib "0..1" ..> "0..1" TransaksiKas : sinkron autoKey
    KepalaKeluarga "1" ..> "1" StatusIuranKeluarga : dihitung menjadi
    SetoranWajib "0..*" ..> "1" RekapSetoranBulananItem : direkap dalam
```

## B. Class Diagram — Modul Layanan, Keamanan, & Utilitas

```mermaid
classDiagram
    class AuthService {
        +string SESSION_COOKIE_NAME
        +createSessionToken(user SessionUser) string
        +verifySessionToken(token string) SessionTokenPayload
        +getSession() Promise~SessionUser~
        +getSessionFromCookieOnly() Promise~SessionUser~
        +attachSessionCookie(res NextResponse, token string) void
        +clearSessionCookie(res NextResponse) void
        +requireAdminApi() Promise~AuthGuardResult~
    }

    class PasswordService {
        +hashPassword(plain string) string
        +verifyPassword(plain string, storedHash string) boolean
        +verifyDummyPassword(plain string) void
    }

    class RateLimitService {
        +number LOGIN_MAX_ATTEMPTS
        +number LOGIN_WINDOW_MS
        +number LOGIN_LOCKOUT_MS
        +getClientIp(req Request) string
        +checkLoginRateLimit(ip string, username string) Promise~LoginRateLimitStatus~
        +recordFailedLoginAttempt(ip string, username string) Promise~LoginRateLimitStatus~
        +resetLoginRateLimit(ip string, username string) Promise~void~
        +checkBurstRateLimit(key string, limit number, windowMs number) BurstLimitResult
    }

    class TurnstileVerifier {
        -string TURNSTILE_VERIFY_URL
        -string EXPECTED_TURNSTILE_ACTION
        +getExpectedTurnstileHostnames() Set~string~
        +verifyTurnstileToken(token unknown, clientIp string) Promise~boolean~
    }

    class ValidatorService {
        +parseJsonObject(req Request, maxBytes number) Promise~ParseResult~
        +parsePositiveIntId(rawId string) number
        +validatePasswordStrength(password unknown) ValidationResult
        +validateLoginInput(body Record) ValidationResult
        +validateCreateUserInput(body Record) ValidationResult
        +validateTransaksiInput(body Record) ValidationResult
        +validateKepalaKeluargaInput(body Record) ValidationResult
        +validateKategoriInput(body Record) ValidationResult
        +validatePengaturanIuranInput(body Record) ValidationResult
        +validateSetoranWajibInput(body Record) ValidationResult
        +validateCreateMetodePembayaranBatchInput(body Record) ValidationResult
        +validateKonfirmasiWaInput(body Record) ValidationResult
    }

    class IuranCalculator {
        +getCurrentYearMonth(now Date) string
        +generateMonthRange(startYm string, endYm string) string[]
        +hitungStatusIuranKeluarga(mulai string, paid string[], currentYm string, tarif number) StatusIuranKeluarga
        +buildSetoranAutoKey(tujuan SetoranTujuan, bulan string) string
        +resolveTanggalAutoBulan(ym string, txDates string[], earlyDate string) string
        +hitungRekapSetoranWajibBulanan(params RekapParams) RekapSetoranBulananItem[]
    }

    class AlokasiSyncService {
        +ensureAlokasiColumns() Promise~void~
        +verifyKepalaKeluargaExists(kkId number) Promise~boolean~
        +findDuplicatePaidMonths(kkId number, bulan string[], excludeTxId number) Promise~string[]~
        +getPengaturanIuran() Promise~PengaturanAlokasiIuran~
        +syncPotonganIuranBulanan(executor DbExecutor, ymList string[], currentYm string) Promise~void~
        +syncSemuaPotonganIuran(executor DbExecutor, currentYm string) Promise~void~
    }

    class PembayaranConfigService {
        +normalizeCopyNumber(nomor string) string
        +normalizeWaNumber(raw string) string
        +buildKonfirmasiWaConfig(raw PengaturanRow) KonfirmasiWaConfig
        +getProviderBadgeStyle(jenis MetodePembayaranJenis, provider string) string
        +buildKonfirmasiWaUrl(wa KonfirmasiWaConfig, list MetodePembayaran[], selected MetodePembayaran) string
    }

    class ExcelExportService {
        +safeExcelText(val string) string
        +generateIuranMatriksWorkbook(tahun number, blok string) Promise~Buffer~
        +generateTransparansiWorkbook(periode string, filter FilterParams) Promise~Buffer~
    }

    class LoginRouteHandler {
        +POST(request Request) Promise~NextResponse~
    }

    class AdminApiHandlers {
        +handleTransaksiCrud() Promise~NextResponse~
        +handleKeluargaCrud() Promise~NextResponse~
        +handleSetoranWajib() Promise~NextResponse~
        +handlePengaturanIuran() Promise~NextResponse~
        +handleMetodePembayaran() Promise~NextResponse~
        +handleUsersCrud() Promise~NextResponse~
        +handleExportExcel() Promise~NextResponse~
    }

    LoginRouteHandler --> TurnstileVerifier : verifikasi bot
    LoginRouteHandler --> RateLimitService : cek & catat percobaan
    LoginRouteHandler --> ValidatorService : validasi payload
    LoginRouteHandler --> PasswordService : verifikasi scrypt
    LoginRouteHandler --> AuthService : buat cookie sesi

    AdminApiHandlers --> AuthService : requireAdminApi()
    AdminApiHandlers --> ValidatorService : validasi input
    AdminApiHandlers --> AlokasiSyncService : sinkron potongan otomatis
    AdminApiHandlers --> RateLimitService : burst limit users
    AdminApiHandlers --> ExcelExportService : bangun file xlsx
    AlokasiSyncService --> IuranCalculator : kalkulasi kunci & tanggal
    AlokasiSyncService --> PembayaranConfigService : default rekening
```
