"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  Maximize2Icon,
  MessageCircleIcon,
  QrCodeIcon,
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type KasIuranSkemaInfo } from "@/components/kas/types";
import {
  buildKonfirmasiWaUrl,
  E_MONEY_LIST,
  KONFIRMASI_WA,
  normalizeCopyNumber,
  QRIS_STATIS,
  type EmoneyBrand,
} from "@/lib/pembayaran-config";
import { cn } from "@/lib/utils";

function EmoneyLogo({ brand }: { brand: EmoneyBrand }) {
  if (brand === "gopay") {
    return (
      <span
        className="inline-flex items-center gap-1.5 select-none"
        aria-label="GoPay"
      >
        <svg
          viewBox="0 0 28 28"
          className="size-6 shrink-0"
          role="img"
          aria-hidden="true"
        >
          <circle cx="14" cy="14" r="14" fill="#00AED6" />
          <path
            d="M8.2 10.6C8.2 9.4 9.1 8.5 10.3 8.5H17.7C18.9 8.5 19.8 9.4 19.8 10.6V17.4C19.8 18.6 18.9 19.5 17.7 19.5H10.3C9.1 19.5 8.2 18.6 8.2 17.4V10.6Z"
            fill="#FFFFFF"
          />
          <rect x="14.2" y="12.1" width="6.4" height="3.8" rx="1.9" fill="#00AED6" />
          <circle cx="16.2" cy="14" r="1.15" fill="#FFFFFF" />
        </svg>
        <span className="text-[17px] font-extrabold tracking-tight leading-none text-[#00AED6]">
          gopay
        </span>
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 select-none"
      aria-label="DANA"
    >
      <svg
        viewBox="0 0 28 28"
        className="size-6 shrink-0"
        role="img"
        aria-hidden="true"
      >
        <circle cx="14" cy="14" r="14" fill="#118EEA" />
        <path
          d="M7.2 12.1C9.5 10.7 11.8 10.7 14 11.9C16.2 13.1 18.5 13.1 20.8 11.7V16.1C18.5 17.5 16.2 17.5 14 16.3C11.8 15.1 9.5 15.1 7.2 16.5V12.1Z"
          fill="#FFFFFF"
        />
      </svg>
      <span className="text-[16px] font-black tracking-wide leading-none text-[#118EEA]">
        DANA
      </span>
    </span>
  );
}

interface KasPembayaranTabProps {
  iuranSkema: KasIuranSkemaInfo;
}

export default function KasPembayaranTab({
  iuranSkema,
}: KasPembayaranTabProps) {
  const [selectedChannel, setSelectedChannel] = useState<"emoney" | "qris">(
    "emoney"
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrisMissing, setQrisMissing] = useState(false);
  const [qrisZoomOpen, setQrisZoomOpen] = useState(false);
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

  const waUrl = buildKonfirmasiWaUrl(iuranSkema.nominalPerBulan);

  return (
    <section
      id="tujuan-pembayaran"
      className="flex flex-col gap-4 animate-fade-in"
    >
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-0.5">
            <CardTitle>Tujuan Pembayaran Iuran</CardTitle>
            <CardDescription>
              Pilih pembayaran via E-Money (GoPay / DANA) atau QRIS Statis, lalu
              konfirmasi via WhatsApp.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          {/* Pilihan Metode: E-Money atau QRIS Statis */}
          <Tabs
            value={selectedChannel}
            onValueChange={(nextVal) => {
              if (nextVal === "emoney" || nextVal === "qris") {
                setSelectedChannel(nextVal);
              }
            }}
            className="flex flex-col gap-4"
          >
            <TabsList
              aria-label="Pilih saluran pembayaran"
              className="w-full flex-wrap gap-1 border border-border sm:w-fit"
            >
              <TabsTrigger
                value="emoney"
                className="flex-1 text-xs font-semibold sm:flex-initial sm:text-sm cursor-pointer"
              >
                <SmartphoneIcon />
                E-Money (GoPay / DANA)
              </TabsTrigger>
              <TabsTrigger
                value="qris"
                className="flex-1 text-xs font-semibold sm:flex-initial sm:text-sm cursor-pointer"
              >
                <QrCodeIcon />
                QRIS
              </TabsTrigger>
            </TabsList>

            {/* Pilihan 1: E-Money (GoPay & DANA - Irfan Pambudi) */}
            <TabsContent value="emoney" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {E_MONEY_LIST.map((item) => {
                const isCopied = copiedId === item.id;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <EmoneyLogo brand={item.brand} />
                      <p className="font-mono text-base font-bold tracking-wide text-black">
                        {item.nomor}
                      </p>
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
                      onClick={() => handleCopy(item.id, item.nomor)}
                      className="w-full shrink-0 sm:w-auto"
                    >
                      {isCopied ? (
                        <>
                          <CheckIcon className="size-3.5" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <CopyIcon className="size-3.5" />
                          Salin Nomor
                        </>
                      )}
                    </Button>
                  </div>
                );
              })}
            </TabsContent>

            {/* Pilihan 2: QRIS Statis */}
            <TabsContent
              value="qris"
              className="flex flex-col items-center gap-4 rounded-xl border border-border bg-background p-5 text-center"
            >
              <div className="flex w-full max-w-60 flex-col items-center gap-2">
                {qrisMissing ? (
                  <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/50 p-4 text-center">
                    <QrCodeIcon className="size-12 text-muted-foreground" />
                    <p className="text-xs font-semibold text-foreground">
                      Gambar QRIS belum diunggah
                    </p>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      Simpan file QRIS di{" "}
                      <code className="rounded bg-background px-1 py-0.5 font-mono text-[10px]">
                        public{QRIS_STATIS.imagePath}
                      </code>
                    </p>
                  </div>
                ) : (
                  <Image
                    src={QRIS_STATIS.imagePath}
                    alt={`QRIS Statis ${QRIS_STATIS.namaMerchant}`}
                    width={240}
                    height={240}
                    unoptimized
                    onError={() => setQrisMissing(true)}
                    className="aspect-square w-full rounded-xl object-contain"
                  />
                )}

                <div className="flex flex-col gap-0.5 pt-1">
                  <p className="text-xs font-bold text-foreground">
                    {QRIS_STATIS.namaMerchant}
                  </p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    NMID: {QRIS_STATIS.nmid}
                  </p>
                </div>
              </div>

              <p className="max-w-sm text-xs text-muted-foreground">
                {QRIS_STATIS.keterangan}
              </p>

              {!qrisMissing && (
                <div className="flex w-full max-w-60 flex-col gap-2 sm:flex-row">
                  <Button
                    type="button"
                    variant="outlineSky"
                    size="sm"
                    onClick={() => setQrisZoomOpen(true)}
                    className="flex-1"
                  >
                    <Maximize2Icon className="size-3.5" />
                    Perbesar
                  </Button>
                  <a
                    href={QRIS_STATIS.imagePath}
                    download="qris-kas-rt05.png"
                    className={cn(
                      buttonVariants({ variant: "default", size: "sm" }),
                      "flex-1"
                    )}
                  >
                    <DownloadIcon className="size-3.5" />
                    Unduh
                  </a>
                </div>
              )}
            </TabsContent>
          </Tabs>

          <Separator />

          {/* Konfirmasi Pembayaran via WhatsApp */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-semibold text-muted-foreground">
                Konfirmasi setelah bayar ke {KONFIRMASI_WA.jabatan}:
              </span>
              <span className="text-sm font-bold text-foreground">
                {KONFIRMASI_WA.namaPenerima}{" "}
                <span className="font-mono font-semibold text-black">
                  ({KONFIRMASI_WA.nomorDisplay})
                </span>
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button
                type="button"
                variant={copiedId === "wa-bendahara" ? "success" : "outline"}
                size="sm"
                onClick={() =>
                  handleCopy("wa-bendahara", KONFIRMASI_WA.nomorDisplay)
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

      {/* Dialog Perbesar QRIS */}
      <Dialog open={qrisZoomOpen} onOpenChange={setQrisZoomOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader
            title="QRIS Statis Kas RT 05"
            description={QRIS_STATIS.namaMerchant}
          />
          <div className="flex flex-col items-center gap-3">
            {!qrisMissing && (
              <Image
                src={QRIS_STATIS.imagePath}
                alt={`QRIS Statis ${QRIS_STATIS.namaMerchant}`}
                width={320}
                height={320}
                unoptimized
                className="aspect-square w-full rounded-xl border border-border bg-background object-contain p-2"
              />
            )}
            <p className="font-mono text-xs text-muted-foreground">
              NMID: {QRIS_STATIS.nmid}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
