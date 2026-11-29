"use client";

import { useState } from "react";
import { CheckSquare, Download, FileSpreadsheet, TableProperties } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getCurrentMonthString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export default function AdminExportExcelDialog({
  open,
  onOpenChange,
  blokOptions,
  yearOptions,
  onExportSuccess,
  onExportError,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  blokOptions: string[];
  yearOptions: string[];
  onExportSuccess: (message: string) => void;
  onExportError: (message: string) => void;
}) {
  const currentYear = String(new Date().getFullYear());
  const normalizedYears = yearOptions.includes(currentYear)
    ? yearOptions
    : [currentYear, ...yearOptions].sort((a, b) => b.localeCompare(a));

  const [mode, setMode] = useState<"iuran_matriks" | "transparansi">(
    "iuran_matriks"
  );

  // Filter Pilihan 1 (Matriks Pemasukan Iuran Jan-Des)
  const [matriksTahun, setMatriksTahun] = useState(currentYear);
  const [matriksBlok, setMatriksBlok] = useState("semua");

  // Filter Pilihan 2 (Seluruh Transparansi Pemasukan & Pengeluaran)
  const [periode, setPeriode] = useState<
    "harian" | "bulanan" | "tahunan" | "semua"
  >("bulanan");
  const [tanggalHarian, setTanggalHarian] = useState(getTodayDateString);
  const [bulanBulanan, setBulanBulanan] = useState(getCurrentMonthString);
  const [tahunTahunan, setTahunTahunan] = useState(currentYear);

  const [downloading, setDownloading] = useState(false);
  const [inlineError, setInlineError] = useState("");

  const handleDownload = async (e: React.FormEvent) => {
    e.preventDefault();
    setDownloading(true);
    setInlineError("");

    try {
      const qs = new URLSearchParams({ mode });
      if (mode === "iuran_matriks") {
        qs.set("tahun", matriksTahun);
        if (matriksBlok !== "semua") qs.set("blok", matriksBlok);
      } else {
        qs.set("periode", periode);
        if (periode === "harian") qs.set("tanggal", tanggalHarian);
        if (periode === "bulanan") qs.set("bulan", bulanBulanan);
        if (periode === "tahunan") qs.set("tahun", tahunTahunan);
      }

      const res = await fetch(`/api/admin/export-excel?${qs.toString()}`, {
        method: "GET",
      });

      if (!res.ok) {
        let errorMsg = "Gagal mengekspor file Excel.";
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) errorMsg = errJson.error;
        } catch {
          // Gunakan pesan default
        }
        setInlineError(errorMsg);
        onExportError(errorMsg);
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename =
        match?.[1] ??
        (mode === "iuran_matriks"
          ? `rekap-iuran-warga-${matriksTahun}.xlsx`
          : `laporan-kas-rt05-${periode}.xlsx`);

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);

      onOpenChange(false);
      onExportSuccess(`File Excel "${filename}" berhasil diunduh.`);
    } catch {
      const msg = "Terjadi kesalahan jaringan saat mengunduh file Excel.";
      setInlineError(msg);
      onExportError(msg);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader
          title="Ekspor Laporan Excel (.xlsx)"
          description="Pilih jenis laporan dan rentang periode yang ingin diunduh."
        />

        {inlineError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
            {inlineError}
          </div>
        )}

        <form onSubmit={handleDownload} className="space-y-4">
          {/* 2 Pilihan Mode Ekspor */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setMode("iuran_matriks");
                setInlineError("");
              }}
              className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                mode === "iuran_matriks"
                  ? "bg-sky-50 border-sky-500 ring-1 ring-sky-500"
                  : "bg-white border-slate-200 hover:bg-slate-50"
              }`}
            >
              <div className="flex items-center gap-2 text-sky-700">
                <CheckSquare className="w-4 h-4 shrink-0" />
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  Pilihan 1
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900">
                Pemasukan Iuran Warga
              </p>
              <p className="text-[11px] text-slate-500 leading-snug">
                Tabel checklist centang (✓) per KK dari Januari s.d. Desember.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode("transparansi");
                setInlineError("");
              }}
              className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                mode === "transparansi"
                  ? "bg-sky-50 border-sky-500 ring-1 ring-sky-500"
                  : "bg-white border-slate-200 hover:bg-slate-50"
              }`}
            >
              <div className="flex items-center gap-2 text-sky-700">
                <TableProperties className="w-4 h-4 shrink-0" />
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  Pilihan 2
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900">
                Transparansi Buku Kas
              </p>
              <p className="text-[11px] text-slate-500 leading-snug">
                Seluruh pemasukan & pengeluaran per hari, bulan, atau tahun.
              </p>
            </button>
          </div>

          {/* Filter Dinamis Berdasarkan Mode */}
          {mode === "iuran_matriks" ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-600">
                    Pilih Tahun
                  </label>
                  <Select
                    value={matriksTahun}
                    onChange={(e) => setMatriksTahun(e.target.value)}
                  >
                    {normalizedYears.map((yr) => (
                      <option key={yr} value={yr}>
                        Tahun {yr}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-600">
                    Filter Blok (Opsional)
                  </label>
                  <Select
                    value={matriksBlok}
                    onChange={(e) => setMatriksBlok(e.target.value)}
                  >
                    <option value="semua">Semua Blok</option>
                    {blokOptions.map((blok) => (
                      <option key={blok} value={blok}>
                        {blok}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-2">
                <strong className="text-slate-800 block mb-0.5">
                  Format Kolom Excel:
                </strong>
                No | Nama | Alamat / Blok | Jan | Feb | Mar | … | Des (✓ lunas / - belum)
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-600">
                  Rentang Periode
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
                  {(
                    [
                      { key: "harian", label: "Harian" },
                      { key: "bulanan", label: "Bulanan" },
                      { key: "tahunan", label: "Tahunan" },
                      { key: "semua", label: "Semua" },
                    ] as const
                  ).map((opt) => (
                    <Button
                      key={opt.key}
                      type="button"
                      size="xs"
                      variant={periode === opt.key ? "default" : "ghost"}
                      onClick={() => setPeriode(opt.key)}
                      className="rounded-lg"
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
              </div>

              {periode === "harian" && (
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-600">
                    Pilih Tanggal
                  </label>
                  <Input
                    type="date"
                    value={tanggalHarian}
                    onChange={(e) => setTanggalHarian(e.target.value)}
                    required
                  />
                </div>
              )}

              {periode === "bulanan" && (
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-600">
                    Pilih Bulan & Tahun
                  </label>
                  <Input
                    type="month"
                    value={bulanBulanan}
                    onChange={(e) => setBulanBulanan(e.target.value)}
                    required
                  />
                </div>
              )}

              {periode === "tahunan" && (
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-600">
                    Pilih Tahun
                  </label>
                  <Select
                    value={tahunTahunan}
                    onChange={(e) => setTahunTahunan(e.target.value)}
                  >
                    {normalizedYears.map((yr) => (
                      <option key={yr} value={yr}>
                        Tahun {yr}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-2 space-y-0.5">
                <p>
                  Termasuk <strong>Saldo Awal</strong>, rincian{" "}
                  <strong>Pemasukan & Pengeluaran</strong> (beserta Setoran
                  Wajib Rukem & RW), dan <strong>Saldo Akhir</strong>.
                </p>
                {periode === "tahunan" && (
                  <p className="text-sky-700 font-semibold">
                    + Otomatis menyertakan Sheet ke-2 &quot;Rekap Bulanan&quot;
                    (Jan–Des).
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={downloading}
            >
              Batal
            </Button>
            <Button type="submit" variant="success" disabled={downloading}>
              {downloading ? (
                <>
                  <FileSpreadsheet className="w-4 h-4 animate-pulse" />
                  Menyiapkan Excel...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  Unduh Excel (.xlsx)
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
