"use client";

import { useState } from "react";
import Image from "next/image";
import { Maximize2Icon, MessageCircleIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const POSTER_PATH = "/ads/penyewaaninventaris.webp";
const POSTER_ALT =
  "Poster peminjaman inventaris tenda dan kursi RT 05 RW 017 — kontak Dede Wahyu 0857-1430-0847";

const KONTAK_WA_NUMBER = "6285714300847";
const PESAN_WA = [
  "Halo Pak Dede Wahyu,",
  "",
  "Saya ingin menanyakan peminjaman inventaris RT 05 / RW 17 (tenda/kursi):",
  "- Nama: [Isi Nama]",
  "- Gang / No. Rumah: [Isi Gang & No. Rumah]",
  "- Tanggal Pakai: [Isi Tanggal]",
  "- Kebutuhan: [Tenda / Kursi / Jumlah]",
  "",
  "Terima kasih.",
].join("\n");

const INVENTARIS_WA_URL = `https://wa.me/${KONTAK_WA_NUMBER}?text=${encodeURIComponent(PESAN_WA)}`;

export default function InventarisSection() {
  const [zoomOpen, setZoomOpen] = useState(false);

  return (
    <section id="inventaris" className="max-w-6xl mx-auto px-4 sm:px-6">
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,360px)_1fr] items-center gap-6 md:gap-10">
        {/* Kolom Poster (tanpa frame kartu / border biru) */}
        <button
          type="button"
          onClick={() => setZoomOpen(true)}
          aria-label="Perbesar poster peminjaman inventaris tenda dan kursi RT 05"
          className="group mx-auto md:mx-0 block w-full max-w-[360px] overflow-hidden rounded-2xl cursor-zoom-in focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <Image
            src={POSTER_PATH}
            alt={POSTER_ALT}
            width={1080}
            height={1350}
            sizes="(max-width: 768px) 100vw, 360px"
            className="h-auto w-full rounded-2xl object-contain transition-transform duration-200 group-hover:scale-[1.01]"
          />
        </button>

        {/* Kolom Informasi */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-sky-600 uppercase tracking-wider">
              Layanan Warga
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Peminjaman Inventaris RT 05
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed max-w-md">
              Tersedia peminjaman tenda dan kursi untuk acara maupun kebutuhan
              bersama warga RT 05 / RW 17. Klik poster untuk memperbesar dan
              menghubungi narahubung via WhatsApp.
            </p>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 max-w-md border-l-2 border-sky-500 pl-4 text-sm">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Peralatan
              </dt>
              <dd className="font-bold text-slate-900">Tenda &amp; Kursi</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Narahubung
              </dt>
              <dd className="font-bold text-slate-900">Dede Wahyu</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Nomor Telepon
              </dt>
              <dd className="font-mono font-semibold text-slate-800">
                0857-1430-0847
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Lokasi Pengambilan
              </dt>
              <dd className="font-semibold text-slate-800">Blok F23 No. 07</dd>
            </div>
          </dl>

          <div className="pt-1">
            <Button
              type="button"
              variant="outlineSky"
              size="sm"
              onClick={() => setZoomOpen(true)}
            >
              <Maximize2Icon className="size-4" />
              Perbesar Poster
            </Button>
          </div>
        </div>
      </div>

      {/* Dialog Zoom Poster + Tombol WhatsApp */}
      <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
        <DialogContent className="max-w-xl p-4 sm:p-5">
          <DialogHeader
            title="Peminjaman Inventaris RT 05"
            description="Tenda & Kursi • Dede Wahyu (0857-1430-0847)"
          />
          <div className="overflow-hidden rounded-xl bg-white">
            <Image
              src={POSTER_PATH}
              alt={POSTER_ALT}
              width={1080}
              height={1350}
              sizes="(max-width: 640px) 92vw, 560px"
              className="h-auto max-h-[70vh] w-full rounded-xl object-contain"
            />
          </div>
          <a
            href={INVENTARIS_WA_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              buttonVariants({ variant: "success", size: "default" }),
              "w-full"
            )}
          >
            <MessageCircleIcon className="size-4" />
            Hubungi via WhatsApp
          </a>
        </DialogContent>
      </Dialog>
    </section>
  );
}
