"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Check, Users, Loader2 } from "lucide-react";
import { formatNumber } from "@/lib/interpolate";
import { useLanguage } from "@/lib/language-context";
import {
  WAITLIST_ENABLED,
  addWaitlistClick,
  hasJoinedWaitlistLocally,
  readWaitlistCount,
  rememberWaitlistJoin,
} from "@/lib/waitlist";

function subscribeToWaitlistFlag(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function serverJoinedSnapshot() {
  return false;
}
export function WaitlistSection() {
  const { t, lang } = useLanguage();

  const joinedLocally = useSyncExternalStore(
    subscribeToWaitlistFlag,
    hasJoinedWaitlistLocally,
    serverJoinedSnapshot,
  );
  const [joinedNow, setJoinedNow] = useState(false);
  const joined = joinedLocally || joinedNow;

  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let active = true;
    readWaitlistCount().then((value) => {
      if (!active) return;
      if (value === null) setOffline(true);
      else setCount(value);
    });
    return () => {
      active = false;
    };
  }, []);

  const join = useCallback(async () => {
    if (busy || joined) return;
    setBusy(true);
    setFailed(false);
    try {
      if (!WAITLIST_ENABLED) {
        setJoinedNow(true);
        rememberWaitlistJoin();
        return;
      }
      const value = await addWaitlistClick();
      if (value === null) {
        setFailed(true);
        setOffline(true);
        return;
      }
      setCount(value);
      setJoinedNow(true);
      rememberWaitlistJoin();
    } finally {
      setBusy(false);
    }
  }, [busy, joined]);

  const status = joined
    ? t.waitlistSection.joined
    : offline
      ? t.waitlistSection.offline
      : t.waitlistSection.note;

  const TARGET = 10000;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const progress = count ? Math.min(count / TARGET, 1) : 0;
  const offset = circumference * (1 - progress);

  return (
    <section
      id="waitlist"
      className="border-t border-line bg-cream-2/40 py-16 scroll-mt-24 reveal"
    >
      <div className="mx-auto max-w-3xl px-4 text-center">
        <p className="text-xs font-semibold tracking-[0.18em] text-terra">
          {t.waitlistSection.eyebrow}
        </p>
        <h2 className="mt-2 font-serif text-3xl leading-tight text-ink md:text-5xl">
          {t.waitlistSection.title}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-base text-muted">
          {t.waitlistSection.desc}
        </p>

        <div className="solid-card mt-8 p-6 md:p-8 reveal reveal-delay-1">
          <div className="relative mx-auto mb-6" style={{ width: "140px", height: "140px" }}>
            <svg className="progress-ring" width="140" height="140">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#e4d6c6"
                strokeWidth="8"
              />
              <circle
                className="progress-ring-circle"
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#c05621"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
                style={{ transition: "stroke-dashoffset 0.8s cubic-bezier(0.22, 1, 0.36, 1)" }}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center">
                <div className="font-serif text-4xl md:text-5xl text-ink stat-count">
                  {count === null ? "—" : formatNumber(count, lang)}
                </div>
                <div className="text-xs text-muted mt-1">
                  von {formatNumber(TARGET, lang)}
                </div>
              </div>
            </div>
          </div>

          <div
            className="flex flex-wrap items-end justify-center gap-x-3 gap-y-1"
            aria-live="polite"
          >
            <span className="pb-1 text-base font-medium text-muted md:text-lg">
              {t.waitlistSection.countLabel}
            </span>
          </div>

          <p className="mt-3 text-sm text-muted">{status}</p>

          <button
            type="button"
            onClick={join}
            disabled={busy || joined}
            data-magnetic
            data-magnetic-strength="0.45"
            data-magnetic-radius="90"
            data-magnetic-max="16"
            className={`mt-6 inline-flex items-center gap-2 rounded-full px-7 py-3 text-base font-medium shadow-sm transition active:scale-95 ${
              joined
                ? "cursor-default bg-terra-soft text-terra"
                : "bg-terra text-white hover:bg-terra-dark"
            } disabled:opacity-80`}
          >
            {busy && !joined ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : joined ? (
              <Check className="h-5 w-5" />
            ) : (
              <Users className="h-5 w-5" />
            )}
            <span>
              {joined
                ? t.waitlistSection.joined
                : busy
                  ? t.waitlistSection.joining
                  : t.waitlistSection.join}
            </span>
          </button>

          {failed && (
            <p role="alert" className="mt-3 text-sm font-medium text-terra-dark">
              {t.waitlistSection.errorText}
            </p>
          )}

          {!joined && count && count > 0 && (
            <p className="mt-4 text-xs text-muted flex items-center justify-center gap-1">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-easy animate-pulse" />
              Letzter Beitritt: gerade eben
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export default WaitlistSection;
