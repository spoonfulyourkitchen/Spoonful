import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { applyTheme, getThemeId, themeById } from '../theme';

/**
 * Fast ink-wipe theme change.
 *
 * On the web the current page is frozen as a snapshot layer on top of the
 * live app. The new theme is applied right away underneath, then the old
 * snapshot is cut away by a soft circle that grows from the tapped card.
 * Background, cards, buttons and accents therefore switch to the new theme
 * exactly when the ink front reaches them.
 *
 * On native (or with reduced motion) the theme switches cleanly in one step.
 */

const INK_MS = 680;
const FEATHER = 18;

type InkRequest = { key: number; targetId: string; x: number; y: number };

let listener: ((req: InkRequest) => void) | null = null;
let seq = 0;

/** Starts the ink wipe from a screen point. Last tap always wins. */
export function startThemeInk(themeId: string, origin: { x: number; y: number }) {
  if (getThemeId() === themeId && !listenerBusy()) {
    return;
  }
  if (!listener) {
    applyTheme(themeId);
    return;
  }
  seq += 1;
  listener({ key: seq, targetId: themeId, x: origin.x, y: origin.y });
}

function listenerBusy(): boolean {
  const doc = (globalThis as any).document;
  return !!doc?.querySelector?.('[data-spoonful-ink="1"]');
}

function readReducedMotionSync(): boolean {
  try {
    const win: any = (globalThis as any).window;
    const mq = win?.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq) return !!mq.matches;
  } catch {}
  return false;
}

export function ThemeInkHost() {
  const [req, setReq] = useState<InkRequest | null>(null);
  const [reduceMotion, setReduceMotion] = useState(readReducedMotionSync);

  useEffect(() => {
    listener = (next) => setReq(next);
    return () => {
      if (listener) listener = null;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    try {
      const win: any = (globalThis as any).window;
      const mq = win?.matchMedia?.('(prefers-reduced-motion: reduce)');
      if (mq) {
        setReduceMotion(!!mq.matches);
        const onChange = (e: any) => setReduceMotion(!!e.matches);
        if (mq.addEventListener) {
          mq.addEventListener('change', onChange);
          return () => {
            alive = false;
            mq.removeEventListener('change', onChange);
          };
        }
      }
    } catch {}
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (alive) setReduceMotion(!!on);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (on: boolean) =>
      setReduceMotion(!!on),
    );
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    if (!req) return;
    const { targetId, x, y } = req;
    const doc = (globalThis as any).document;
    const root: HTMLElement | null = doc?.getElementById ? doc.getElementById('root') : null;
    const win: any = (globalThis as any).window;

    if (reduceMotion || !root || !doc?.body || !win) {
      applyTheme(targetId);
      return;
    }

    const oldBg = themeById(getThemeId()).bodyBg;
    let clone: HTMLElement;
    try {
      clone = root.cloneNode(true) as HTMLElement;
    } catch {
      applyTheme(targetId);
      return;
    }

    // Keep the clone's #root id and flex rules so the frozen page keeps its
    // exact layout (children would otherwise collapse to zero height).
    clone.querySelectorAll('[data-spoonful-ink]').forEach((n) => n.remove());
    clone.setAttribute('data-spoonful-ink', '1');
    clone.setAttribute('aria-hidden', 'true');
    Object.assign(clone.style, {
      position: 'fixed',
      left: '0px',
      top: '0px',
      width: '100vw',
      height: '100vh',
      maxWidth: '100vw',
      maxHeight: '100vh',
      margin: '0px',
      zIndex: '99990',
      pointerEvents: 'none',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
      background: oldBg,
    });
    doc.body.appendChild(clone);

    // Copy scroll offsets and input values only after the clone is attached:
    // a detached element cannot hold a scroll position.
    try {
      const srcAll = root.querySelectorAll('*');
      const dstAll = clone.querySelectorAll('*');
      const len = Math.min(srcAll.length, dstAll.length);
      for (let i = 0; i < len; i += 1) {
        const s = srcAll[i] as any;
        const d = dstAll[i] as any;
        if (s.scrollTop) d.scrollTop = s.scrollTop;
        if (s.scrollLeft) d.scrollLeft = s.scrollLeft;
        if (s.tagName === 'INPUT' || s.tagName === 'TEXTAREA') {
          try {
            d.value = s.value;
          } catch {}
        }
      }
    } catch {}

    // Switch the real app right away: the snapshot on top hides it until the
    // growing circle uncovers each part.
    applyTheme(targetId);

    const vw = Number(win.innerWidth) || 1000;
    const vh = Number(win.innerHeight) || 1000;
    const maxR =
      Math.max(
        Math.hypot(x, y),
        Math.hypot(vw - x, y),
        Math.hypot(x, vh - y),
        Math.hypot(vw - x, vh - y),
        1,
      ) + FEATHER * 2;

    const now = () => (win.performance?.now ? win.performance.now() : Date.now());
    const start = now();
    let raf = 0;
    let cancelled = false;

    const remove = () => {
      cancelled = true;
      if (raf) {
        try {
          win.cancelAnimationFrame(raf);
        } catch {}
      }
      try {
        clone.remove();
      } catch {}
    };

    const frame = () => {
      if (cancelled) return;
      const t = Math.min(1, (now() - start) / INK_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      const r = maxR * eased;
      const mask = `radial-gradient(circle at ${x}px ${y}px, rgba(0,0,0,0) ${r}px, rgba(0,0,0,0.4) ${r + FEATHER * 0.45}px, rgb(0,0,0) ${r + FEATHER}px)`;
      clone.style.setProperty('-webkit-mask-image', mask);
      clone.style.setProperty('mask-image', mask);
      if (t < 1) {
        raf = win.requestAnimationFrame(frame);
      } else {
        remove();
      }
    };
    try {
      raf = win.requestAnimationFrame(frame);
    } catch {
      remove();
    }

    return () => {
      remove();
    };
  }, [req, reduceMotion]);

  return null;
}
