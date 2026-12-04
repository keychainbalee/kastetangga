"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RefreshCw, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function GlobalSegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      console.error("Terjadi kesalahan pada halaman:", error);
    }
  }, [error]);

  return (
    <div className="max-w-lg mx-auto px-4 py-14 sm:py-20 animate-fade-in">
      <Card className="border-red-200 p-6 sm:p-8 shadow-sm text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <Badge variant="destructive" className="uppercase tracking-wider">
            Error 500 • Gangguan Sistem
          </Badge>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Gagal Memuat Halaman
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Terjadi kendala sementara saat memproses permintaan Anda (misalnya
            gangguan koneksi server atau database). Silakan coba muat ulang.
          </p>
          {error.digest && (
            <p className="text-[11px] font-mono text-slate-500 pt-1">
              Kode referensi: {error.digest}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <Button
            type="button"
            onClick={() => reset()}
            className="flex-1 py-2.5"
          >
            <RefreshCw className="w-4 h-4" />
            Coba Muat Ulang
          </Button>
          <Link
            href="/"
            className={buttonVariants({
              variant: "outlineSky",
              className: "flex-1 py-2.5",
            })}
          >
            <Home className="w-4 h-4" />
            Ke Beranda
          </Link>
        </div>

        <div className="pt-1">
          <Link
            href="/kas"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:underline"
          >
            <Wallet className="w-3.5 h-3.5" />
            Buka Halaman Transparansi Kas
          </Link>
        </div>
      </Card>
    </div>
  );
}
