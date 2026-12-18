import { BookOpen, HeartHandshake, ShieldCheck, Users } from "lucide-react";

export default function KegiatanSection() {
  const kegiatanWarga = [
    {
      nama: "Kerja Bakti & Gotong Royong",
      jadwal: "Rutin Bulanan • Gang Ciliwung 1–9",
      deskripsi:
        "Bersih-bersih jalan lingkungan, pemangkasan rumput, dan perawatan saluran air bersama warga di tiap gang.",
      Icon: Users,
    },
    {
      nama: "Pengajian & Kegiatan DKM",
      jadwal: "Rutin Mingguan • Bidang DKM",
      deskripsi:
        "Pengajian rutin warga, majelis taklim, serta kegiatan keagamaan yang dikoordinasikan pengurus DKM.",
      Icon: BookOpen,
    },
    {
      nama: "Ronda Malam & Siskamling",
      jadwal: "Siaga Bergilir • Lingkungan RT 05",
      deskripsi:
        "Patroli keamanan malam secara bergilir antar warga bersama petugas keamanan demi menjaga ketertiban perumahan.",
      Icon: ShieldCheck,
    },
    {
      nama: "Rapat Warga & Sosial (Rukem)",
      jadwal: "Berkala & Tanggap Sosial",
      deskripsi:
        "Musyawarah RT untuk evaluasi program dan transparansi kas, serta aksi solidaritas Rukem bagi warga yang membutuhkan.",
      Icon: HeartHandshake,
    },
  ];

  return (
    <section id="kegiatan" className="max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-2 border-b border-sky-100 pb-3">
        <div>
          <span className="text-xs font-bold text-sky-600 uppercase tracking-wider">
            Kegiatan Warga
          </span>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Program &amp; Kegiatan Rutin
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-500 max-w-md">
          Agenda kebersamaan, keamanan, dan kepedulian sosial warga RT 05.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kegiatanWarga.map((kegiatan) => {
          const Icon = kegiatan.Icon;
          return (
            <div
              key={kegiatan.nama}
              className="bg-card p-5 rounded-2xl border border-sky-200/80 shadow-xs hover:border-sky-400 transition-colors space-y-3"
            >
              <div className="w-10 h-10 rounded-xl bg-white text-sky-600 flex items-center justify-center border border-sky-200/80">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  {kegiatan.nama}
                </h3>
                <span className="text-[11px] font-semibold text-sky-600 block mt-0.5">
                  {kegiatan.jadwal}
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                {kegiatan.deskripsi}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
