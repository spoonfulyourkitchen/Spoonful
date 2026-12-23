"use client";

import { Download, Smartphone } from "lucide-react";
import { Features } from "@/components/Features";
import Logo3D from "@/components/Logo3D";
import { PhoneMockup } from "@/components/PhoneMockup";
import { WaitlistSection } from "@/components/WaitlistSection";
import { useLanguage } from "@/lib/language-context";
import { PhoneProvider } from "@/lib/phone-context";
import { APK_URL } from "@/lib/spoonful-data";

export function HomeView() {
  const { t } = useLanguage();

  return (
    <PhoneProvider>
      <section className="relative overflow-hidden">
        <div className="mx-auto max-w-6xl px-4 pb-16 pt-10 md:pb-24 md:pt-14">
          <div className="grid items-center gap-10 md:grid-cols-2 md:gap-8">
            <div className="order-2 md:order-1">
              <p className="text-xs font-semibold tracking-[0.2em] text-terra uppercase">
                {t.hero.tagline}
              </p>
              <h1 className="mt-3 font-serif text-4xl leading-[1.08] text-ink md:text-6xl">
                {t.hero.title}
              </h1>
              <p className="mt-4 max-w-lg text-lg leading-relaxed text-muted">
                {t.hero.desc}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href={APK_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-terra px-6 py-3 text-base font-medium text-white shadow-sm transition hover:bg-terra-dark active:scale-95"
                  data-magnetic
                  data-magnetic-strength="0.45"
                  data-magnetic-radius="90"
                  data-magnetic-max="16"
                >
                  <Download className="h-5 w-5" />
                  <span>{t.hero.downloadApk}</span>
                </a>
                <a
                  href="#phone-stage"
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-3 text-sm font-medium text-ink transition hover:border-terra"
                  data-magnetic
                  data-magnetic-strength="0.45"
                  data-magnetic-radius="80"
                  data-magnetic-max="14"
                >
                  <Smartphone className="h-4 w-4 text-terra" />
                  <span>{t.hero.viewApp}</span>
                </a>
              </div>
              <p className="mt-4 text-sm text-muted">{t.footer.versionInfo}</p>
            </div>

            <div className="order-1 flex flex-col items-center justify-center md:order-2">
              <div className="h-[280px] w-full max-w-[420px] md:h-[440px]">
                <Logo3D className="h-full w-full" />
              </div>
              <p className="mt-1 text-xs text-muted flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-full bg-terra" />
                {t.hero.dragHint}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-cream-2/40 py-16">
        <div className="mx-auto max-w-6xl px-4">
          <p className="text-center text-xs font-semibold tracking-[0.18em] text-terra">
            {t.phone.eyebrow}
          </p>
          <h2 className="mt-2 text-center font-serif text-3xl md:text-5xl text-ink">
            {t.phone.title}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-base text-muted">
            {t.phone.desc}
          </p>
          <div className="mt-10 flex justify-center">
            <PhoneMockup />
          </div>
        </div>
      </section>

      <Features />

      <WaitlistSection />
    </PhoneProvider>
  );
}
