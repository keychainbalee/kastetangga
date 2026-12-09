"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, LogIn, RefreshCw, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      console.error("Terjadi kesalahan pada Dashboard Admin:", error);
    }
  }, [error]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12 animate-fade-in">
      <Card className="w-full max-w-lg border-red-200 p-6 sm:p-8 shadow-sm text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <Badge variant="destructive" className="uppercase tracking-wider">
            Error 500 • Dashboard Admin
          </Badge>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Dashboard Admin Gagal Dimuat
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Terjadi gangguan saat memuat data pengelolaan RT dari database.
            Pastikan koneksi internet/Turso aktif lalu coba muat ulang.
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
            href="/login"
            className={buttonVariants({
              variant: "outlineSky",
              className: "flex-1 py-2.5",
            })}
          >
            <LogIn className="w-4 h-4" />
            Halaman Login
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 pt-2 border-t border-slate-200 text-xs font-semibold text-sky-700">
          <Link
            href="/"
            className="inline-flex items-center gap-1 hover:underline"
          >
            <Home className="w-3.5 h-3.5" />
            Beranda
          </Link>
          <Link
            href="/kas"
            className="inline-flex items-center gap-1 hover:underline"
          >
            <Wallet className="w-3.5 h-3.5" />
            Kas Publik
          </Link>
        </div>
      </Card>
    </div>
  );
}
