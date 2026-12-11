import Link from "next/link";

export default function HeroSection() {
  return (
    <section className="py-12 sm:py-16 px-4 sm:px-6 border-b border-sky-100">
      <div className="max-w-3xl mx-auto text-center space-y-5">
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-slate-900 leading-tight">
          Lingkungan Aman, Warga Guyub{" "}
          <span className="text-sky-500">RT 05 / RW 17</span>
        </h1>

        <p className="text-slate-600 text-sm sm:text-base max-w-xl mx-auto leading-relaxed">
          Portal informasi warga RT 05 / RW 17 Perumahan Permata Nusa Indah untuk memantau transparansi kas
          RT, dokumentasi galeri, serta agenda kegiatan rutin warga.
        </p>

        <div className="pt-1 flex flex-col sm:flex-row justify-center items-center gap-3 w-full max-w-xs sm:max-w-none mx-auto">
          <Link
            href="/kas"
            className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-3 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-semibold text-sm shadow-xs transition-colors"
          >
            Lihat Transparansi Kas
          </Link>
          <Link
            href="/tentang"
            className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-3 rounded-xl bg-white hover:bg-sky-50 border border-sky-200 text-sky-800 font-semibold text-sm shadow-xs transition-colors"
          >
            Tentang Pengurus RT
          </Link>
        </div>
      </div>
    </section>
  );
}
