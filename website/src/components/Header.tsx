"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { BrandMark } from "@/components/Logo3D";
import { LanguageSelector } from "@/components/LanguageSelector";
import { useLanguage } from "@/lib/language-context";
import { APK_URL } from "@/lib/spoonful-data";
import { Menu, X } from "lucide-react";

export function Header() {
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(true);
  const [lastScrollY, setLastScrollY] = useState(0);
  const { t } = useLanguage();

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (currentScrollY <= 0) {
        setVisible(true);
        setLastScrollY(currentScrollY);
        return;
      }
      if (currentScrollY > lastScrollY) {
        setVisible(false);
      } else {
        setVisible(true);
      }
      setLastScrollY(currentScrollY);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [lastScrollY]);

  const links = [
    { href: "/#phone-stage", label: t.nav.app },
    { href: "/#features", label: t.nav.features },
    { href: "/about", label: "All features" },
    { href: "/#waitlist", label: t.nav.waitlist },
    { href: "/privacy", label: t.nav.privacy },
  ];

  return (
    <header
      className={`sticky top-0 z-40 border-b border-line bg-cream/95 backdrop-blur-none transition-transform duration-300 ease-out ${
        visible ? "translate-y-0" : "-translate-y-full"
      }`}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark className="h-10 w-10 shrink-0" />
          <span className="font-serif text-[28px] leading-none tracking-tight text-ink">
            spoonful
          </span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm text-muted md:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              data-magnetic
              data-magnetic-strength="0.45"
              data-magnetic-radius="70"
              data-magnetic-max="10"
              className="transition hover:text-ink"
            >
              {l.label}
            </Link>
          ))}
          <LanguageSelector />
          <a
            href="/app/"
            data-magnetic
            data-magnetic-strength="0.45"
            data-magnetic-radius="70"
            data-magnetic-max="10"
            className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition hover:border-terra hover:text-terra active:scale-95"
          >
            {t.nav.getWebApp}
          </a>
          <a
            href={APK_URL}
            target="_blank"
            rel="noreferrer"
            data-magnetic
            data-magnetic-strength="0.5"
            data-magnetic-radius="80"
            data-magnetic-max="14"
            className="rounded-full bg-terra px-5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-terra-dark active:scale-95"
          >
            {t.nav.getApp}
          </a>
        </nav>

        <div className="flex items-center gap-2 md:hidden">
          <LanguageSelector compact />
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-xl border border-line bg-surface text-ink"
            data-magnetic
            data-magnetic-strength="0.5"
            data-magnetic-radius="60"
            data-magnetic-max="10"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-line bg-cream px-4 py-4 md:hidden">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="block py-2 text-base text-ink"
              data-magnetic
              data-magnetic-strength="0.35"
              data-magnetic-radius="60"
              data-magnetic-max="12"
              onClick={() => setOpen(false)}
            >
              {l.label}
            </Link>
          ))}
          <a
            href={APK_URL}
            target="_blank"
            rel="noreferrer"
            onClick={() => setOpen(false)}
            className="mt-3 block rounded-full bg-terra px-4 py-2.5 text-center text-sm font-medium text-white"
          >
            {t.nav.getApp}
          </a>
          <a
            href="/app/"
            onClick={() => setOpen(false)}
            className="mt-2 block rounded-full border border-line bg-surface px-4 py-2.5 text-center text-sm font-medium text-ink"
          >
            {t.nav.getWebApp}
          </a>
        </div>
      )}
    </header>
  );
}
