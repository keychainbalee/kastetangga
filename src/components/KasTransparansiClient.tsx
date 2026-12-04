"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CalendarClock,
  Wallet,
} from "lucide-react";
import KasCharts, {
  type DataBulananItem,
  type DataProporsiItem,
} from "@/components/KasCharts";
import KasTableDetail, { type TransaksiItem } from "@/components/KasTableDetail";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  formatRupiah,
  type KasIuranSkemaInfo,
  type KasTunggakanKkItem,
} from "@/components/kas/types";
import type {
  KonfirmasiWaConfig,
  MetodePembayaranItem,
} from "@/lib/pembayaran-config";

const KasTunggakanTab = dynamic(
  () => import("@/components/KasTunggakanTab"),
  {
    loading: () => (
      <Card className="flex flex-col gap-3 p-5 animate-pulse">
        <div className="h-10 w-full rounded-xl bg-muted" />
        <div className="h-14 w-full rounded-xl bg-background" />
        <div className="h-14 w-full rounded-xl bg-background" />
      </Card>
    ),
  }
);

const KasPembayaranTab = dynamic(
  () => import("@/components/KasPembayaranTab"),
  {
    loading: () => (
      <Card className="flex flex-col gap-3 p-5 animate-pulse">
        <div className="h-12 w-full rounded-xl bg-muted" />
        <div className="h-28 w-full rounded-xl bg-background" />
      </Card>
    ),
  }
);

type KasTabKey = "arus_kas" | "tunggakan";

interface KasTransparansiClientProps {
  runningSaldo: number;
  totalMasuk: number;
  totalKeluar: number;
  dataBulanan: DataBulananItem[];
  dataProporsi: DataProporsiItem[];
  tahunAktif: number;
  transaksiTerbaru: TransaksiItem[];
  tunggakanList: KasTunggakanKkItem[];
  iuranSkema: KasIuranSkemaInfo;
  currentYm: string;
  metodePembayaranList: MetodePembayaranItem[];
  konfirmasiWa: KonfirmasiWaConfig;
}

export default function KasTransparansiClient({
  runningSaldo,
  totalMasuk,
  totalKeluar,
  dataBulanan,
  dataProporsi,
  tahunAktif,
  transaksiTerbaru,
  tunggakanList,
  iuranSkema,
  currentYm,
  metodePembayaranList,
  konfirmasiWa,
}: KasTransparansiClientProps) {
  const [activeTab, setActiveTab] = useState<KasTabKey>("arus_kas");

  return (
    <Tabs
      value={activeTab}
      onValueChange={(nextValue) => {
        if (nextValue === "arus_kas" || nextValue === "tunggakan") {
          setActiveTab(nextValue);
        }
      }}
      className="flex flex-col gap-6"
    >
      {/* Navigasi 2 Tab Utama */}
      <TabsList
        aria-label="Tab transparansi kas RT"
        className="w-full flex-wrap gap-1 border border-sky-200/80 bg-card shadow-xs sm:w-fit"
      >
        <TabsTrigger
          value="arus_kas"
          className="flex-1 text-xs font-semibold sm:flex-initial sm:text-sm cursor-pointer"
        >
          <Wallet />
          Arus Kas &amp; Grafik
        </TabsTrigger>

        <TabsTrigger
          value="tunggakan"
          className="flex-1 text-xs font-semibold sm:flex-initial sm:text-sm cursor-pointer"
        >
          <CalendarClock />
          Daftar Tunggakan Warga
          <Badge
            variant={
              activeTab === "tunggakan"
                ? "secondary"
                : tunggakanList.length > 0
                  ? "destructive"
                  : "success"
            }
            className="ml-0.5 text-[11px]"
          >
            {tunggakanList.length > 0
              ? `${tunggakanList.length} Menunggak`
              : "Lunas"}
          </Badge>
        </TabsTrigger>
      </TabsList>

      <TabsContent value="arus_kas" className="flex flex-col gap-6">
        {/* 1. Banner Saldo Kas Aktif + Ringkasan Masuk & Keluar */}
        <Card className="flex flex-col gap-4 border-sky-200 bg-sky-50 p-5 sm:p-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-bold tracking-wider text-sky-800 uppercase">
                Saldo Kas Aktif
              </span>
              <p className="text-2xl font-black text-sky-700 sm:text-4xl">
                {formatRupiah(runningSaldo)}
              </p>
            </div>
            <Badge
              variant={runningSaldo >= 0 ? "sky" : "destructive"}
              className="rounded-xl border border-sky-200 bg-white px-3.5 py-1.5 text-xs font-semibold shadow-xs"
            >
              {runningSaldo >= 0
                ? "Kondisi Kas: Sehat"
                : "Kondisi Kas: Defisit"}
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-sky-200/80 pt-3 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-sky-100 bg-white px-4 py-3">
              <div className="flex items-center gap-2.5">
                <ArrowUpCircle className="size-5 shrink-0 text-emerald-600" />
                <div className="flex flex-col">
                  <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                    Total Kas Masuk
                  </span>
                  <span className="text-sm font-extrabold text-emerald-700 sm:text-base">
                    {formatRupiah(totalMasuk)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-sky-100 bg-white px-4 py-3">
              <div className="flex items-center gap-2.5">
                <ArrowDownCircle className="size-5 shrink-0 text-rose-600" />
                <div className="flex flex-col">
                  <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                    Total Kas Keluar
                  </span>
                  <span className="text-sm font-extrabold text-rose-600 sm:text-base">
                    {formatRupiah(totalKeluar)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-1.5 rounded-xl border border-sky-100 bg-white/90 px-4 py-2.5 text-xs text-slate-600 sm:flex-row sm:items-center">
            <span>
              Skema Iuran Bulanan{" "}
              <strong className="text-slate-900">
                {formatRupiah(iuranSkema.nominalPerBulan)}/KK
              </strong>
              :
            </span>
            <span className="font-semibold text-slate-800">
              {formatRupiah(iuranSkema.alokasiRt)} Kas RT •{" "}
              {formatRupiah(iuranSkema.alokasiRukem)} Rukem •{" "}
              {formatRupiah(iuranSkema.alokasiRw)} RW
            </span>
          </div>
        </Card>

        {/* 2. Visualisasi Grafik */}
        <KasCharts
          dataBulanan={dataBulanan}
          dataProporsi={dataProporsi}
          tahunAktif={tahunAktif}
        />

        {/* 3. Tabel Detail Mutasi Kas */}
        <KasTableDetail transaksi={transaksiTerbaru} />
      </TabsContent>

      <TabsContent value="tunggakan" className="flex flex-col gap-6">
        <KasTunggakanTab
          tunggakanList={tunggakanList}
          currentYm={currentYm}
        />
        <KasPembayaranTab
          metodeList={metodePembayaranList}
          konfirmasiWa={konfirmasiWa}
        />
      </TabsContent>
    </Tabs>
  );
}
