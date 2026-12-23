"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/language-context";

type Prefs = { analytics: boolean; preferences: boolean };

const STORAGE_KEY = "spoonful-cookie-consent";

export function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>({
    analytics: false,
    preferences: true,
  });
  const { t } = useLanguage();

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  function save(next: Prefs) {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...next, necessary: true, at: Date.now() }),
      );
    } catch {
    }
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 p-3 md:p-6 cookie-banner-enter">
      <div className="mx-auto max-w-3xl rounded-[24px] border border-line bg-surface p-5 shadow-[0_20px_50px_rgba(42,28,18,0.18)] md:p-6">
        <p className="font-serif text-xl font-medium text-ink">
          {t.cookies.title}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {t.cookies.text}{" "}
          <Link href="/cookies" className="link-underline font-medium">
            {t.cookies.policyLink}
          </Link>{" "}
          &{" "}
          <Link href="/privacy" className="link-underline font-medium">
            {t.cookies.privacyLink}
          </Link>
          .
        </p>

        {open && (
          <div className="mt-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between rounded-xl border border-line bg-cream px-3.5 py-2.5">
              <span className="font-medium text-ink">{t.cookies.necessary}</span>
              <span className="text-xs text-muted font-medium">
                {t.cookies.necessaryAlways}
              </span>
            </div>
            <label className="flex items-center justify-between rounded-xl border border-line bg-cream px-3.5 py-2.5 cursor-pointer transition hover:border-terra">
              <span className="font-medium text-ink">
                {t.cookies.preferences}
              </span>
              <input
                type="checkbox"
                className="accent-terra h-4 w-4"
                checked={prefs.preferences}
                onChange={(e) =>
                  setPrefs((p) => ({ ...p, preferences: e.target.checked }))
                }
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-line bg-cream px-3.5 py-2.5 cursor-pointer transition hover:border-terra">
              <span className="font-medium text-ink">
                {t.cookies.analytics}
              </span>
              <input
                type="checkbox"
                className="accent-terra h-4 w-4"
                checked={prefs.analytics}
                onChange={(e) =>
                  setPrefs((p) => ({ ...p, analytics: e.target.checked }))
                }
              />
            </label>
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => save({ analytics: true, preferences: true })}
            data-magnetic
            data-magnetic-strength="0.4"
            data-magnetic-radius="60"
            data-magnetic-max="11"
            className="btn-primary text-sm px-5 py-2"
          >
            {t.cookies.acceptAll}
          </button>
          <button
            type="button"
            onClick={() => save({ analytics: false, preferences: false })}
            data-magnetic
            data-magnetic-strength="0.4"
            data-magnetic-radius="60"
            data-magnetic-max="11"
            className="btn-secondary text-sm px-4 py-2"
          >
            {t.cookies.necessaryOnly}
          </button>
          <button
            type="button"
            onClick={() => (open ? save(prefs) : setOpen(true))}
            data-magnetic
            data-magnetic-strength="0.4"
            data-magnetic-radius="60"
            data-magnetic-max="11"
            className="btn-ghost"
          >
            {open ? t.cookies.saveChoices : t.cookies.customize}
          </button>
        </div>
      </div>
    </div>
  );
}
