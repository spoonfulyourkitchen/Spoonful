"use client";

import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Magnet, MousePointer2, RotateCcw, Sparkles, X } from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import { useMagneticField } from "@/components/MagneticProvider";

const STORAGE_KEY = "spoonful-magnetic-tutorial";
const CHANGE_EVENT = "spoonful-magnetic-tutorial-change";

function subscribeToTutorialFlag(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function tutorialSeenSnapshot() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return true;
  }
}

function tutorialSeenServerSnapshot() {
  return true;
}

export function MagneticTutorial() {
  const { t, isRtl } = useLanguage();
  const { status, detected, enable } = useMagneticField();
  const [open, setOpen] = useState(false);
  const seen = useSyncExternalStore(
    subscribeToTutorialFlag,
    tutorialSeenSnapshot,
    tutorialSeenServerSnapshot,
  );

  useEffect(() => {
    if (seen) return;
    const timer = window.setTimeout(() => setOpen(true), 1400);
    return () => window.clearTimeout(timer);
  }, [seen]);

  const close = useCallback(() => {
    setOpen(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  const statusText = detected
    ? t.magnetic.statusDetected
    : status === "checking"
      ? t.magnetic.statusChecking
      : status === "listening"
        ? t.magnetic.statusSensor
        : status === "unsupported"
          ? t.magnetic.statusNoSensor
          : t.magnetic.statusDenied;

  const tone = detected
    ? "border-easy/40 bg-easy-bg text-easy"
    : status === "listening"
      ? "border-line bg-cream text-muted"
      : status === "unsupported"
        ? "border-line bg-cream text-muted"
        : "border-terra/30 bg-terra-soft text-terra-dark";

  return (
    <>
      {seen && !open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          data-magnetic
          data-magnetic-strength="0.4"
          data-magnetic-radius="70"
          data-magnetic-max="12"
          className="fixed bottom-4 end-4 z-40 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink shadow-[0_10px_28px_rgba(60,30,10,0.16)] transition hover:border-terra hover:text-terra md:bottom-6 md:end-6"
        >
          <span className="relative flex h-2 w-2">
            {detected && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-easy opacity-75" />
            )}
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                detected
                  ? "bg-easy"
                  : status === "listening"
                    ? "bg-terra"
                    : "bg-cream-3"
              }`}
            />
          </span>
          <Sparkles className="h-4 w-4 text-terra" />
          <span>{t.magnetic.reopen}</span>
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center p-3 md:items-center md:p-6">
          <button
            type="button"
            aria-label={t.magnetic.close}
            onClick={close}
            className="magnetic-backdrop-enter absolute inset-0 cursor-default bg-ink/45"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="magnetic-tutorial-title"
            className="magnetic-modal-enter solid-card relative max-h-[90vh] w-full max-w-lg overflow-y-auto p-6 shadow-[0_24px_60px_rgba(42,28,18,0.28)] md:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-terra-soft text-terra">
                  <Magnet className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.18em] text-terra uppercase">
                    {t.magnetic.badge}
                  </p>
                  <h2
                    id="magnetic-tutorial-title"
                    className="font-serif text-2xl leading-tight text-ink"
                  >
                    {t.magnetic.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label={t.magnetic.close}
                data-magnetic
                data-magnetic-strength="0.5"
                data-magnetic-radius="50"
                data-magnetic-max="9"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-cream text-ink transition hover:border-terra"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-muted">
              {t.magnetic.intro}
            </p>

            <p
              role="status"
              aria-live="polite"
              className={`mt-4 flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${tone}`}
            >
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  detected
                    ? "bg-easy animate-pulse"
                    : status === "listening"
                      ? "bg-terra"
                      : "bg-cream-3"
                }`}
              />
              <span>{statusText}</span>
            </p>

            <ul className="mt-4 space-y-2.5">
              <Step
                icon={<Magnet className="h-4 w-4" />}
                title={t.magnetic.step1Title}
                text={t.magnetic.step1Text}
              />
              <Step
                icon={<MousePointer2 className="h-4 w-4" />}
                title={t.magnetic.step2Title}
                text={t.magnetic.step2Text}
              />
              <Step
                icon={<RotateCcw className="h-4 w-4" />}
                title={t.magnetic.step3Title}
                text={t.magnetic.step3Text}
              />
            </ul>

            <p className="mt-4 text-xs leading-relaxed text-muted">
              {t.magnetic.note}
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              {status !== "unsupported" && (
                <button
                  type="button"
                  onClick={enable}
                  data-magnetic
                  data-magnetic-strength="0.4"
                  data-magnetic-radius="70"
                  data-magnetic-max="12"
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition hover:border-terra"
                >
                  <Magnet className="h-4 w-4 text-terra" />
                  <span>{t.magnetic.demo}</span>
                </button>
              )}
              <button
                type="button"
                onClick={close}
                data-magnetic
                data-magnetic-strength="0.4"
                data-magnetic-radius="70"
                data-magnetic-max="12"
                className="inline-flex items-center gap-2 rounded-full bg-terra px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-terra-dark active:scale-95"
              >
                <span>{t.magnetic.cta}</span>
                <svg
                  className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Step({
  icon,
  title,
  text,
}: {
  icon: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <li className="flex gap-3 rounded-2xl bg-cream/70 px-3.5 py-3">
      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface text-terra">
        {icon}
      </span>
      <span className="text-sm leading-relaxed">
        <span className="block font-medium text-ink">{title}</span>
        <span className="block text-muted">{text}</span>
      </span>
    </li>
  );
}

export default MagneticTutorial;
