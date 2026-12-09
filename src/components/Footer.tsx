"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";

export default function Footer() {
  const pathname = usePathname();

  if (pathname.startsWith("/admin")) {
    return null;
  }

  return (
    <footer className="bg-sky-50/80 text-slate-600 py-10 mt-auto border-t border-sky-100">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
        <div>
          <h3 className="inline-flex items-center gap-2 mb-2">
            <span className="font-brand font-bold text-sky-950 text-xl tracking-tight leading-none">
              PancaGuyub
            </span>
            <Image
              src="/logobiru.svg"
              alt=""
              width={36}
              height={36}
              unoptimized
              className="h-8 w-8 shrink-0 object-contain"
            />
          </h3>
          <p className="text-slate-600 leading-relaxed">
            Portal transparansi keuangan dan informasi iuran warga perumahan permata nusa indah RT 05/ RW 17 Kelurahan Muktiwari Kec, Cibitung. Bersama mewujudkan lingkungan yang guyub, aman, dan amanah.
          </p>
        </div>
        <div>
          <h4 className="text-sky-950 font-semibold mb-2">Kontak Darurat RT</h4>
          <ul className="space-y-1.5 text-slate-600">
            <li>Dede Wahyu Barokah: <span className="font-medium text-slate-700">0857-1430-0847</span></li>
            <li>Satpam: <span className="font-medium text-slate-700">0857-1542-6260</span></li>
            <li>Ambulans: <span className="font-medium text-slate-700">0812-8346-9853</span></li>
          </ul>
        </div>
        <div>
          <h4 className="text-sky-950 font-semibold mb-2">Sekretariat</h4>
          <p className="text-slate-600 leading-relaxed">
            Balai Warga RT 05 / RW 17 Kelurahan Muktiwari <br />
            Kecamatan Cibitung
          </p>
        </div>
      </div>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-8 pt-6 border-t border-sky-200/60 text-xs text-center text-slate-500">
        &copy; {new Date().getFullYear()} Pengurus RT 05 / RW 07. Dikelola terbuka untuk warga.
      </div>
    </footer>
  );
}