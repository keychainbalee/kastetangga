"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  HandCoins,
  Pencil,
  RotateCcw,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { Select } from "@/components/ui/select";
import {
  formatBulanLengkap,
  formatBulanSingkat,
  type PengaturanAlokasiIuran,
  type RekapSetoranBulananItem,
  type SetoranPosDetail,
  type SetoranTujuanType,
} from "@/lib/iuran";
import { formatRupiah } from "./types";

const BULAN_OPTIONS_LABEL: Record<string, string> = {
  "01": "Januari",
  "02": "Februari",
  "03": "Maret",
  "04": "April",
  "05": "Mei",
  "06": "Juni",
  "07": "Juli",
  "08": "Agustus",
  "09": "September",
  "10": "Oktober",
  "11": "November",
  "12": "Desember",
};

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function AdminSetoranWajibTab({
  rekapList,
  pengaturanIuran,
  busy,
  onSaveSetoran,
  onCancelSetoran,
}: {
  rekapList: RekapSetoranBulananItem[];
  pengaturanIuran: PengaturanAlokasiIuran;
  busy: boolean;
  onSaveSetoran: (payload: {
    bulan: string;
    tujuan: SetoranTujuanType;
    nominalDisetor: number;
    tanggalSetor: string;
    penerima: string;
    catatan: string;
  }) => Promise<boolean>;
  onCancelSetoran: (bulan: string, tujuan: SetoranTujuanType) => Promise<void>;
}) {
  const [filterTahun, setFilterTahun] = useState("semua");
  const [filterBulan, setFilterBulan] = useState("semua");
  const [filterStatus, setFilterStatus] = useState<
    "semua" | "belum_selesai" | "selesai"
  >("semua");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>(
    {}
  );
  const [confirmCancelKey, setConfirmCancelKey] = useState<string | null>(null);

  // Modal catat / edit setoran
  const [modalTarget, setModalTarget] = useState<{
    bulan: string;
    pos: SetoranPosDetail;
  } | null>(null);
  const [formNominal, setFormNominal] = useState("");
  const [formTanggal, setFormTanggal] = useState(getTodayDateString());
  const [formPenerima, setFormPenerima] = useState("");
  const [formCatatan, setFormCatatan] = useState("");

  const tahunOptions = useMemo(() => {
    const years = new Set<string>();
    for (const item of rekapList) {
      years.add(item.bulan.slice(0, 4));
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [rekapList]);

  const bulanOptions = useMemo(() => {
    const months = new Set<string>();
    for (const item of rekapList) {
      if (filterTahun !== "semua" && !item.bulan.startsWith(`${filterTahun}-`)) {
        continue;
      }
      months.add(item.bulan.slice(5, 7));
    }
    return Array.from(months).sort((a, b) => a.localeCompare(b));
  }, [rekapList, filterTahun]);

  const safeFilterBulan =
    filterBulan === "semua" || bulanOptions.includes(filterBulan)
      ? filterBulan
      : "semua";

  const summary = useMemo(() => {
    let totalMenunggu = 0;
    let jumlahPosMenunggu = 0;
    let totalMendatang = 0;
    let totalSudahDisetor = 0;
    let totalRealisasi = 0;

    for (const item of rekapList) {
      for (const pos of [item.rukem, item.rw]) {
        totalRealisasi += pos.realisasiNominal;
        totalSudahDisetor += pos.nominalDisetor;
        if (pos.sisaBelumDisetor > 0) {
          if (item.isFuture) {
            totalMendatang += pos.sisaBelumDisetor;
          } else {
            totalMenunggu += pos.sisaBelumDisetor;
            jumlahPosMenunggu += 1;
          }
        }
      }
    }

    return {
      totalMenunggu,
      jumlahPosMenunggu,
      totalMendatang,
      totalSudahDisetor,
      totalRealisasi,
    };
  }, [rekapList]);

  const pendingPosInFilteredPeriod = useMemo(() => {
    let count = 0;
    for (const item of rekapList) {
      if (filterTahun !== "semua" && !item.bulan.startsWith(`${filterTahun}-`)) {
        continue;
      }
      if (
        safeFilterBulan !== "semua" &&
        item.bulan.slice(5, 7) !== safeFilterBulan
      ) {
        continue;
      }
      if (!item.isFuture) {
        if (item.rukem.sisaBelumDisetor > 0) count += 1;
        if (item.rw.sisaBelumDisetor > 0) count += 1;
      }
      if (item.rukem.status === "lebih_catat") count += 1;
      if (item.rw.status === "lebih_catat") count += 1;
    }
    return count;
  }, [rekapList, filterTahun, safeFilterBulan]);

  const filteredRekap = useMemo(() => {
    return rekapList.filter((item) => {
      if (filterTahun !== "semua" && !item.bulan.startsWith(`${filterTahun}-`)) {
        return false;
      }
      if (
        safeFilterBulan !== "semua" &&
        item.bulan.slice(5, 7) !== safeFilterBulan
      ) {
        return false;
      }
      const perluSetor =
        (!item.isFuture &&
          (item.rukem.sisaBelumDisetor > 0 || item.rw.sisaBelumDisetor > 0)) ||
        item.rukem.status === "lebih_catat" ||
        item.rw.status === "lebih_catat";
      const sudahSelesai =
        !perluSetor &&
        (!item.isFuture ||
          (item.rukem.sisaBelumDisetor === 0 &&
            item.rw.sisaBelumDisetor === 0));
      if (filterStatus === "belum_selesai" && !perluSetor) return false;
      if (filterStatus === "selesai" && !sudahSelesai) return false;
      return true;
    });
  }, [rekapList, filterTahun, safeFilterBulan, filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredRekap.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRekap = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRekap.slice(start, start + pageSize);
  }, [filteredRekap, safePage, pageSize]);

  const toggleExpand = (bulan: string) => {
    setExpandedMonths((prev) => ({ ...prev, [bulan]: !prev[bulan] }));
  };

  const openSetoranModal = (bulan: string, pos: SetoranPosDetail) => {
    setModalTarget({ bulan, pos });
    setFormNominal(
      String(
        pos.realisasiNominal > 0
          ? pos.realisasiNominal
          : pos.nominalDisetor > 0
            ? pos.nominalDisetor
            : ""
      )
    );
    setFormTanggal(pos.tanggalSetor ?? getTodayDateString());
    setFormPenerima(pos.penerima ?? "");
    setFormCatatan(pos.catatan ?? "");
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTarget) return;
    const ok = await onSaveSetoran({
      bulan: modalTarget.bulan,
      tujuan: modalTarget.pos.tujuan,
      nominalDisetor: Number(formNominal),
      tanggalSetor: formTanggal,
      penerima: formPenerima,
      catatan: formCatatan,
    });
    if (ok) {
      setModalTarget(null);
    }
  };

  const handleConfirmCancel = async (
    bulan: string,
    tujuan: SetoranTujuanType
  ) => {
    await onCancelSetoran(bulan, tujuan);
    setConfirmCancelKey(null);
  };

  const renderPosCard = (
    bulan: string,
    pos: SetoranPosDetail,
    jumlahKkTarget: number,
    isFuture: boolean
  ) => {
    const labelPos = pos.tujuan === "rukem" ? "Alokasi Rukem" : "Alokasi Kas RW";
    const tarifPos =
      pos.tujuan === "rukem"
        ? pengaturanIuran.alokasiRukem
        : pengaturanIuran.alokasiRw;
    const progressPct =
      pos.targetNominal > 0
        ? Math.min(100, Math.round((pos.realisasiNominal / pos.targetNominal) * 100))
        : pos.realisasiNominal > 0
          ? 100
          : 0;
    const cancelKey = `${bulan}:${pos.tujuan}`;

    return (
      <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3 flex flex-col justify-between">
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 block">
                {labelPos}
              </span>
              <span className="text-[11px] text-slate-500">
                Tarif {formatRupiah(tarifPos)}/bln • Target {jumlahKkTarget} KK:{" "}
                <strong>{formatRupiah(pos.targetNominal)}</strong>
              </span>
            </div>

            {pos.status === "sudah_disetor" && (
              <Badge variant="success" className="shrink-0">
                Sudah Disetor
              </Badge>
            )}
            {pos.status === "belum_disetor" &&
              (isFuture ? (
                <Badge variant="sky" className="shrink-0">
                  Periode Mendatang (Bayar di Muka)
                </Badge>
              ) : (
                <Badge
                  variant="destructive"
                  className="shrink-0 inline-flex items-center gap-1"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                  Belum Disetor
                </Badge>
              ))}
            {pos.status === "ada_susulan" && (
              <Badge
                variant="warning"
                className="shrink-0 inline-flex items-center gap-1"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-900 animate-pulse" />
                Susulan +{formatRupiah(pos.sisaBelumDisetor)}
              </Badge>
            )}
            {pos.status === "lebih_catat" && (
              <Badge variant="warning" className="shrink-0">
                Perlu Penyesuaian
              </Badge>
            )}
            {pos.status === "kosong" && (
              <Badge variant="secondary" className="shrink-0">
                Belum Ada Iuran
              </Badge>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-lg font-black text-slate-900">
                {formatRupiah(pos.realisasiNominal)}
              </span>
              <span className="text-[11px] font-semibold text-slate-500">
                {progressPct}% dari target
              </span>
            </div>

            <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  pos.status === "sudah_disetor"
                    ? "bg-emerald-500"
                    : pos.tujuan === "rukem"
                      ? "bg-rose-500"
                      : "bg-amber-500"
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <p className="text-[11px] text-slate-500">
              {pos.selisihTarget > 0 ? (
                <>
                  Belum terkumpul dari target:{" "}
                  <strong className="text-slate-700">
                    {formatRupiah(pos.selisihTarget)}
                  </strong>
                </>
              ) : pos.targetNominal > 0 ? (
                <span className="text-emerald-700 font-medium">
                  Realisasi memenuhi / melebihi target bulanan
                </span>
              ) : (
                "Tidak ada target KK pada bulan ini"
              )}
            </p>

            {isFuture && pos.status === "belum_disetor" && (
              <p className="text-[11px] text-sky-700 font-medium">
                Tanda bayar di muka: baru masuk output Buku Kas saat bulan ini tiba.
              </p>
            )}
            {!isFuture && pos.status === "belum_disetor" && (
              <p className="text-[11px] text-rose-700 font-medium">
                Pengingat: dana sudah dialokasikan di Buku Kas, silakan setor fisik ke pengurus.
              </p>
            )}
            {pos.status === "ada_susulan" && (
              <p className="text-[11px] text-amber-700 font-medium">
                Pengingat: ada tambahan iuran susulan yang perlu diserahkan.
              </p>
            )}
          </div>

          {pos.setoranId !== null && (
            <div className="rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs space-y-0.5">
              <div className="flex items-center justify-between gap-2 text-slate-700">
                <span className="font-semibold">
                  Tercatat disetor: {formatRupiah(pos.nominalDisetor)}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {pos.tanggalSetor}
                </span>
              </div>
              {pos.penerima && (
                <p className="text-[11px] text-slate-600">
                  Penerima: <strong>{pos.penerima}</strong>
                </p>
              )}
              {pos.catatan && (
                <p className="text-[11px] text-slate-500">{pos.catatan}</p>
              )}
            </div>
          )}
        </div>

        {/* Tombol Aksi Penyetoran */}
        <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-slate-200/80">
          {pos.status === "belum_disetor" && (
            <Button
              type="button"
              variant="success"
              size="xs"
              disabled={busy}
              onClick={() => openSetoranModal(bulan, pos)}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Tandai Sudah Disetor
            </Button>
          )}

          {pos.status === "ada_susulan" && (
            <Button
              type="button"
              variant="warning"
              size="xs"
              disabled={busy}
              onClick={() => openSetoranModal(bulan, pos)}
            >
              <AlertCircle className="w-3.5 h-3.5" />
              Perbarui Setoran Susulan
            </Button>
          )}

          {(pos.status === "sudah_disetor" || pos.status === "lebih_catat") && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={busy}
              onClick={() => openSetoranModal(bulan, pos)}
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Setoran
            </Button>
          )}

          {pos.setoranId !== null &&
            (confirmCancelKey === cancelKey ? (
              <div className="inline-flex items-center gap-1">
                <Button
                  type="button"
                  variant="destructive"
                  size="xs"
                  disabled={busy}
                  onClick={() => handleConfirmCancel(bulan, pos.tujuan)}
                >
                  Ya, Batalkan
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setConfirmCancelKey(null)}
                >
                  Tutup
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={busy}
                onClick={() => setConfirmCancelKey(cancelKey)}
                className="text-slate-500 hover:text-red-600"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Batalkan
              </Button>
            ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Banner Pengingat Fungsi Tab Setoran Wajib */}
      <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-950">
        <BellRing className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Pengingat Penyetoran Fisik:</strong> Status di tab ini hanya
          berfungsi sebagai penanda &amp; catatan penyerahan uang ke pengurus
          Rukem/RW dan <strong>tidak mengubah baris maupun saldo Buku Kas</strong>.
          Uang muka bulan mendatang ditandai{" "}
          <strong>Periode Mendatang (Bayar di Muka)</strong> dan otomatis masuk
          output Buku Kas saat bulan tersebut tiba.
        </p>
      </div>

      {/* 1. Ringkasan 3 KPI Setoran Wajib */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <Card className="bg-amber-500 border-amber-500 text-white p-4 sm:p-5 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-amber-50">
            <span className="text-xs font-bold uppercase tracking-wider">
              Menunggu Disetor
            </span>
            <Clock className="w-4 h-4" />
          </div>
          <p className="text-2xl font-black">
            {formatRupiah(summary.totalMenunggu)}
          </p>
          <span className="text-xs text-amber-50 block">
            {summary.jumlahPosMenunggu > 0
              ? `${summary.jumlahPosMenunggu} pos Rukem/RW periode berjalan/lewat`
              : "Semua periode berjalan sudah disetor"}
            {summary.totalMendatang > 0 &&
              ` • +${formatRupiah(summary.totalMendatang)} periode mendatang`}
          </span>
        </Card>

        <Card className="bg-emerald-500 border-emerald-500 text-white p-4 sm:p-5 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-emerald-50">
            <span className="text-xs font-bold uppercase tracking-wider">
              Total Sudah Disetor
            </span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <p className="text-2xl font-black">
            {formatRupiah(summary.totalSudahDisetor)}
          </p>
          <span className="text-xs text-emerald-50 block">
            Akumulasi diserahkan ke Rukem & RW
          </span>
        </Card>

        <Card className="bg-sky-600 border-sky-600 text-white p-4 sm:p-5 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-sky-100">
            <span className="text-xs font-bold uppercase tracking-wider">
              Total Realisasi Potongan
            </span>
            <HandCoins className="w-4 h-4" />
          </div>
          <p className="text-2xl font-black">
            {formatRupiah(summary.totalRealisasi)}
          </p>
          <span className="text-xs text-sky-100 block">
            Tarif aktif: {formatRupiah(pengaturanIuran.alokasiRukem)} Rukem •{" "}
            {formatRupiah(pengaturanIuran.alokasiRw)} RW
          </span>
        </Card>
      </div>

      {/* 2. Filter Bar */}
      <Card className="p-4 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            aria-label="Filter tahun setoran"
            value={filterTahun}
            onChange={(e) => {
              setFilterTahun(e.target.value);
              setFilterBulan("semua");
              setCurrentPage(1);
            }}
            className="w-auto font-semibold text-slate-700 text-xs sm:text-sm"
          >
            <option value="semua">Semua Tahun</option>
            {tahunOptions.map((thn) => (
              <option key={thn} value={thn}>
                Tahun {thn}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter bulan setoran"
            value={safeFilterBulan}
            onChange={(e) => {
              setFilterBulan(e.target.value);
              setCurrentPage(1);
            }}
            className="w-auto font-semibold text-slate-700 text-xs sm:text-sm"
          >
            <option value="semua">Semua Bulan</option>
            {bulanOptions.map((bln) => (
              <option key={bln} value={bln}>
                {BULAN_OPTIONS_LABEL[bln] ?? bln}
              </option>
            ))}
          </Select>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 gap-0.5">
            {(
              [
                { key: "semua", label: "Semua" },
                { key: "belum_selesai", label: "Perlu Disetor" },
                { key: "selesai", label: "Selesai" },
              ] as const
            ).map((opt) => {
              const showPendingIndicator =
                opt.key === "belum_selesai" && pendingPosInFilteredPeriod > 0;
              return (
                <Button
                  key={opt.key}
                  type="button"
                  size="xs"
                  variant={filterStatus === opt.key ? "default" : "ghost"}
                  onClick={() => {
                    setFilterStatus(opt.key);
                    setCurrentPage(1);
                  }}
                  className="rounded-lg gap-1.5"
                >
                  <span>{opt.label}</span>
                  {showPendingIndicator && (
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        filterStatus === opt.key
                          ? "bg-white text-amber-600"
                          : "bg-amber-500 text-white"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                          filterStatus === opt.key ? "bg-amber-500" : "bg-white"
                        }`}
                      />
                      {pendingPosInFilteredPeriod}
                    </span>
                  )}
                </Button>
              );
            })}
          </div>
        </div>

        <span className="text-xs text-slate-500">
          Menampilkan <strong>{filteredRekap.length}</strong> periode bulan
        </span>
      </Card>

      {/* 3. Daftar Kartu Rekap per Bulan */}
      {filteredRekap.length === 0 ? (
        <Card className="p-10 text-center text-sm text-slate-500">
          Tidak ada periode bulan yang cocok dengan filter ini.
        </Card>
      ) : (
        <div className="space-y-4">
          {paginatedRekap.map((item) => {
            const isExpanded = Boolean(expandedMonths[item.bulan]);
            const totalWajibBulan =
              item.rukem.realisasiNominal + item.rw.realisasiNominal;
            const totalSisaBulan =
              item.rukem.sisaBelumDisetor + item.rw.sisaBelumDisetor;

            return (
              <Card key={item.bulan} className="overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-sky-50/40">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-slate-900">
                        {formatBulanLengkap(item.bulan)}
                      </h3>
                      {item.isFuture && (
                        <Badge variant="sky" className="text-[11px]">
                          Periode Mendatang
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      <strong>{item.jumlahBulanIuranMasuk} KK</strong> sudah
                      bayar iuran bulan ini • Target{" "}
                      <strong>{item.jumlahKkTarget} KK</strong> wajib • Total
                      realisasi setoran:{" "}
                      <strong className="text-slate-900">
                        {formatRupiah(totalWajibBulan)}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.isFuture && totalSisaBulan > 0 ? (
                      <Badge variant="sky">
                        Bayar di muka: {formatRupiah(totalSisaBulan)}
                      </Badge>
                    ) : totalSisaBulan > 0 ? (
                      <Badge variant="warning">
                        Belum disetor: {formatRupiah(totalSisaBulan)}
                      </Badge>
                    ) : totalWajibBulan > 0 ? (
                      <Badge variant="success">Semua Pos Sudah Disetor</Badge>
                    ) : (
                      <Badge variant="secondary">Belum Ada Realisasi</Badge>
                    )}
                  </div>
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {renderPosCard(
                      item.bulan,
                      item.rukem,
                      item.jumlahKkTarget,
                      item.isFuture
                    )}
                    {renderPosCard(
                      item.bulan,
                      item.rw,
                      item.jumlahKkTarget,
                      item.isFuture
                    )}
                  </div>

                  {/* Accordion Rincian KK Penyumbang Bulan Ini */}
                  {item.kontribusiList.length > 0 && (
                    <div className="border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => toggleExpand(item.bulan)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:text-sky-900 cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        {isExpanded
                          ? "Sembunyikan Rincian Pembayaran KK"
                          : `Lihat Rincian ${item.kontribusiList.length} Transaksi KK Penyumbang`}
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="mt-3 border border-slate-200 rounded-xl overflow-hidden">
                          <div className="divide-y divide-slate-100 sm:hidden">
                            {item.kontribusiList.map((k) => (
                              <div
                                key={k.transaksiId}
                                className="p-3 bg-white space-y-1 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900">
                                    {k.namaKepalaKeluarga}
                                  </span>
                                  <span className="font-mono text-[11px] text-slate-500">
                                    {k.tanggal}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  {k.blok} • {k.namaRumah} •{" "}
                                  {k.bulanIuran.map(formatBulanSingkat).join(", ")}
                                  {k.sifatBayar === "bayar_di_muka" && (
                                    <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 font-semibold">
                                      Bayar di muka
                                    </span>
                                  )}
                                  {k.sifatBayar === "susulan" && (
                                    <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-semibold">
                                      Susulan
                                    </span>
                                  )}
                                </p>
                                <div className="flex items-center justify-between pt-1 font-semibold">
                                  <span className="text-rose-700">
                                    Rukem: {formatRupiah(k.nominalRukem)}
                                  </span>
                                  <span className="text-amber-700">
                                    RW: {formatRupiah(k.nominalRw)}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="hidden sm:block overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                                  <th className="py-2 px-3 font-bold">Tanggal</th>
                                  <th className="py-2 px-3 font-bold">
                                    Kepala Keluarga
                                  </th>
                                  <th className="py-2 px-3 font-bold">
                                    Bulan Dibayar
                                  </th>
                                  <th className="py-2 px-3 font-bold text-right">
                                    Rukem
                                  </th>
                                  <th className="py-2 px-3 font-bold text-right">
                                    Kas RW
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 bg-white">
                                {item.kontribusiList.map((k) => (
                                  <tr key={k.transaksiId}>
                                    <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                                      {k.tanggal}
                                    </td>
                                    <td className="py-2 px-3">
                                      <span className="font-semibold text-slate-900">
                                        {k.namaKepalaKeluarga}
                                      </span>{" "}
                                      <span className="text-slate-500">
                                        ({k.blok} • {k.namaRumah})
                                      </span>
                                    </td>
                                    <td className="py-2 px-3 text-slate-600">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span>
                                          {k.bulanIuran
                                            .map(formatBulanSingkat)
                                            .join(", ")}
                                        </span>
                                        {k.sifatBayar === "bayar_di_muka" && (
                                          <Badge
                                            variant="sky"
                                            className="text-[10px] py-0"
                                          >
                                            Bayar di muka
                                          </Badge>
                                        )}
                                        {k.sifatBayar === "susulan" && (
                                          <Badge
                                            variant="warning"
                                            className="text-[10px] py-0"
                                          >
                                            Susulan
                                          </Badge>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-2 px-3 text-right font-bold text-rose-700 whitespace-nowrap">
                                      {formatRupiah(k.nominalRukem)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-bold text-amber-700 whitespace-nowrap">
                                      {formatRupiah(k.nominalRw)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}

          <Card className="overflow-hidden">
            <PaginationControls
              totalItems={filteredRekap.length}
              currentPage={safePage}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              itemLabel="periode bulan"
              pageSizeOptions={[6, 12, 24]}
              className="border-t-0"
            />
          </Card>
        </div>
      )}

      {/* Modal Catat / Perbarui Penyetoran */}
      <Dialog
        open={modalTarget !== null}
        onOpenChange={(open) => {
          if (!open) setModalTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          {modalTarget && (
            <>
              <DialogHeader
                title={
                  modalTarget.pos.status === "ada_susulan"
                    ? `Perbarui Setoran ${modalTarget.pos.tujuan === "rukem" ? "Rukem" : "Kas RW"}`
                    : `Catat Penyetoran ${modalTarget.pos.tujuan === "rukem" ? "Rukem" : "Kas RW"}`
                }
                description={`Periode ${formatBulanLengkap(modalTarget.bulan)} • Realisasi terkumpul: ${formatRupiah(modalTarget.pos.realisasiNominal)}`}
              />

              {modalTarget.pos.status === "ada_susulan" && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs text-amber-900 space-y-0.5">
                  <p className="font-bold">
                    Ada tambahan susulan sebesar{" "}
                    {formatRupiah(modalTarget.pos.sisaBelumDisetor)}
                  </p>
                  <p>
                    Sebelumnya tercatat disetor{" "}
                    <strong>
                      {formatRupiah(modalTarget.pos.nominalDisetor)}
                    </strong>
                    . Simpan dengan total terbaru{" "}
                    <strong>
                      {formatRupiah(modalTarget.pos.realisasiNominal)}
                    </strong>{" "}
                    setelah susulan diserahkan.
                  </p>
                </div>
              )}

              <form onSubmit={handleSubmitModal} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-600">
                      Tanggal Penyetoran
                    </label>
                    <Input
                      type="date"
                      value={formTanggal}
                      onChange={(e) => setFormTanggal(e.target.value)}
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-600">
                      Total Nominal Disetor (Rp)
                    </label>
                    <Input
                      type="number"
                      min={1}
                      step={1}
                      value={formNominal}
                      onChange={(e) => setFormNominal(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-600">
                    Nama Penerima / Pengurus (Opsional)
                  </label>
                  <Input
                    type="text"
                    value={formPenerima}
                    onChange={(e) => setFormPenerima(e.target.value)}
                    placeholder={
                      modalTarget.pos.tujuan === "rukem"
                        ? "Contoh: Bpk. H. Sulaiman (Pengurus Rukem)"
                        : "Contoh: Ibu Rina (Bendahara RW)"
                    }
                    maxLength={100}
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-600">
                    Catatan / Metode Penyerahan (Opsional)
                  </label>
                  <Input
                    type="text"
                    value={formCatatan}
                    onChange={(e) => setFormCatatan(e.target.value)}
                    placeholder="Contoh: Diserahkan tunai / transfer bank"
                    maxLength={200}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setModalTarget(null)}
                  >
                    Batal
                  </Button>
                  <Button type="submit" variant="success" disabled={busy}>
                    {busy ? "Menyimpan..." : "Simpan Status Setoran"}
                  </Button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
