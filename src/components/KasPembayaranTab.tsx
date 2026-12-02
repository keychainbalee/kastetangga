"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckIcon,
  CopyIcon,
  LandmarkIcon,
  MessageCircleIcon,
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
  KONFIRMASI_WA,
  normalizeCopyNumber,
  REKENING_BANK,
} from "@/lib/pembayaran-config";
import { cn } from "@/lib/utils";

export default function KasPembayaranTab() {
  const [copiedId, setCopiedId] = useState<string | null>(null);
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

  const waUrl = buildKonfirmasiWaUrl();
  const isRekeningCopied = copiedId === REKENING_BANK.id;

  return (
    <section
      id="tujuan-pembayaran"
      className="flex flex-col gap-4 animate-fade-in"
    >
      <Card>
        <CardHeader className="flex flex-col gap-1">
          <CardTitle>Tujuan Pembayaran Iuran</CardTitle>
          <CardDescription>
            Pembayaran iuran kas RT 05 / RW 17 dilakukan melalui transfer ke
            rekening berikut.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          {/* Rekening Bank BCA */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:p-5">
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0060AF] px-2.5 py-1 text-xs font-black tracking-wider text-white select-none"
                  aria-label={REKENING_BANK.bank}
                >
                  <LandmarkIcon className="size-3.5" />
                  {REKENING_BANK.bank}
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  {REKENING_BANK.namaBankLengkap}
                </span>
              </div>

              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Nomor Rekening
                </span>
                <p className="font-mono text-lg font-bold tracking-wider text-black sm:text-xl">
                  {REKENING_BANK.nomor}
                </p>
              </div>

              <p className="truncate text-xs text-muted-foreground">
                a.n.{" "}
                <span className="font-semibold text-foreground">
                  {REKENING_BANK.atasNama}
                </span>
              </p>
            </div>

            <Button
              type="button"
              variant={isRekeningCopied ? "success" : "outlineSky"}
              size="sm"
              onClick={() => handleCopy(REKENING_BANK.id, REKENING_BANK.nomor)}
              className="w-full shrink-0 sm:w-auto"
            >
              {isRekeningCopied ? (
                <>
                  <CheckIcon className="size-3.5" />
                  No. Rekening Tersalin
                </>
              ) : (
                <>
                  <CopyIcon className="size-3.5" />
                  Salin No. Rekening
                </>
              )}
            </Button>
          </div>

          <Separator />

          {/* Konfirmasi Pembayaran via WhatsApp */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-semibold text-muted-foreground">
                Konfirmasi setelah transfer ke {KONFIRMASI_WA.jabatan}:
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
    </section>
  );
}
