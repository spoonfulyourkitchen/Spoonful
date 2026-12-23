"use client";

import { useLanguage } from "@/lib/language-context";
import { usePhone } from "@/lib/phone-context";
import { SCREEN_IDS } from "@/lib/screens";
import { ArrowRight } from "lucide-react";
import {
  BookOpen,
  ChefHat,
  Brain,
  Heart,
  ShoppingCart,
  LineChart,
  List,
  Users,
  Home,
  WifiOff,
} from "lucide-react";

const screenIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  home: Home,
  library: BookOpen,
  kitchen: ChefHat,
  ai: Brain,
  saved: Heart,
  tracker: LineChart,
  shopping: ShoppingCart,
  community: Users,
  household: List,
};

export function Features() {
  const { showScreen, screen } = usePhone();
  const { t, isRtl } = useLanguage();

  return (
    <section id="features" className="mx-auto max-w-6xl px-4 py-16">
      <div className="reveal">
        <p className="text-xs font-semibold tracking-[0.16em] text-terra">
          {t.featuresSection.eyebrow}
        </p>
        <h2 className="mt-2 max-w-2xl font-serif text-3xl leading-tight text-ink md:text-5xl">
          {t.featuresSection.title}
        </h2>
        <p className="mt-3 max-w-2xl text-base text-muted">
          {t.featuresSection.desc}
        </p>
      </div>

      <div className="mt-12 grid gap-5">
        {SCREEN_IDS.map((id, i) => {
          const item = t.screens[id];
          if (!item) return null;
          const active = screen === id;
          const Icon = screenIcons[id] || Home;
          return (
            <article
              key={id}
              data-magnetic
              data-magnetic-strength="0.18"
              data-magnetic-radius="120"
              data-magnetic-max="16"
              className={`solid-card p-6 md:p-8 transition-all duration-300 group ${
                active ? "border-terra ring-2 ring-terra/20" : "hover:border-terra hover:shadow-xl hover:-translate-y-1"
              } reveal ${active ? "" : "reveal-delay-" + ((i % 6) + 1)}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="feature-icon">
                    <Icon className="h-6 w-6" />
                  </div>
                  <p className="text-xs font-semibold tracking-[0.14em] text-terra">
                    {String(i + 1).padStart(2, "0")} · {item.eyebrow.toUpperCase()}
                  </p>
                </div>
                {active && (
                  <span className="rounded-full bg-terra-soft px-3 py-0.5 text-xs font-medium text-terra">
                    Aktiv im Simulator
                  </span>
                )}
              </div>
              <h3 className="mt-2 font-serif text-2xl md:text-3xl text-ink">
                {item.kicker}
              </h3>
              <p className="mt-3 max-w-3xl text-base leading-relaxed text-muted">
                {item.description}
              </p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {item.points.map((p) => (
                  <li key={p} className="chip">
                    {p}
                  </li>
                ))}
              </ul>

              <div className="mt-6 pt-2">
                <button
                  type="button"
                  onClick={() => showScreen(id)}
                  className="btn-primary w-full sm:w-auto"
                >
                  <span>{t.phone.showOnPhone(item.title)}</span>
                  <ArrowRight
                    className={`h-4 w-4 transition-transform ${isRtl ? "rotate-180" : ""} group-hover:translate-x-1`}
                  />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
