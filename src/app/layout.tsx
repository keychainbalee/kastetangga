import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Fraunces, Geist } from "next/font/google";
import { cn } from "@/lib/utils";
import logoIcon from "./logoputihbgn.png";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.pancaguyub.web.id"),
  title: "PancaGuyub - Sistem Transparansi Kas RT 05",
  description:
    "Pancaguyub — Portal transparansi kas dan informasi lingkungan RT 05 / RW 17",
  icons: {
    icon: [
      {
        url: logoIcon.src,
        type: "image/png",
        sizes: `${logoIcon.width}x${logoIcon.height}`,
      },
    ],
    apple: [
      {
        url: logoIcon.src,
        type: "image/png",
        sizes: `${logoIcon.width}x${logoIcon.height}`,
      },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={cn("h-full", "font-sans", geist.variable, fraunces.variable)}
    >
      <body className="min-h-full flex flex-col bg-background text-slate-800 antialiased font-sans">
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
