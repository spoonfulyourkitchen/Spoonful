"use client";

import Link from "next/link";
import { BrandMark } from "@/components/Logo3D";
import { LanguageSelector } from "@/components/LanguageSelector";
import { useLanguage } from "@/lib/language-context";
import { APK_URL } from "@/lib/spoonful-data";

export function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="border-t border-line bg-cream">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-10 w-10 shrink-0" />
            <span className="font-serif text-2xl text-ink">spoonful</span>
          </div>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
            {t.footer.about}
          </p>
          <div className="mt-4">
            <LanguageSelector />
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-terra">
            {t.footer.product}
          </p>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li>
              <Link href="/#features" data-magnetic
              data-magnetic-strength="0.35"
              data-magnetic-radius="60"
              data-magnetic-max="10"
              className="inline-block hover:text-terra transition">
                {t.nav.features}
              </Link>
            </li>
            <li>
              <Link
                href="/about"
                data-magnetic
                data-magnetic-strength="0.35"
                data-magnetic-radius="60"
                data-magnetic-max="10"
                className="inline-block hover:text-terra transition"
              >
                All features
              </Link>
            </li>
            <li>
              <Link href="/#waitlist" data-magnetic
              data-magnetic-strength="0.35"
              data-magnetic-radius="60"
              data-magnetic-max="10"
              className="inline-block hover:text-terra transition">
                {t.nav.waitlist}
              </Link>
            </li>
            <li>
              <Link
                href="/#phone-stage"
                data-magnetic
              data-magnetic-strength="0.35"
              data-magnetic-radius="60"
              data-magnetic-max="10"
              className="inline-block hover:text-terra transition"
              >
                {t.nav.app}
              </Link>
            </li>
            <li>
              <a
                href={APK_URL}
                target="_blank"
                rel="noreferrer"
                data-magnetic
              data-magnetic-strength="0.35"
              data-magnetic-radius="60"
              data-magnetic-max="10"
              className="inline-block hover:text-terra transition"
              >
                {t.nav.getApp}
              </a>
            </li>
          </ul>
        </div>

        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-terra">
            {t.footer.legal}
          </p>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li>
              <Link href="/privacy" data-magnetic
              data-magnetic-strength="0.35"
              data-magnetic-radius="60"
              data-magnetic-max="10"
              className="inline-block hover:text-terra transition">
                {t.footer.privacy}
              </Link>
            </li>
            <li>
              <Link href="/cookies" data-magnetic
              data-magnetic-strength="0.35"
              data-magnetic-radius="60"
              data-magnetic-max="10"
              className="inline-block hover:text-terra transition">
                {t.footer.cookies}
              </Link>
            </li>
            <li>
              <Link href="/terms" data-magnetic
              data-magnetic-strength="0.35"
              data-magnetic-radius="60"
              data-magnetic-max="10"
              className="inline-block hover:text-terra transition">
                {t.footer.terms}
              </Link>
            </li>
            <li>
              <Link href="/imprint" data-magnetic
              data-magnetic-strength="0.35"
              data-magnetic-radius="60"
              data-magnetic-max="10"
              className="inline-block hover:text-terra transition">
                {t.footer.imprint}
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted">
          <p>© {new Date().getFullYear()} Spoonful. {t.footer.rights}</p>
          <p>{t.footer.versionInfo}</p>
        </div>
      </div>
    </footer>
  );
}
