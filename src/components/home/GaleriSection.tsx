"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Autoplay from "embla-carousel-autoplay";

import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import { cn } from "@/lib/utils";

interface GaleriItem {
  id: number;
  caption: string;
  kategori: string;
  gambar: string;
}

const GALERI_KEGIATAN: GaleriItem[] = [
  {
    id: 1,
    caption: "Bersih-bersih rumput & saluran pinggir jalan blok",
    kategori: "Gotong Royong",
    gambar: "/warga/gotongroyong1.webp",
  },
  {
    id: 2,
    caption: "Kerja bakti menyapu & merapikan selokan lingkungan",
    kategori: "Gotong Royong",
    gambar: "/warga/gotongroyong2.webp",
  },
  {
    id: 3,
    caption: "Suasana warga & anak-anak di jalan lingkungan RT 05",
    kategori: "Kebersamaan",
    gambar: "/warga/gotongroyong3.webp",
  },
  {
    id: 4,
    caption: "Pengerukan saluran air agar drainase tetap lancar",
    kategori: "Kerja Bakti",
    gambar: "/warga/gotongroyong4.webp",
  },
];

export default function GaleriSection() {
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);
  const [count, setCount] = useState(GALERI_KEGIATAN.length);
  const [autoplayPlugin] = useState(() =>
    Autoplay({
      delay: 4500,
      stopOnInteraction: false,
      stopOnMouseEnter: true,
    })
  );

  useEffect(() => {
    if (!api) return;

    const syncState = () => {
      setCount(api.scrollSnapList().length);
      setCurrent(api.selectedScrollSnap());
    };

    syncState();
    api.on("reInit", syncState);
    api.on("select", syncState);

    return () => {
      api.off("reInit", syncState);
      api.off("select", syncState);
    };
  }, [api]);

  return (
    <section id="galeri" className="max-w-6xl mx-auto px-4 sm:px-6">
      <Carousel
        setApi={setApi}
        opts={{ align: "start", loop: true }}
        plugins={[autoplayPlugin]}
        className="flex flex-col gap-5"
      >
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 border-b border-slate-200/80 pb-4">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-bold text-sky-600 uppercase tracking-wider">
              Dokumentasi &amp; Memori
            </span>
            <h2 className="text-2xl font-extrabold text-slate-900">
              Galeri Kegiatan Lingkungan
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-md">
              Momen kebersamaan dan potret gotong royong antar warga RT 05.
            </p>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <CarouselPrevious className="static translate-y-0" />
            <CarouselNext className="static translate-y-0" />
          </div>
        </div>

        <CarouselContent>
          {GALERI_KEGIATAN.map((item, index) => (
            <CarouselItem key={item.id} className="basis-full md:basis-1/2">
              <figure
                className="flex flex-col gap-2.5 select-none"
                onContextMenu={(e) => e.preventDefault()}
              >
                <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-200/90 bg-slate-200">
                  <Image
                    src={item.gambar}
                    alt={item.caption}
                    fill
                    draggable={false}
                    sizes="(max-width: 768px) 100vw, 50vw"
                    priority={index < 2}
                    className="pointer-events-none object-cover"
                  />
                </div>

                <figcaption className="flex items-baseline justify-between gap-4 px-0.5">
                  <p className="text-sm font-medium text-slate-800 leading-snug">
                    {item.caption}
                  </p>
                </figcaption>
              </figure>
            </CarouselItem>
          ))}
        </CarouselContent>

        <div className="flex items-center justify-between gap-4 pt-1">
          <div
            className="flex items-center gap-1.5"
            role="tablist"
            aria-label="Navigasi slide galeri"
          >
            {Array.from({ length: count }).map((_, index) => {
              const isActive = index === current;
              return (
                <button
                  key={index}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Tampilkan slide ${index + 1}`}
                  onClick={() => api?.scrollTo(index)}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300 cursor-pointer",
                    isActive
                      ? "w-6 bg-sky-500"
                      : "w-1.5 bg-slate-300 hover:bg-slate-400"
                  )}
                />
              );
            })}
          </div>

          <span className="text-xs font-medium text-slate-400 tabular-nums">
            {String(current + 1).padStart(2, "0")} /{" "}
            {String(count).padStart(2, "0")}
          </span>
        </div>
      </Carousel>
    </section>
  );
}
