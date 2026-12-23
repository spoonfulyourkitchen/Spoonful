"use client";

import { useEffect, useRef, useState } from "react";
import { LANGUAGES, type LanguageCode } from "@/lib/i18n";
import { useLanguage } from "@/lib/language-context";
import { Globe, Check, ChevronDown } from "lucide-react";

export function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { lang, info, setLang } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative inline-block text-start">
      <button
        type="button"
        aria-label="Select language"
        onClick={() => setOpen((prev) => !prev)}
        data-magnetic
        data-magnetic-strength="0.4"
        data-magnetic-radius="60"
        data-magnetic-max="10"
        className={`inline-flex items-center gap-1.5 rounded-full border border-line bg-surface transition hover:border-terra ${
          compact ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-xs font-medium"
        } text-ink`}
      >
        <Globe className="h-3.5 w-3.5 text-terra" />
        <span>{info.flag}</span>
        <span className="font-medium">{info.code.toUpperCase()}</span>
        <ChevronDown className="h-3 w-3 text-muted" />
      </button>

      {open && (
        <div className="absolute end-0 z-50 mt-1.5 w-48 rounded-2xl border border-line bg-surface p-1.5 shadow-[0_12px_32px_rgba(42,28,18,0.14)]">
          <div className="max-h-72 overflow-y-auto">
            {LANGUAGES.map((item) => {
              const active = item.code === lang;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    setLang(item.code as LanguageCode);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition ${
                    active
                      ? "bg-terra-soft font-semibold text-terra"
                      : "text-ink hover:bg-cream"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span>{item.flag}</span>
                    <span>{item.nativeName}</span>
                    <span className="text-[10px] text-muted">
                      ({item.code.toUpperCase()})
                    </span>
                  </span>
                  {active && <Check className="h-3.5 w-3.5 text-terra" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
