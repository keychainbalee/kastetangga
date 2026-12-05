"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      console.error("Kesalahan fatal aplikasi:", error);
    }
  }, [error]);

  return (
    <html lang="id">
      <body className="min-h-screen bg-[#ffffff] text-[#454545] flex items-center justify-center px-4 py-12 font-sans antialiased">
        <div className="w-full max-w-lg rounded-2xl bg-[#efefef] border border-[#a8d9f0] p-6 sm:p-8 text-center space-y-5 shadow-xs">
          <div className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-red-100 text-red-700 text-xs font-bold uppercase tracking-wider">
            Error 500 • Gangguan Aplikasi
          </div>

          <div className="space-y-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Terjadi Kesalahan Tidak Terduga
            </h1>
            <p className="text-sm text-[#454545] leading-relaxed">
              Sistem mengalami kendala saat memuat tampilan utama Pancaguyub
              (RT 05). Silakan muat ulang halaman atau kembali ke Beranda.
            </p>
            {error.digest && (
              <p className="text-[11px] font-mono text-slate-500 pt-1">
                Kode referensi: {error.digest}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => reset()}
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#007db8] hover:bg-[#006a9c] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Muat Ulang Aplikasi
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="flex-1 px-4 py-2.5 rounded-xl bg-white hover:bg-[#ebf6fc] border border-[#a8d9f0] text-[#004668] text-sm font-semibold transition-colors"
            >
              Kembali ke Beranda
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
