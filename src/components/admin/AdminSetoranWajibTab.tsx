"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  HandCoins,
  Pencil,
  RotateCcw,
  Users,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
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
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  formatBulanLengkap,
  formatBulanSingkat,
  type PengaturanAlokasiIuran,
  type RekapSetoranBulananItem,
  type SetoranPosDetail,
  type SetoranTujuanType,
} from "@/lib/iuran";
import { cn } from "@/lib/utils";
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

type SetoranFilterTab = "berjalan" | "belum_selesai" | "selesai" | "uang_muka";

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
  const [filterStatus, setFilterStatus] =
    useState<SetoranFilterTab>("berjalan");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  const [expandedTxMonths, setExpandedTxMonths] = useState<
    Record<string, boolean>
  >({});
  const [confirmCancelKey, setConfirmCancelKey] = useState<string | null>(null);

  // Modal catat / edit setoran
  const [modalTarget, setModalTarget] = useState<{
    bulan: string;
    pos: SetoranPosDetail;
    isFuture: boolean;
  } | null>(null);
  const [formNominal, setFormNominal] = useState("");
  const [formTanggal, setFormTanggal] = useState(getTodayDateString());
  const [formPenerima, setFormPenerima] = useState("");
  const [formCatatan, setFormCatatan] = useState("");

  // Pisahkan daftar berdasarkan scope tab (berjalan/lampau vs uang muka)
  const scopedBaseList = useMemo(() => {
    if (filterStatus === "uang_muka") {
      return rekapList
        .filter((item) => item.isFuture)
        .sort((a, b) => a.bulan.localeCompare(b.bulan));
    }
    return rekapList.filter((item) => !item.isFuture);
  }, [rekapList, filterStatus]);

  const tahunOptions = useMemo(() => {
    const years = new Set<string>();
    for (const item of scopedBaseList) {
      years.add(item.bulan.slice(0, 4));
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [scopedBaseList]);

  const safeFilterTahun =
    filterTahun === "semua" || tahunOptions.includes(filterTahun)
      ? filterTahun
      : "semua";

  const bulanOptions = useMemo(() => {
    const months = new Set<string>();
    for (const item of scopedBaseList) {
      if (
        safeFilterTahun !== "semua" &&
        !item.bulan.startsWith(`${safeFilterTahun}-`)
      ) {
        continue;
      }
      months.add(item.bulan.slice(5, 7));
    }
    return Array.from(months).sort((a, b) => a.localeCompare(b));
  }, [scopedBaseList, safeFilterTahun]);

  const safeFilterBulan =
    filterBulan === "semua" || bulanOptions.includes(filterBulan)
      ? filterBulan
      : "semua";

  const summary = useMemo(() => {
    let totalMenunggu = 0;
    let jumlahPosMenunggu = 0;
    let totalMendatang = 0;
    let jumlahBulanMendatang = 0;
    let totalSudahDisetor = 0;
    let totalRealisasi = 0;

    for (const item of rekapList) {
      if (item.isFuture) {
        jumlahBulanMendatang += 1;
      }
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
      jumlahBulanMendatang,
      totalSudahDisetor,
      totalRealisasi,
    };
  }, [rekapList]);

  const pendingPosCount = useMemo(() => {
    let count = 0;
    for (const item of rekapList) {
      if (item.isFuture) continue;
      if (item.rukem.sisaBelumDisetor > 0) count += 1;
      if (item.rw.sisaBelumDisetor > 0) count += 1;
      if (item.rukem.status === "lebih_catat") count += 1;
      if (item.rw.status === "lebih_catat") count += 1;
    }
    return count;
  }, [rekapList]);

  const filteredRekap = useMemo(() => {
    return scopedBaseList.filter((item) => {
      if (
        safeFilterTahun !== "semua" &&
        !item.bulan.startsWith(`${safeFilterTahun}-`)
      ) {
        return false;
      }
      if (
        safeFilterBulan !== "semua" &&
        item.bulan.slice(5, 7) !== safeFilterBulan
      ) {
        return false;
      }

      if (filterStatus === "uang_muka" || filterStatus === "berjalan") {
        return true;
      }

      const perluSetor =
        item.rukem.sisaBelumDisetor > 0 ||
        item.rw.sisaBelumDisetor > 0 ||
        item.rukem.status === "lebih_catat" ||
        item.rw.status === "lebih_catat";

      if (filterStatus === "belum_selesai") return perluSetor;
      if (filterStatus === "selesai") return !perluSetor;
      return true;
    });
  }, [scopedBaseList, safeFilterTahun, safeFilterBulan, filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredRekap.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRekap = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRekap.slice(start, start + pageSize);
  }, [filteredRekap, safePage, pageSize]);

  const toggleTxDetail = (bulan: string) => {
    setExpandedTxMonths((prev) => ({ ...prev, [bulan]: !prev[bulan] }));
  };

  const openSetoranModal = (
    bulan: string,
    pos: SetoranPosDetail,
    isFuture: boolean
  ) => {
    setModalTarget({ bulan, pos, isFuture });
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
    item: RekapSetoranBulananItem,
    pos: SetoranPosDetail
  ) => {
    const labelPos = pos.tujuan === "rukem" ? "Alokasi Rukem" : "Alokasi Kas RW";
    const cancelKey = `${item.bulan}:${pos.tujuan}`;

    return (
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              {labelPos}
            </span>

            {pos.status === "sudah_disetor" && (
              <Badge variant="success" className="shrink-0">
                Sudah Disetor
              </Badge>
            )}
            {pos.status === "belum_disetor" &&
              (item.isFuture ? (
                <Badge variant="sky" className="shrink-0">
                  Belum Jatuh Tempo
                </Badge>
              ) : (
                <Badge variant="destructive" className="shrink-0 gap-1">
                  <span className="size-1.5 rounded-full bg-white animate-pulse" />
                  Belum Disetor
                </Badge>
              ))}
            {pos.status === "ada_susulan" && (
              <Badge variant="warning" className="shrink-0 gap-1">
                <span className="size-1.5 rounded-full bg-amber-900 animate-pulse" />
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
                Kosong
              </Badge>
            )}
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xl font-black text-slate-900">
              {formatRupiah(pos.realisasiNominal)}
            </span>
            <span className="text-xs font-medium text-muted-foreground">
              {item.jumlahBulanIuranMasuk}/{item.jumlahKkTarget} KK
              {item.isFuture && ` • Aktif 1 ${formatBulanSingkat(item.bulan)}`}
            </span>
          </div>

          {pos.setoranId !== null && (
            <div className="flex flex-col gap-0.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
              <div className="flex items-center justify-between gap-2 text-slate-700">
                <span className="font-semibold">
                  Disetor: {formatRupiah(pos.nominalDisetor)}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {pos.tanggalSetor}
                </span>
              </div>
              {pos.penerima && (
                <span className="text-[11px] text-slate-600">
                  Penerima: <strong>{pos.penerima}</strong>
                </span>
              )}
              {pos.catatan && (
                <span className="text-[11px] text-muted-foreground">
                  {pos.catatan}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-200/70 pt-2.5">
          {pos.status === "belum_disetor" && item.isFuture && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={busy}
              onClick={() => openSetoranModal(item.bulan, pos, true)}
            >
              <CalendarClock data-icon="inline-start" className="size-3.5" />
              Setor Lebih Awal
            </Button>
          )}

          {pos.status === "belum_disetor" && !item.isFuture && (
            <Button
              type="button"
              variant="success"
              size="xs"
              disabled={busy}
              onClick={() => openSetoranModal(item.bulan, pos, false)}
            >
              <CheckCircle2 data-icon="inline-start" className="size-3.5" />
              Tandai Sudah Disetor
            </Button>
          )}

          {pos.status === "ada_susulan" && (
            <Button
              type="button"
              variant="warning"
              size="xs"
              disabled={busy}
              onClick={() => openSetoranModal(item.bulan, pos, item.isFuture)}
            >
              <AlertCircle data-icon="inline-start" className="size-3.5" />
              Perbarui Susulan
            </Button>
          )}

          {(pos.status === "sudah_disetor" || pos.status === "lebih_catat") && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={busy}
              onClick={() => openSetoranModal(item.bulan, pos, item.isFuture)}
            >
              <Pencil data-icon="inline-start" className="size-3.5" />
              Edit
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
                  onClick={() => handleConfirmCancel(item.bulan, pos.tujuan)}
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
                className="text-muted-foreground hover:text-destructive"
              >
                <RotateCcw data-icon="inline-start" className="size-3.5" />
                Batalkan
              </Button>
            ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Ringkasan 3 KPI Setoran Wajib */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Card className="flex flex-col gap-1 border-amber-500 bg-amber-500 p-4 text-white shadow-sm sm:p-5">
          <div className="flex items-center justify-between text-amber-50">
            <span className="text-xs font-bold uppercase tracking-wider">
              Menunggu Disetor
            </span>
            <Clock className="size-4" />
          </div>
          <p className="text-2xl font-black">
            {formatRupiah(summary.totalMenunggu)}
          </p>
          <span className="text-xs text-amber-50">
            {summary.jumlahPosMenunggu > 0
              ? `${summary.jumlahPosMenunggu} pos bulan berjalan/lewat`
              : "Semua bulan berjalan sudah disetor"}
          </span>
        </Card>

        <Card className="flex flex-col gap-1 border-emerald-500 bg-emerald-500 p-4 text-white shadow-sm sm:p-5">
          <div className="flex items-center justify-between text-emerald-50">
            <span className="text-xs font-bold uppercase tracking-wider">
              Total Sudah Disetor
            </span>
            <CheckCircle2 className="size-4" />
          </div>
          <p className="text-2xl font-black">
            {formatRupiah(summary.totalSudahDisetor)}
          </p>
          <span className="text-xs text-emerald-50">
            Diserahkan ke Rukem &amp; RW
          </span>
        </Card>

        <Card className="flex flex-col gap-1 border-sky-600 bg-sky-600 p-4 text-white shadow-sm sm:p-5">
          <div className="flex items-center justify-between text-sky-100">
            <span className="text-xs font-bold uppercase tracking-wider">
              Total Realisasi
            </span>
            <HandCoins className="size-4" />
          </div>
          <p className="text-2xl font-black">
            {formatRupiah(summary.totalRealisasi)}
          </p>
          <span className="text-xs text-sky-100">
            {summary.totalMendatang > 0
              ? `Termasuk ${formatRupiah(summary.totalMendatang)} uang muka`
              : `Rukem ${formatRupiah(pengaturanIuran.alokasiRukem)} • RW ${formatRupiah(pengaturanIuran.alokasiRw)}`}
          </span>
        </Card>
      </div>

      {/* 2. Filter Bar dengan Pemisahan Jelas Tab Uang Muka */}
      <Card className="flex flex-col items-stretch justify-between gap-3 p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          <Tabs
            value={filterStatus}
            onValueChange={(nextValue) => {
              if (
                nextValue === "berjalan" ||
                nextValue === "belum_selesai" ||
                nextValue === "selesai" ||
                nextValue === "uang_muka"
              ) {
                setFilterStatus(nextValue);
                setFilterTahun("semua");
                setFilterBulan("semua");
                setCurrentPage(1);
              }
            }}
          >
            <TabsList className="flex-wrap border border-slate-200 bg-slate-50">
              <TabsTrigger
                value="berjalan"
                className="px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Berjalan
              </TabsTrigger>
              <TabsTrigger
                value="belum_selesai"
                className="px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <span>Perlu Disetor</span>
                {pendingPosCount > 0 && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold",
                      filterStatus === "belum_selesai"
                        ? "bg-white text-amber-600"
                        : "bg-amber-500 text-white"
                    )}
                  >
                    <span
                      className={cn(
                        "size-1.5 rounded-full animate-pulse",
                        filterStatus === "belum_selesai"
                          ? "bg-amber-500"
                          : "bg-white"
                      )}
                    />
                    {pendingPosCount}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="selesai"
                className="px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Selesai
              </TabsTrigger>
              <TabsTrigger
                value="uang_muka"
                className="px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <span>Uang Muka</span>
                {summary.jumlahBulanMendatang > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-extrabold",
                      filterStatus === "uang_muka"
                        ? "bg-white text-sky-700"
                        : "bg-sky-100 text-sky-800"
                    )}
                  >
                    {summary.jumlahBulanMendatang}
                  </span>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex items-center gap-2">
            <Select
              aria-label="Filter tahun setoran"
              value={safeFilterTahun}
              onChange={(e) => {
                setFilterTahun(e.target.value);
                setFilterBulan("semua");
                setCurrentPage(1);
              }}
              className="w-auto text-xs font-semibold text-slate-700"
            >
              <option value="semua">Semua Tahun</option>
              {tahunOptions.map((thn) => (
                <option key={thn} value={thn}>
                  {thn}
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
              className="w-auto text-xs font-semibold text-slate-700"
            >
              <option value="semua">Semua Bulan</option>
              {bulanOptions.map((bln) => (
                <option key={bln} value={bln}>
                  {BULAN_OPTIONS_LABEL[bln] ?? bln}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <span className="text-xs text-muted-foreground">
          <strong>{filteredRekap.length}</strong> periode
        </span>
      </Card>

      {/* Info singkat khusus saat membuka tab Uang Muka */}
      {filterStatus === "uang_muka" && (
        <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs text-sky-900">
          <CalendarClock className="size-4 shrink-0 text-sky-600" />
          <span>
            Titipan iuran bulan mendatang — otomatis masuk Buku Kas tgl 1 bulan
            terkait, atau langsung tercatat keluar jika klik{" "}
            <strong>Setor Lebih Awal</strong> (tidak dobel saat bulannya tiba).
          </span>
        </div>
      )}

      {/* 3. Daftar Dropdown (Accordion) per Bulan */}
      {filteredRekap.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          {filterStatus === "uang_muka"
            ? "Belum ada pembayaran uang muka untuk bulan mendatang."
            : "Tidak ada periode bulan yang cocok dengan filter ini."}
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          <Accordion
            multiple
            defaultValue={[]}
            className="flex flex-col gap-3"
          >
            {paginatedRekap.map((item) => {
              const isTxExpanded = Boolean(expandedTxMonths[item.bulan]);
              const totalWajibBulan =
                item.rukem.realisasiNominal + item.rw.realisasiNominal;
              const totalSisaBulan =
                item.rukem.sisaBelumDisetor + item.rw.sisaBelumDisetor;

              return (
                <AccordionItem
                  key={item.bulan}
                  value={item.bulan}
                  className="overflow-hidden rounded-2xl border border-sky-200/80 bg-card shadow-xs not-last:border-b"
                >
                  <AccordionTrigger
                    iconPosition="left"
                    className="px-4 py-3.5 hover:bg-sky-50/40 hover:no-underline sm:px-5 sm:py-4 cursor-pointer"
                  >
                    <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-slate-900 sm:text-base">
                        {formatBulanLengkap(item.bulan)}
                      </span>

                      <div className="flex items-center gap-2">
                        {item.isFuture && totalSisaBulan > 0 ? (
                          <Badge variant="sky">
                            Uang Muka: {formatRupiah(totalSisaBulan)}
                          </Badge>
                        ) : totalSisaBulan > 0 ? (
                          <Badge variant="warning">
                            Belum Disetor: {formatRupiah(totalSisaBulan)}
                          </Badge>
                        ) : totalWajibBulan > 0 ? (
                          <Badge variant="success">Sudah Disetor</Badge>
                        ) : (
                          <Badge variant="secondary">Belum Ada Iuran</Badge>
                        )}
                      </div>
                    </div>
                  </AccordionTrigger>

                  <AccordionContent className="px-4 pb-4 sm:px-5 sm:pb-5">
                    <div className="flex flex-col gap-4">
                      <Separator />

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {renderPosCard(item, item.rukem)}
                        {renderPosCard(item, item.rw)}
                      </div>

                      {item.kontribusiList.length > 0 && (
                        <div className="flex flex-col gap-3">
                          <button
                            type="button"
                            onClick={() => toggleTxDetail(item.bulan)}
                            className="inline-flex w-fit items-center gap-1.5 text-xs font-bold text-sky-700 hover:text-sky-900 cursor-pointer"
                          >
                            <Users className="size-3.5" />
                            <span>
                              {isTxExpanded
                                ? "Sembunyikan rincian transaksi"
                                : `Lihat rincian transaksi (${item.kontribusiList.length})`}
                            </span>
                            {isTxExpanded ? (
                              <ChevronUp className="size-3.5" />
                            ) : (
                              <ChevronDown className="size-3.5" />
                            )}
                          </button>

                          {isTxExpanded && (
                            <div className="overflow-hidden rounded-xl border border-slate-200">
                              <div className="divide-y divide-slate-100 sm:hidden">
                                {item.kontribusiList.map((k) => (
                                  <div
                                    key={k.transaksiId}
                                    className="flex flex-col gap-1 bg-white p-3 text-xs"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-slate-900">
                                        {k.namaKepalaKeluarga}
                                      </span>
                                      <span className="font-mono text-[11px] text-muted-foreground">
                                        {k.tanggal}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                                      <span>
                                        {k.blok} • {k.namaRumah}
                                      </span>
                                      {k.sifatBayar === "bayar_di_muka" && (
                                        <Badge
                                          variant="sky"
                                          className="py-0 text-[10px]"
                                        >
                                          Bayar di muka
                                        </Badge>
                                      )}
                                      {k.sifatBayar === "susulan" && (
                                        <Badge
                                          variant="warning"
                                          className="py-0 text-[10px]"
                                        >
                                          Susulan
                                        </Badge>
                                      )}
                                    </div>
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

                              <div className="hidden overflow-x-auto sm:block">
                                <table className="w-full border-collapse text-left text-xs">
                                  <thead>
                                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                      <th className="px-3 py-2 font-bold">
                                        Tanggal Bayar
                                      </th>
                                      <th className="px-3 py-2 font-bold">
                                        Kepala Keluarga
                                      </th>
                                      <th className="px-3 py-2 font-bold">
                                        Keterangan
                                      </th>
                                      <th className="px-3 py-2 text-right font-bold">
                                        Rukem
                                      </th>
                                      <th className="px-3 py-2 text-right font-bold">
                                        Kas RW
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 bg-white">
                                    {item.kontribusiList.map((k) => (
                                      <tr key={k.transaksiId}>
                                        <td className="whitespace-nowrap px-3 py-2 font-mono text-muted-foreground">
                                          {k.tanggal}
                                        </td>
                                        <td className="px-3 py-2">
                                          <span className="font-semibold text-slate-900">
                                            {k.namaKepalaKeluarga}
                                          </span>{" "}
                                          <span className="text-muted-foreground">
                                            ({k.blok} • {k.namaRumah})
                                          </span>
                                        </td>
                                        <td className="px-3 py-2">
                                          {k.sifatBayar === "bayar_di_muka" ? (
                                            <Badge
                                              variant="sky"
                                              className="py-0 text-[10px]"
                                            >
                                              Bayar di muka
                                            </Badge>
                                          ) : k.sifatBayar === "susulan" ? (
                                            <Badge
                                              variant="warning"
                                              className="py-0 text-[10px]"
                                            >
                                              Susulan
                                            </Badge>
                                          ) : (
                                            <span className="text-muted-foreground">
                                              Bulan berjalan
                                            </span>
                                          )}
                                        </td>
                                        <td className="whitespace-nowrap px-3 py-2 text-right font-bold text-rose-700">
                                          {formatRupiah(k.nominalRukem)}
                                        </td>
                                        <td className="whitespace-nowrap px-3 py-2 text-right font-bold text-amber-700">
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
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>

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
                    : modalTarget.isFuture
                      ? `Setor Lebih Awal ${modalTarget.pos.tujuan === "rukem" ? "Rukem" : "Kas RW"}`
                      : `Catat Penyetoran ${modalTarget.pos.tujuan === "rukem" ? "Rukem" : "Kas RW"}`
                }
                description={`${formatBulanLengkap(modalTarget.bulan)} • Realisasi: ${formatRupiah(modalTarget.pos.realisasiNominal)}`}
              />

              {modalTarget.isFuture && modalTarget.pos.status !== "ada_susulan" && (
                <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                  Setor lebih awal langsung mencatat pengeluaran di Buku Kas
                  sesuai tanggal setor dan tidak akan terhitung ganda saat
                  bulan {formatBulanLengkap(modalTarget.bulan)} tiba.
                </div>
              )}

              {modalTarget.pos.status === "ada_susulan" && (
                <div className="flex flex-col gap-0.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                  <span className="font-bold">
                    Tambahan susulan: {formatRupiah(modalTarget.pos.sisaBelumDisetor)}
                  </span>
                  <span>
                    Sebelumnya disetor{" "}
                    <strong>{formatRupiah(modalTarget.pos.nominalDisetor)}</strong>,
                    total terbaru{" "}
                    <strong>{formatRupiah(modalTarget.pos.realisasiNominal)}</strong>.
                  </span>
                </div>
              )}

              <form onSubmit={handleSubmitModal} className="flex flex-col gap-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-bold text-slate-600">
                      Tanggal Penyetoran
                    </label>
                    <Input
                      type="date"
                      value={formTanggal}
                      onChange={(e) => setFormTanggal(e.target.value)}
                      required
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-bold text-slate-600">
                      Nominal Disetor (Rp)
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

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-bold text-slate-600">
                    Nama Penerima (Opsional)
                  </label>
                  <Input
                    type="text"
                    value={formPenerima}
                    onChange={(e) => setFormPenerima(e.target.value)}
                    placeholder={
                      modalTarget.pos.tujuan === "rukem"
                        ? "Contoh: Bpk. H. Sulaiman"
                        : "Contoh: Ibu Rina (Bendahara RW)"
                    }
                    maxLength={100}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-bold text-slate-600">
                    Catatan (Opsional)
                  </label>
                  <Input
                    type="text"
                    value={formCatatan}
                    onChange={(e) => setFormCatatan(e.target.value)}
                    placeholder="Contoh: Tunai / transfer bank"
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
                    {busy ? "Menyimpan..." : "Simpan Setoran"}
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
