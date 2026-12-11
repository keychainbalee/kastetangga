# Dokumentasi Arsitektur & Diagram — PancaGuyub (RT 05 / RW 17)

Dokumentasi teknis ini memetakan seluruh struktur data, interaksi aktor, arsitektur modul, alur bisnis, aktivitas, dan urutan proses pada aplikasi **PancaGuyub — Sistem Transparansi Kas RT 05 / RW 17 Perumahan Permata Nusa Indah**.

Seluruh diagram ditulis menggunakan sintaks **Mermaid** standar sehingga dapat langsung dirender di GitHub, VS Code (Markdown Preview), maupun Mermaid Live Editor.

## Ringkasan Teknologi
- **Framework:** Next.js 16 (App Router, React 19, TypeScript)
- **Database & ORM:** Turso (LibSQL / SQLite) + Drizzle ORM
- **Autentikasi & Keamanan:** Cookie sesi bertanda tangan HMAC-SHA256 (`HttpOnly`), hash kata sandi `scrypt`, DB rate-limiting (`rate_limits`), dan **Cloudflare Turnstile** pada `/login`
- **Visualisasi & Pelaporan:** ECharts (grafik arus kas & proporsi kategori) dan ExcelJS (ekspor `.xlsx` dengan proteksi *formula injection*)

## Daftar Diagram

| No | Dokumen | Jenis Diagram | Cakupan Utama |
| -- | ------- | ------------- | ------------- |
| 1 | [01-erd.md](./01-erd.md) | **Entity Relationship Diagram (ERD)** | 9 tabel Turso/SQLite, PK/FK, unique index, kebijakan cascade, dan relasi logis `auto_key` |
| 2 | [02-usecase.md](./02-usecase.md) | **Use Case Diagram** | Interaksi Warga Publik, Pengguna (`user`), Admin Pengurus (`admin`), Cloudflare Turnstile, & WhatsApp |
| 3 | [03-class.md](./03-class.md) | **Class Diagram** | Entitas domain, layanan inti (`auth`, `password`, `rate-limit`, `iuran`, `kepala-keluarga`, `validators`, `export-excel`) |
| 4 | [04-workflow.md](./04-workflow.md) | **Workflow Diagram** | Siklus iuran warga, potongan otomatis Rukem/RW, setoran wajib fisik & setor lebih awal, serta operasional DB |
| 5 | [05-activity.md](./05-activity.md) | **Activity Diagram** | Swimlane login + Turnstile, pencatatan transaksi iuran multi-bulan, setoran wajib, dan ekspor Excel |
| 6 | [06-sequence.md](./06-sequence.md) | **Sequence Diagram** | Urutan komunikasi request-response pada Login, Transaksi Iuran, Halaman Publik `/kas`, Setoran Wajib, & Ekspor Excel |
