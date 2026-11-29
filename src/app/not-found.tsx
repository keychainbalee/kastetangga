import Link from "next/link";
import { Compass, Home, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="max-w-lg mx-auto px-4 py-14 sm:py-20 animate-fade-in">
      <Card className="p-6 sm:p-8 shadow-sm text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center mx-auto">
          <Compass className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <Badge variant="sky" className="uppercase tracking-wider">
            Error 404 • Tidak Ditemukan
          </Badge>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Halaman Tidak Ditemukan
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Maaf, alamat halaman yang Anda tuju tidak tersedia atau mungkin
            sudah dipindahkan. Silakan kembali ke menu utama WargaKas RT 05.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <Link
            href="/"
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-sm font-semibold shadow-xs transition-colors"
          >
            <Home className="w-4 h-4" />
            Ke Beranda
          </Link>
          <Link
            href="/kas"
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-sky-50 border border-sky-200 text-sky-800 text-sm font-semibold shadow-xs transition-colors"
          >
            <Wallet className="w-4 h-4" />
            Transparansi Kas
          </Link>
        </div>
      </Card>
    </div>
  );
}
