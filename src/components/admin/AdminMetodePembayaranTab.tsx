"use client";

import { useState } from "react";
import {
  Check,
  Eye,
  EyeOff,
  Landmark,
  MessageCircle,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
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
import {
  BANK_SUGGESTIONS,
  EWALLET_PROVIDERS,
  getProviderBadgeStyle,
  type EwalletProviderType,
  type KonfirmasiWaConfig,
  type MetodePembayaranItem,
  type MetodePembayaranJenisType,
} from "@/lib/pembayaran-config";

export default function AdminMetodePembayaranTab({
  metodeList,
  konfirmasiWa,
  busy,
  onCreateMetode,
  onUpdateMetode,
  onToggleAktif,
  onDeleteMetode,
  onSaveKonfirmasiWa,
}: {
  metodeList: MetodePembayaranItem[];
  konfirmasiWa: KonfirmasiWaConfig;
  busy: boolean;
  onCreateMetode: (payload: {
    jenis: MetodePembayaranJenisType;
    provider?: string;
    providers?: EwalletProviderType[];
    nomor: string;
    atasNama: string;
    aktif: boolean;
  }) => Promise<boolean>;
  onUpdateMetode: (
    id: number,
    payload: {
      jenis: MetodePembayaranJenisType;
      provider: string;
      nomor: string;
      atasNama: string;
      aktif: boolean;
    }
  ) => Promise<boolean>;
  onToggleAktif: (id: number, aktif: boolean) => Promise<void>;
  onDeleteMetode: (id: number) => Promise<void>;
  onSaveKonfirmasiWa: (payload: {
    waNamaPenerima: string;
    waJabatan: string;
    waNomor: string;
  }) => Promise<void>;
}) {
  // State modal tambah / edit metode pembayaran
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MetodePembayaranItem | null>(
    null
  );
  const [jenis, setJenis] = useState<MetodePembayaranJenisType>("rekening");
  const [bankProvider, setBankProvider] = useState("BCA");
  const [selectedEwallets, setSelectedEwallets] = useState<
    EwalletProviderType[]
  >(["DANA"]);
  const [nomor, setNomor] = useState("");
  const [atasNama, setAtasNama] = useState("");
  const [aktif, setAktif] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // State form kontak WA konfirmasi
  const [waNamaPenerima, setWaNamaPenerima] = useState(
    konfirmasiWa.namaPenerima
  );
  const [waJabatan, setWaJabatan] = useState(konfirmasiWa.jabatan);
  const [waNomor, setWaNomor] = useState(konfirmasiWa.nomorDisplay);

  const rekeningList = metodeList.filter((m) => m.jenis === "rekening");
  const ewalletList = metodeList.filter((m) => m.jenis === "ewallet");

  const openTambahModal = (defaultJenis: MetodePembayaranJenisType) => {
    setEditingItem(null);
    setJenis(defaultJenis);
    setBankProvider("BCA");
    setSelectedEwallets(["DANA"]);
    setNomor("");
    setAtasNama("");
    setAktif(true);
    setIsModalOpen(true);
  };

  const openEditModal = (item: MetodePembayaranItem) => {
    setEditingItem(item);
    setJenis(item.jenis);
    if (item.jenis === "rekening") {
      setBankProvider(item.provider);
      setSelectedEwallets(["DANA"]);
    } else {
      const matched = EWALLET_PROVIDERS.find(
        (p) => p.toLowerCase() === item.provider.toLowerCase()
      );
      setSelectedEwallets([matched ?? "DANA"]);
      setBankProvider("BCA");
    }
    setNomor(item.nomor);
    setAtasNama(item.atasNama);
    setAktif(item.aktif);
    setIsModalOpen(true);
  };

  const toggleEwalletOption = (provider: EwalletProviderType) => {
    if (editingItem) {
      setSelectedEwallets([provider]);
      return;
    }
    setSelectedEwallets((prev) =>
      prev.includes(provider)
        ? prev.filter((p) => p !== provider)
        : [...prev, provider]
    );
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();

    if (editingItem) {
      const providerValue =
        jenis === "rekening" ? bankProvider : (selectedEwallets[0] ?? "DANA");
      const ok = await onUpdateMetode(editingItem.id, {
        jenis,
        provider: providerValue,
        nomor,
        atasNama,
        aktif,
      });
      if (ok) setIsModalOpen(false);
      return;
    }

    const ok = await onCreateMetode(
      jenis === "rekening"
        ? {
            jenis: "rekening",
            provider: bankProvider,
            nomor,
            atasNama,
            aktif,
          }
        : {
            jenis: "ewallet",
            providers: selectedEwallets,
            nomor,
            atasNama,
            aktif,
          }
    );
    if (ok) setIsModalOpen(false);
  };

  const handleConfirmDelete = async (id: number) => {
    await onDeleteMetode(id);
    setConfirmDeleteId(null);
  };

  const handleSubmitWa = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveKonfirmasiWa({
      waNamaPenerima,
      waJabatan,
      waNomor,
    });
  };

  const renderMetodeCard = (item: MetodePembayaranItem) => {
    const badgeClass = getProviderBadgeStyle(item.jenis, item.provider);
    return (
      <div
        key={item.id}
        className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
          item.aktif
            ? "bg-white border-slate-200"
            : "bg-slate-50/80 border-slate-200/80 opacity-75"
        }`}
      >
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-xs font-extrabold tracking-wide ${badgeClass}`}
            >
              {item.jenis === "rekening" ? (
                <Landmark className="w-3.5 h-3.5" />
              ) : (
                <Smartphone className="w-3.5 h-3.5" />
              )}
              {item.provider}
            </span>
            <Badge variant={item.aktif ? "success" : "secondary"}>
              {item.aktif ? "Aktif di /kas" : "Nonaktif"}
            </Badge>
          </div>

          <p className="font-mono text-base sm:text-lg font-bold text-slate-900 tracking-wide break-all">
            {item.nomor}
          </p>
          <p className="text-xs text-slate-600">
            a.n. <strong className="text-slate-900">{item.atasNama}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={busy}
            onClick={() => onToggleAktif(item.id, !item.aktif)}
            title={
              item.aktif
                ? "Sembunyikan dari halaman publik /kas"
                : "Tampilkan di halaman publik /kas"
            }
          >
            {item.aktif ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                Nonaktifkan
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                Aktifkan
              </>
            )}
          </Button>

          <Button
            type="button"
            variant="warning"
            size="xs"
            disabled={busy}
            onClick={() => openEditModal(item)}
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit
          </Button>

          {confirmDeleteId === item.id ? (
            <div className="inline-flex items-center gap-1">
              <Button
                type="button"
                variant="destructive"
                size="xs"
                disabled={busy}
                onClick={() => handleConfirmDelete(item.id)}
              >
                Ya, Hapus
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setConfirmDeleteId(null)}
              >
                Batal
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="destructive"
              size="xs"
              disabled={busy}
              onClick={() => setConfirmDeleteId(item.id)}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 1. Daftar Tujuan Pembayaran (No Rekening & E-Wallet) */}
      <Card className="p-4 sm:p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Tujuan Pembayaran Iuran Warga (Dinamis)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Atur daftar nomor rekening bank dan e-wallet (DANA / GoPay /
              ShopeePay) yang ditampilkan pada halaman publik{" "}
              <code className="px-1 py-0.5 rounded bg-slate-100 text-[11px]">
                /kas
              </code>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={busy}
              onClick={() => openTambahModal("rekening")}
            >
              <Plus className="w-4 h-4" />
              Tambah No. Rekening
            </Button>
            <Button
              type="button"
              variant="success"
              size="sm"
              disabled={busy}
              onClick={() => openTambahModal("ewallet")}
            >
              <Plus className="w-4 h-4" />
              Tambah E-Wallet
            </Button>
          </div>
        </div>

        {/* Subbagian 1: Rekening Bank */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5 text-sky-600" />
              1. Nomor Rekening Bank ({rekeningList.length})
            </h3>
          </div>

          {rekeningList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-5 text-center text-xs text-slate-500">
              Belum ada nomor rekening bank. Klik{" "}
              <strong>Tambah No. Rekening</strong> untuk menambahkan.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {rekeningList.map(renderMetodeCard)}
            </div>
          )}
        </div>

        {/* Subbagian 2: E-Wallet (DANA / GoPay / ShopeePay) */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
              2. E-Wallet — DANA / GoPay / ShopeePay ({ewalletList.length})
            </h3>
          </div>

          {ewalletList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-5 text-center text-xs text-slate-500">
              Belum ada nomor e-wallet (DANA / GoPay / ShopeePay). Klik{" "}
              <strong>Tambah E-Wallet</strong> untuk menambahkan satu atau lebih
              pilihan e-wallet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {ewalletList.map(renderMetodeCard)}
            </div>
          )}
        </div>
      </Card>

      {/* 2. Pengaturan Kontak Konfirmasi WhatsApp */}
      <Card className="p-4 sm:p-5">
        <form onSubmit={handleSubmitWa} className="space-y-4">
          <div className="flex items-start gap-2 text-slate-900">
            <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm sm:text-base font-bold">
                Kontak Konfirmasi Transfer via WhatsApp
              </h2>
              <p className="text-xs text-slate-500">
                Digunakan pada tombol Konfirmasi via WhatsApp di halaman publik{" "}
                <code className="px-1 py-0.5 rounded bg-slate-100 text-[11px]">
                  /kas
                </code>
                .
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                Nama Penerima
              </label>
              <Input
                type="text"
                value={waNamaPenerima}
                onChange={(e) => setWaNamaPenerima(e.target.value)}
                placeholder="Contoh: Irfan Pambudi"
                maxLength={100}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                Jabatan
              </label>
              <Input
                type="text"
                value={waJabatan}
                onChange={(e) => setWaJabatan(e.target.value)}
                placeholder="Contoh: Bendahara Kas RT 05"
                maxLength={80}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                Nomor WhatsApp
              </label>
              <Input
                type="text"
                value={waNomor}
                onChange={(e) => setWaNomor(e.target.value)}
                placeholder="Contoh: 0895-2484-0719"
                maxLength={25}
                required
              />
            </div>

            <Button type="submit" variant="success" disabled={busy} className="w-full">
              {busy ? "Menyimpan..." : "Simpan Kontak WA"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Modal Tambah / Edit Metode Pembayaran */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader
            title={
              editingItem
                ? "Edit Metode Pembayaran"
                : "Tambah Metode Pembayaran"
            }
            description="Pilih tujuan transfer berupa Nomor Rekening Bank atau E-Wallet (DANA / GoPay / ShopeePay)."
          />

          <form onSubmit={handleSubmitModal} className="space-y-4">
            {/* Pilih Jenis: 1. No Rekening | 2. E-Wallet */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-600">
                Jenis Pembayaran
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setJenis("rekening")}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                    jenis === "rekening"
                      ? "bg-sky-500 text-white border-sky-500 shadow-xs"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-sky-50"
                  }`}
                >
                  <Landmark className="w-4 h-4" />
                  No. Rekening
                </button>
                <button
                  type="button"
                  onClick={() => setJenis("ewallet")}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                    jenis === "ewallet"
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-emerald-50"
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  DANA / GoPay / Shopee
                </button>
              </div>
            </div>

            {jenis === "rekening" ? (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-600">
                  Nama Bank
                </label>
                <Input
                  type="text"
                  value={bankProvider}
                  onChange={(e) => setBankProvider(e.target.value)}
                  placeholder="Contoh: BCA, BRI, Mandiri, BSI"
                  maxLength={50}
                  required
                />
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {BANK_SUGGESTIONS.map((bank) => (
                    <button
                      key={bank}
                      type="button"
                      onClick={() => setBankProvider(bank)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                        bankProvider.trim().toLowerCase() === bank.toLowerCase()
                          ? "bg-sky-500 text-white border-sky-500"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50"
                      }`}
                    >
                      {bank}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-600">
                  {editingItem
                    ? "Pilih E-Wallet"
                    : "Pilih E-Wallet (bisa pilih satu atau lebih)"}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {EWALLET_PROVIDERS.map((ew) => {
                    const isSelected = selectedEwallets.includes(ew);
                    return (
                      <button
                        key={ew}
                        type="button"
                        onClick={() => toggleEwalletOption(ew)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                          isSelected
                            ? `${getProviderBadgeStyle("ewallet", ew)} border-transparent shadow-xs`
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                        {ew}
                      </button>
                    );
                  })}
                </div>
                {!editingItem && (
                  <span className="text-[11px] text-slate-500 block">
                    Jika nomor sama untuk beberapa dompet digital, centang
                    semuanya agar langsung tersimpan sekaligus.
                  </span>
                )}
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                {jenis === "rekening"
                  ? "Nomor Rekening"
                  : "Nomor HP / E-Wallet"}
              </label>
              <Input
                type="text"
                inputMode="numeric"
                value={nomor}
                onChange={(e) => setNomor(e.target.value)}
                placeholder={
                  jenis === "rekening"
                    ? "Contoh: 5776240733"
                    : "Contoh: 0895-2484-0719"
                }
                maxLength={30}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                Atas Nama
              </label>
              <Input
                type="text"
                value={atasNama}
                onChange={(e) => setAtasNama(e.target.value)}
                placeholder="Contoh: Irfan Pambudi"
                maxLength={100}
                required
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={aktif}
                onChange={(e) => setAktif(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              <span className="text-xs font-semibold text-slate-700">
                Tampilkan sebagai tujuan pembayaran aktif di halaman /kas
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant={editingItem ? "warning" : "success"}
                disabled={
                  busy ||
                  (jenis === "ewallet" && selectedEwallets.length === 0)
                }
              >
                {busy
                  ? "Menyimpan..."
                  : editingItem
                    ? "Simpan Perubahan"
                    : "Simpan Metode"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
