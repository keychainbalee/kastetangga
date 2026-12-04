"use client";

import { useMemo, useState } from "react";
import { Layers, Settings } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { PengaturanAlokasiIuran } from "@/lib/iuran";
import type { PembayaranIuranItem } from "@/components/AdminIuranTab";
import { formatRupiah } from "./types";

export default function AdminPengaturanIuranTab({
  pembayaranIuranList,
  pengaturanIuran,
  busy,
  onSavePengaturan,
}: {
  pembayaranIuranList: PembayaranIuranItem[];
  pengaturanIuran: PengaturanAlokasiIuran;
  busy: boolean;
  onSavePengaturan: (payload: {
    alokasiRt: number;
    alokasiRukem: number;
    alokasiRw: number;
    mulaiPeriodeBulan: string;
  }) => Promise<void>;
}) {
  const [alokasiRtInput, setAlokasiRtInput] = useState(
    String(pengaturanIuran.alokasiRt)
  );
  const [alokasiRukemInput, setAlokasiRukemInput] = useState(
    String(pengaturanIuran.alokasiRukem)
  );
  const [alokasiRwInput, setAlokasiRwInput] = useState(
    String(pengaturanIuran.alokasiRw)
  );
  const [mulaiPeriodeInput, setMulaiPeriodeInput] = useState(
    pengaturanIuran.mulaiPeriodeBulan
  );

  const previewTotalTarif =
    (Number(alokasiRtInput) || 0) +
    (Number(alokasiRukemInput) || 0) +
    (Number(alokasiRwInput) || 0);

  const rekapAlokasi = useMemo(() => {
    const kkSet = new Set<number>();
    let akumulasiRt = 0;
    let akumulasiRukem = 0;
    let akumulasiRw = 0;
    for (const pay of pembayaranIuranList) {
      kkSet.add(pay.kepalaKeluargaId);
      akumulasiRt += pay.nominalRt;
      akumulasiRukem += pay.nominalRukem;
      akumulasiRw += pay.nominalRw;
    }
    return {
      jumlahKk: kkSet.size,
      totalIuran: pembayaranIuranList.length,
      akumulasiRt,
      akumulasiRukem,
      akumulasiRw,
    };
  }, [pembayaranIuranList]);

  const handleSubmitPengaturan = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSavePengaturan({
      alokasiRt: Number(alokasiRtInput),
      alokasiRukem: Number(alokasiRukemInput),
      alokasiRw: Number(alokasiRwInput),
      mulaiPeriodeBulan: mulaiPeriodeInput,
    });
  };

  return (
    <div className="space-y-5">
      {/* Pengaturan Skema Pembagian & Periode Iuran */}
      <Card className="p-4 sm:p-5">
        <form onSubmit={handleSubmitPengaturan} className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2 text-slate-900">
              <Settings className="w-4 h-4 text-sky-600 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <h2 className="text-sm sm:text-base font-bold">
                  Pengaturan Pembagian Iuran & Potongan Otomatis
                </h2>
                <p className="text-xs text-slate-500">
                  Setiap pembayaran iuran warga otomatis dialokasikan ke pos Kas RT, Rukem, & RW per bulan iuran. Kas Keluar otomatis muncul per bulan saat bulannya tiba (uang muka bulan depan baru keluar saat bulannya tiba).
                </p>
              </div>
            </div>

            <Badge variant="sky" className="self-start sm:self-auto px-3 py-1 text-xs">
              Total Tarif: {formatRupiah(previewTotalTarif)} / bln
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                Jatah Kas RT / Bln (Rp)
              </label>
              <Input
                type="number"
                min={0}
                step={1}
                value={alokasiRtInput}
                onChange={(e) => setAlokasiRtInput(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                Potongan Rukem / Bln (Rp)
              </label>
              <Input
                type="number"
                min={0}
                step={1}
                value={alokasiRukemInput}
                onChange={(e) => setAlokasiRukemInput(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                Potongan RW / Bln (Rp)
              </label>
              <Input
                type="number"
                min={0}
                step={1}
                value={alokasiRwInput}
                onChange={(e) => setAlokasiRwInput(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                Mulai Periode Default KK
              </label>
              <Input
                type="month"
                value={mulaiPeriodeInput}
                onChange={(e) => setMulaiPeriodeInput(e.target.value)}
                required
              />
            </div>

            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Menyimpan..." : "Simpan Pengaturan"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Kartu Ringkasan Realisasi Alokasi Iuran (RT, Rukem, RW) */}
      <Card className="p-4 sm:p-5 space-y-3 bg-sky-50/50 border-sky-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
          <div className="flex items-center gap-2 text-slate-900">
            <Layers className="w-4 h-4 text-sky-600 shrink-0" />
            <h2 className="text-sm sm:text-base font-bold">
              Rekap Alokasi Dana Iuran Terkumpul ({rekapAlokasi.jumlahKk} KK •{" "}
              {rekapAlokasi.totalIuran}× iuran)
            </h2>
          </div>
          <span className="text-xs text-slate-600 font-medium">
            Skema aktif: {formatRupiah(pengaturanIuran.alokasiRt)} RT •{" "}
            {formatRupiah(pengaturanIuran.alokasiRukem)} Rukem •{" "}
            {formatRupiah(pengaturanIuran.alokasiRw)} RW
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white border border-sky-200 rounded-xl p-3.5 space-y-0.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 block">
              Jatah Bersih Kas RT
            </span>
            <p className="text-lg font-black text-slate-900">
              {formatRupiah(rekapAlokasi.akumulasiRt)}
            </p>
            <span className="text-[11px] text-slate-500 block">
              Tetap di Saldo Kas Aktif RT
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-0.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 block">
              Alokasi Dana Rukem
            </span>
            <p className="text-lg font-black text-slate-900">
              {formatRupiah(rekapAlokasi.akumulasiRukem)}
            </p>
            <span className="text-[11px] text-slate-500 block">
              Otomatis keluar di Buku Kas per bulan iuran
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-0.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 block">
              Alokasi Setoran RW
            </span>
            <p className="text-lg font-black text-slate-900">
              {formatRupiah(rekapAlokasi.akumulasiRw)}
            </p>
            <span className="text-[11px] text-slate-500 block">
              Otomatis keluar di Buku Kas per bulan iuran
            </span>
          </div>
        </div>
      </Card>
    </div>
  );
}
