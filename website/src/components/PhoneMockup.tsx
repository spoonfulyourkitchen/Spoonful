"use client";

import { useEffect, useRef } from "react";
import { AppScreen } from "@/components/AppScreens";
import { IconArrowLeft, IconArrowRight } from "@/components/Icons";
import { useLanguage } from "@/lib/language-context";
import { usePhone } from "@/lib/phone-context";
import { SCREEN_IDS } from "@/lib/screens";

export function PhoneMockup() {
  const { index, screen, goNext, goPrev, setScreen } = usePhone();
  const { t } = useLanguage();
  const startX = useRef<number | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const stage = document.getElementById("phone-stage");
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const inView = rect.top < window.innerHeight && rect.bottom > 0;
      if (!inView) return;
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev]);

  const currentMeta = t.screens[screen] ?? t.screens.home;

  return (
    <div id="phone-stage" className="relative mx-auto w-fit scroll-mt-24">
      <button
        type="button"
        aria-label={t.phone.prev}
        onClick={goPrev}
        data-magnetic
        data-magnetic-strength="0.4"
        data-magnetic-radius="70"
        data-magnetic-max="12"
        className="absolute top-1/2 left-[-16px] z-20 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-ink shadow-[0_8px_24px_rgba(60,30,10,0.14)] transition hover:scale-105 active:scale-95 md:left-[-56px]"
      >
        <IconArrowLeft size={22} className="text-terra" />
      </button>
      <button
        type="button"
        aria-label={t.phone.next}
        onClick={goNext}
        data-magnetic
        data-magnetic-strength="0.4"
        data-magnetic-radius="70"
        data-magnetic-max="12"
        className="absolute top-1/2 right-[-16px] z-20 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-ink shadow-[0_8px_24px_rgba(60,30,10,0.14)] transition hover:scale-105 active:scale-95 md:right-[-56px]"
      >
        <IconArrowRight size={22} className="text-terra" />
      </button>

      <div
        className="phone-shell screen-glow cursor-ew-resize"
        onPointerDown={(e) => {
          startX.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (startX.current == null) return;
          const dx = e.clientX - startX.current;
          startX.current = null;
          if (dx > 35) goPrev();
          if (dx < -35) goNext();
        }}
      >
        <div className="phone-screen">
          <div
            className="phone-track"
            style={{ transform: `translateX(-${index * 100}%)` }}
          >
            {SCREEN_IDS.map((id) => (
              <div key={id} className="phone-slide">
                <AppScreen id={id} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 text-center">
        <p className="font-serif text-xl text-ink font-medium">
          {currentMeta.title}
        </p>
        <p className="text-xs text-muted">
          {currentMeta.eyebrow} · {t.phone.screenOf(index + 1, SCREEN_IDS.length)}
        </p>
        <div className="mt-3 flex justify-center gap-1.5">
          {SCREEN_IDS.map((id, i) => (
            <button
              key={id}
              type="button"
              aria-label={t.screens[id]?.title || id}
              onClick={() => setScreen(id)}
              data-magnetic
              data-magnetic-strength="0.5"
              data-magnetic-radius="36"
              data-magnetic-max="7"
              className={`h-2 rounded-full transition-all ${i === index ? "w-7 bg-terra" : "w-2 bg-cream-3 hover:bg-cream-2"}`}
            />
          ))}
        </div>
      </div>

      <p className="mt-4 text-center text-xs text-muted">
        ← → Tasten zum Navigieren
      </p>
    </div>
  );
}
