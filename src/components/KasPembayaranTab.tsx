"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckIcon,
  CopyIcon,
  LandmarkIcon,
  MessageCircleIcon,
  SmartphoneIcon,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  buildKonfirmasiWaUrl,
  getProviderBadgeStyle,
  normalizeCopyNumber,
  type KonfirmasiWaConfig,
  type MetodePembayaranItem,
} from "@/lib/pembayaran-config";
import { cn } from "@/lib/utils";

export default function KasPembayaranTab({
  metodeList,
  konfirmasiWa,
}: {
  metodeList: MetodePembayaranItem[];
  konfirmasiWa: KonfirmasiWaConfig;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeJenis, setActiveJenis] = useState<"rekening" | "ewallet">(
    "rekening"
  );
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async (id: string, rawNumber: string) => {
    const cleanText = normalizeCopyNumber(rawNumber);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(cleanText);
      } else {
        const tempInput = document.createElement("textarea");
        tempInput.value = cleanText;
        tempInput.setAttribute("readonly", "");
        tempInput.style.position = "fixed";
        tempInput.style.opacity = "0";
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand("copy");
        tempInput.remove();
      }
      setCopiedId(id);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 2000);
    } catch {
      // Abaikan jika browser memblokir akses clipboard
    }
  };

  const activeList = metodeList.filter((m) => m.aktif);
  const rekeningList = activeList.filter((m) => m.jenis === "rekening");
  const ewalletList = activeList.filter((m) => m.jenis === "ewallet");
  const hasBothTypes = rekeningList.length > 0 && ewalletList.length > 0;

  const currentJenis: "rekening" | "ewallet" = hasBothTypes
    ? activeJenis
    : rekeningList.length > 0
      ? "rekening"
      : "ewallet";
  const displayedList =
    currentJenis === "rekening" ? rekeningList : ewalletList;
  const waUrl = buildKonfirmasiWaUrl(konfirmasiWa, displayedList);

  const renderMetodeCard = (item: MetodePembayaranItem) => {
    const itemKey = `metode-${item.id}`;
    const isCopied = copiedId === itemKey;
    const isRekening = item.jenis === "rekening";
    const badgeClass = getProviderBadgeStyle(item.jenis, item.provider);

    return (
      <div
        key={item.id}
        className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:p-5"
      >
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-black tracking-wider select-none",
                badgeClass
              )}
              aria-label={item.provider}
            >
              {isRekening ? (
                <LandmarkIcon className="size-3.5" />
              ) : (
                <SmartphoneIcon className="size-3.5" />
              )}
              {item.provider}
            </span>
            <span className="text-xs font-medium text-muted-foreground">
              {isRekening ? "Transfer Rekening Bank" : "E-Wallet / Dompet Digital"}
            </span>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              {isRekening ? "Nomor Rekening" : `Nomor ${item.provider}`}
            </span>
            <p className="font-mono text-lg font-bold tracking-wider text-black sm:text-xl break-all">
              {item.nomor}
            </p>
          </div>

          <p className="truncate text-xs text-muted-foreground">
            a.n.{" "}
            <span className="font-semibold text-foreground">
              {item.atasNama}
            </span>
          </p>
        </div>

        <Button
          type="button"
          variant={isCopied ? "success" : "outlineSky"}
          size="sm"
          onClick={() => handleCopy(itemKey, item.nomor)}
          className="w-full shrink-0 sm:w-auto"
        >
          {isCopied ? (
            <>
              <CheckIcon className="size-3.5" />
              {isRekening ? "No. Rekening Tersalin" : "Nomor Tersalin"}
            </>
          ) : (
            <>
              <CopyIcon className="size-3.5" />
              {isRekening ? "Salin No. Rekening" : "Salin Nomor"}
            </>
          )}
        </Button>
      </div>
    );
  };

  return (
    <section
      id="tujuan-pembayaran"
      className="flex flex-col gap-4 animate-fade-in"
    >
      <Card>
        <CardHeader className="flex flex-col gap-1">
          <CardTitle>Tujuan Pembayaran Iuran</CardTitle>
          <CardDescription>
            Pembayaran iuran kas RT 05 / RW 17 dapat dilakukan melalui pilihan
            rekening bank atau e-wallet berikut.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          {activeList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-background p-5 text-center text-xs text-muted-foreground">
              Belum ada tujuan transfer yang diaktifkan oleh pengurus. Silakan
              hubungi bendahara melalui tombol WhatsApp di bawah.
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {hasBothTypes && (
                <div
                  role="tablist"
                  aria-label="Pilih tipe tujuan pembayaran"
                  className="inline-flex w-full rounded-xl border border-sky-200/80 bg-muted/60 p-1 gap-1 sm:w-fit"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={currentJenis === "rekening"}
                    onClick={() => setActiveJenis("rekening")}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all cursor-pointer sm:flex-initial sm:text-sm",
                      currentJenis === "rekening"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
                    )}
                  >
                    <LandmarkIcon className="size-4 shrink-0" />
                    <span>Rekening Bank</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-extrabold",
                        currentJenis === "rekening"
                          ? "bg-white/20 text-white"
                          : "bg-slate-200/80 text-slate-700"
                      )}
                    >
                      {rekeningList.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={currentJenis === "ewallet"}
                    onClick={() => setActiveJenis("ewallet")}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all cursor-pointer sm:flex-initial sm:text-sm",
                      currentJenis === "ewallet"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
                    )}
                  >
                    <SmartphoneIcon className="size-4 shrink-0" />
                    <span>E-Wallet</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-extrabold",
                        currentJenis === "ewallet"
                          ? "bg-white/20 text-white"
                          : "bg-slate-200/80 text-slate-700"
                      )}
                    >
                      {ewalletList.length}
                    </span>
                  </button>
                </div>
              )}

              <div role="tabpanel" className="flex flex-col gap-3">
                {displayedList.map(renderMetodeCard)}
              </div>
            </div>
          )}

          <Separator />

          {/* Konfirmasi Pembayaran via WhatsApp */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-semibold text-muted-foreground">
                Konfirmasi setelah transfer ke {konfirmasiWa.jabatan}:
              </span>
              <span className="text-sm font-bold text-foreground">
                {konfirmasiWa.namaPenerima}{" "}
                <span className="font-mono font-semibold text-black">
                  ({konfirmasiWa.nomorDisplay})
                </span>
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button
                type="button"
                variant={copiedId === "wa-bendahara" ? "success" : "outline"}
                size="sm"
                onClick={() =>
                  handleCopy("wa-bendahara", konfirmasiWa.nomorDisplay)
                }
                className="w-full sm:w-auto"
              >
                {copiedId === "wa-bendahara" ? (
                  <>
                    <CheckIcon className="size-3.5" />
                    No. WA Tersalin
                  </>
                ) : (
                  <>
                    <CopyIcon className="size-3.5" />
                    Salin No. WA
                  </>
                )}
              </Button>

              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  buttonVariants({ variant: "success", size: "sm" }),
                  "w-full sm:w-auto"
                )}
              >
                <MessageCircleIcon className="size-4" />
                Konfirmasi via WhatsApp
              </a>
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
