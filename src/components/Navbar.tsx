"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

interface NavbarUser {
  id: number;
  username: string;
  nama: string;
  role: "admin" | "user";
}

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const [sessionUser, setSessionUser] = useState<NavbarUser | null>(null);
  const hasFetchedRef = useRef(false);
  const pathname = usePathname();
  const isAdminRoute = pathname.startsWith("/admin");

  useEffect(() => {
    let active = true;

    const loadAuthStatus = () => {
      fetch("/api/auth/me", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : { user: null }))
        .then((data: { user?: NavbarUser | null }) => {
          if (active) {
            hasFetchedRef.current = true;
            setSessionUser(data.user ?? null);
          }
        })
        .catch(() => {
          if (active) setSessionUser(null);
        });
    };

    if (!isAdminRoute && !hasFetchedRef.current) {
      loadAuthStatus();
    }

    window.addEventListener("pancaguyub-auth-changed", loadAuthStatus);

    return () => {
      active = false;
      window.removeEventListener("pancaguyub-auth-changed", loadAuthStatus);
    };
  }, [isAdminRoute]);

  if (isAdminRoute) {
    return null;
  }

  const navLinks = [
    { name: "Beranda", href: "/" },
    { name: "Transparansi Kas", href: "/kas" },
    { name: "Tentang RT", href: "/tentang" },
  ];

  const authLink =
    sessionUser?.role === "admin"
      ? { name: "Dashboard", href: "/admin" }
      : sessionUser?.role === "user"
        ? { name: `Akun (${sessionUser.username})`, href: "/login" }
        : { name: "Login", href: "/login" };

  return (
    <header className="sticky top-0 z-50 bg-sky-500 text-white shadow-sm border-b border-sky-400">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Logo & Wordmark PancaGuyub */}
        {/* Logo & Wordmark PancaGuyub */}
        <Link
          href="/"
          aria-label="PancaGuyub 05 - Beranda"
          className="inline-flex items-center gap-2 select-none transition-opacity duration-200 hover:opacity-90"
        >
          <Image
            src="/logoputihbgn.svg"
            alt=""
            width={40}
            height={40}
            unoptimized
            priority
            className="h-7 w-7 sm:h-8 sm:w-8 shrink-0 object-contain"
          />
          <span className="font-brand font-bold text-[22px] sm:text-2xl leading-none tracking-tight text-white">
            PancaGuyub
          </span>
        </Link>

        {/* Menu Desktop (Layar Tablet & Laptop) */}
        <nav className="hidden md:flex items-center gap-2">
          {navLinks.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? "bg-white text-sky-600 font-bold shadow-xs"
                    : "text-sky-100 hover:text-white hover:bg-sky-600/70"
                }`}
              >
                {link.name}
              </Link>
            );
          })}
          <Link
            href={authLink.href}
            className={`ml-1 px-3.5 py-1.5 rounded-lg text-sm font-semibold border transition-all duration-200 ${
              pathname === authLink.href
                ? "bg-white text-sky-700 border-white shadow-xs"
                : "bg-sky-600 text-white border-sky-400 hover:bg-sky-700"
            }`}
          >
            {authLink.name}
          </Link>
        </nav>

        {/* Tombol Hamburger */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          aria-label="Toggle Menu"
          className="md:hidden p-2 rounded-lg bg-sky-600/80 hover:bg-sky-600 text-white focus:outline-hidden"
        >
          {isOpen ? (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>
      </div>

      {/* Menu Dropdown HP (Melayang di atas halaman, warna sama dengan navbar) */}
      {isOpen && (
        <div className="md:hidden absolute top-full left-0 w-full bg-sky-500 border-b border-sky-400 shadow-xl px-4 py-3 space-y-1.5 animate-slide-down">
          {navLinks.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setIsOpen(false)}
                className={`block px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? "bg-white text-sky-600 font-bold shadow-xs"
                    : "text-sky-100 hover:bg-sky-600/70 hover:text-white"
                }`}
              >
                {link.name}
              </Link>
            );
          })}
          <Link
            href={authLink.href}
            onClick={() => setIsOpen(false)}
            className={`block px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
              pathname === authLink.href
                ? "bg-white text-sky-700 font-bold shadow-xs"
                : "bg-sky-600 text-white hover:bg-sky-700"
            }`}
          >
            {authLink.name}
          </Link>
        </div>
      )}
    </header>
  );
}