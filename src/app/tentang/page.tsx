import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

interface PengurusItem {
  jabatan: string;
  nama: string;
}

interface DivisiMember {
  nama: string;
  blok?: string;
}

interface DivisiGroup {
  id: string;
  judul: string;
  anggota: DivisiMember[];
}

const KETUA_RT: PengurusItem = {
  jabatan: "Ketua RT 05",
  nama: "Dedi Suryaman",
};

const PENGURUS_INTI: PengurusItem[] = [
  { jabatan: "Sekretaris", nama: "Dede Wahyu Barokah" },
  { jabatan: "Bendahara Kas", nama: "Irfan Pambudi" },
  { jabatan: "Bendahara Rukem", nama: "Amat" },
];

const DIVISI_PENGURUS: DivisiGroup[] = [
  {
    id: "penasehat",
    judul: "Penasehat",
    anggota: [
      { nama: "Subagyo" },
      { nama: "Kinardi" },
      { nama: "Opung Anwir" },
    ],
  },
  {
    id: "koordinator-gang",
    judul: "Koordinator",
    anggota: [
      { blok: "Ciliwung 1", nama: "Kirun" },
      { blok: "Ciliwung 2", nama: "Aas" },
      { blok: "Ciliwung 3", nama: "Asep" },
      { blok: "Ciliwung 4", nama: "Rusdin" },
      { blok: "Ciliwung 5", nama: "Yoga Ansi" },
      { blok: "Ciliwung 6", nama: "Pathan" },
      { blok: "Ciliwung 7", nama: "Purwono" },
      { blok: "Ciliwung 8", nama: "Indra Suryana" },
      { blok: "Ciliwung 9", nama: "Ryan" },
    ],
  },
  {
    id: "pengurus-dkm",
    judul: "Pengurus DKM",
    anggota: [
      { nama: "Ust. Endra" },
      { nama: "Wisnu" },
      { nama: "Aris" },
    ],
  },
  {
    id: "fasos-fasum",
    judul: "Fasos Fasum",
    anggota: [
      { nama: "Andre" },
      { nama: "Egy" },
    ],
  },
];

export default function TentangPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-12 sm:px-6">
      {/* Header */}
      <header className="flex flex-col items-center gap-2 text-center">
        <p className="text-xs font-semibold tracking-wider text-primary uppercase">
          Periode 2026 – 2027
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
          Profil RT 05 / RW 17
        </h1>
        <p className="max-w-lg text-sm text-muted-foreground">
          Struktur kepengurusan RT 05 / RW 17 Kelurahan Muktiwari.
        </p>
      </header>

      {/* Pengurus Inti */}
      <section className="flex flex-col gap-4">
        <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
          Pengurus Inti
        </h2>

        <Card>
          <CardHeader className="border-b-0">
            <CardDescription className="font-semibold text-primary">
              {KETUA_RT.jabatan}
            </CardDescription>
            <CardTitle className="text-lg sm:text-xl">
              {KETUA_RT.nama}
            </CardTitle>
          </CardHeader>
        </Card>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {PENGURUS_INTI.map((pengurus) => (
            <Card key={pengurus.jabatan}>
              <CardHeader className="border-b-0">
                <CardDescription className="font-medium text-primary">
                  {pengurus.jabatan}
                </CardDescription>
                <CardTitle className="truncate text-base">
                  {pengurus.nama}
                </CardTitle>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      <Separator />

      {/* Bidang & Koordinator */}
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
          Bidang &amp; Koordinator
        </h2>

        <Accordion multiple>
          {DIVISI_PENGURUS.map((divisi) => (
            <AccordionItem key={divisi.id} value={divisi.id}>
              <AccordionTrigger className="items-center py-4 text-base font-semibold text-foreground hover:no-underline">
                {divisi.judul}
              </AccordionTrigger>
              <AccordionContent className="pb-4">
                <ul className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2 md:grid-cols-3">
                  {divisi.anggota.map((anggota) => (
                    <li
                      key={`${divisi.id}-${anggota.blok ?? anggota.nama}`}
                      className="flex items-baseline gap-2 text-sm"
                    >
                      <span
                        aria-hidden="true"
                        className="shrink-0 text-muted-foreground"
                      >
                        -
                      </span>
                      {anggota.blok && (
                        <span className="shrink-0 text-xs font-semibold text-primary">
                          {anggota.blok}
                        </span>
                      )}
                      <span className="truncate font-medium text-foreground">
                        {anggota.nama}
                      </span>
                    </li>
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
    </div>
  );
}
