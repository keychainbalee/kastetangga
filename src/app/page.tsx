import HeroSection from "@/components/home/HeroSection";
import GaleriSection from "@/components/home/GaleriSection";
import KegiatanSection from "@/components/home/KegiatanSection";
import InventarisSection from "@/components/home/InventarisSection";
import TataTertibSection from "@/components/home/TataTertibSection";

export default function HomePage() {
  return (
    <div className="space-y-10 sm:space-y-14 pb-12 sm:pb-16 animate-fade-in">
      <HeroSection />
      <GaleriSection />
      <KegiatanSection />
      <InventarisSection />
      <TataTertibSection />
    </div>
  );
}