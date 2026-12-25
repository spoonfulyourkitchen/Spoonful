import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Dimensions, Easing, Platform, StyleSheet, View } from 'react-native';
import { applyTheme, getThemeId, themeById } from '../theme';

/**
 * Ink-wipe theme change (~1.4 s).
 *
 * On the web the current page is frozen as a snapshot layer on top of the
 * live app. The new theme is applied right away underneath, then the old
 * snapshot is swept away by an ink front that grows from the tapped card.
 * The front is an organic, wobbly blob with a few leading droplets — crisp
 * edge, no blur, no perfect circle — so the colour change reads like real ink
 * running over the page.
 *
 * On native a solid circle in the new theme colour grows out of the tapped
 * card; the theme swaps underneath once the circle covers the screen. With
 * reduced motion the theme switches cleanly in one step.
 */

const INK_MS = 1400;
/** Extra radius past the farthest screen corner so the ink fully clears. */
const CLEAR_MARGIN = 140;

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

/** Slow-in, slow-out curve so the ink front stays readable for the full run. */
function easeInk(t: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
}

function supportsEvenOddClip(win: any): boolean {
  try {
    const Css = win?.CSS;
    return !!Css?.supports?.('clip-path', 'path(evenodd, "M0 0L1 0L1 1Z")');
  } catch {
    return false;
  }
}

/** Organic ink blob: wobbly edge, slow flowing lobes and a few soft fingers. */
function inkBlob(cx: number, cy: number, R: number, t: number): string {
  if (R <= 0.5) return '';
  const N = 88;
  let d = '';
  const flow = t * 2.2;
  for (let i = 0; i < N; i += 1) {
    const th = (i / N) * Math.PI * 2;
    const wobble =
      0.075 * Math.sin(3 * th + 1.1 + flow * 0.65) +
      0.045 * Math.sin(5 * th - 0.6 - flow * 0.9) +
      0.028 * Math.sin(8 * th + 2.3 + flow * 1.15) +
      0.014 * Math.sin(13 * th + 0.4 - flow * 1.4);
    const finger = Math.pow(Math.max(0, Math.sin(4 * th + 0.9 + flow * 1.15)), 9) * 0.115;
    const r = R * (1 + wobble + finger);
    const x = cx + Math.cos(th) * r * 1.035;
    const y = cy + Math.sin(th) * r * 0.965;
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `${d}Z`;
}

function inkDroplet(x: number, y: number, r: number, seed: number): string {
  if (r <= 0.6) return '';
  const N = 14;
  let d = '';
  for (let i = 0; i < N; i += 1) {
    const th = (i / N) * Math.PI * 2;
    const rr = r * (1 + 0.16 * Math.sin(3 * th + seed) + 0.09 * Math.sin(5 * th - seed * 1.7));
    d += `${i === 0 ? 'M' : 'L'}${(x + Math.cos(th) * rr).toFixed(1)} ${(y + Math.sin(th) * rr).toFixed(1)}`;
  }
  return `${d}Z`;
}

/** Leading ink droplets that travel just ahead of the main front. */
function inkDroplets(cx: number, cy: number, R: number, t: number, vw: number, vh: number): string {
  if (R < 26 || t > 0.94) return '';
  const specs = [
    { a: 0.55, s: 2.1, k: 0.042, drift: 0.38 },
    { a: 2.05, s: 3.7, k: 0.028, drift: 0.47 },
    { a: 3.35, s: 1.3, k: 0.036, drift: 0.41 },
    { a: 4.75, s: 4.4, k: 0.024, drift: 0.5 },
    { a: 5.7, s: 0.8, k: 0.03, drift: 0.44 },
  ];
  let d = '';
  for (const sp of specs) {
    const angle = sp.a + t * sp.drift;
    const dist = R * (1.1 + sp.k * 2.4);
    const rad = Math.min(46, R * sp.k);
    const x = cx + Math.cos(angle) * dist;
    const y = cy + Math.sin(angle) * dist;
    if (x < -rad || y < -rad || x > vw + rad || y > vh + rad) continue;
    d += inkDroplet(x, y, rad, sp.s + t * 1.2);
  }
  return d;
}

export function ThemeInkHost() {
  const [req, setReq] = useState<InkRequest | null>(null);
  const [reduceMotion, setReduceMotion] = useState(readReducedMotionSync);
  const handledRef = useRef(0);
  const [ink, setInk] = useState<InkRequest | null>(null);
  const inkAnim = useRef(new Animated.Value(0)).current;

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
    if (!req || handledRef.current === req.key) return;
    const { targetId, x, y } = req;
    handledRef.current = req.key;

    if (Platform.OS !== 'web') {
      // Native: draw the ink circle first; the theme swaps when it covers the screen.
      if (reduceMotion) applyTheme(targetId);
      else setInk(req);
      return;
    }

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

    applyTheme(targetId);

    const vw = Number(win.innerWidth) || 1000;
    const vh = Number(win.innerHeight) || 1000;
    const farthest = Math.max(
      Math.hypot(x, y),
      Math.hypot(vw - x, y),
      Math.hypot(x, vh - y),
      Math.hypot(vw - x, vh - y),
      1,
    );
    const maxR = farthest * 1.32 + CLEAR_MARGIN;
    const evenOdd = supportsEvenOddClip(win);
    const outer = `M0 0H${vw}V${vh}H0Z`;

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
      const r = maxR * easeInk(t);
      if (evenOdd) {
        const blob = inkBlob(x, y, r, t);
        const drops = inkDroplets(x, y, r, t, vw, vh);
        clone.style.setProperty('clip-path', `path(evenodd, "${outer}${blob}${drops}")`);
        clone.style.setProperty('-webkit-clip-path', `path(evenodd, "${outer}${blob}${drops}")`);
      } else {
        const mask =
          `radial-gradient(circle at ${x}px ${y}px,` +
          ` rgba(0,0,0,0) ${Math.max(0, r - 1)}px,` +
          ` rgb(0,0,0) ${r}px)`;
        clone.style.setProperty('-webkit-mask-image', mask);
        clone.style.setProperty('mask-image', mask);
      }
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

  // Native ink: a solid circle in the new theme colour grows out of the tapped
  // card; the theme swaps underneath once the circle covers the screen.
  useEffect(() => {
    if (!ink || Platform.OS === 'web') return;
    inkAnim.setValue(0);
    const run = Animated.timing(inkAnim, {
      toValue: 1,
      duration: 820,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    run.start(({ finished }) => {
      if (!finished) return;
      applyTheme(ink.targetId);
      setInk(null);
    });
  }, [ink, inkAnim]);

  if (ink && Platform.OS !== 'web') {
    const win = Dimensions.get('window');
    const vw = win.width || 1;
    const vh = win.height || 1;
    const cx = Math.max(0, Math.min(vw, ink.x));
    const cy = Math.max(0, Math.min(vh, ink.y));
    const r =
      Math.max(
        Math.hypot(cx, cy),
        Math.hypot(vw - cx, cy),
        Math.hypot(cx, vh - cy),
        Math.hypot(vw - cx, vh - cy),
      ) + 80;
    return (
      <View pointerEvents="none" style={inkStyles.host}>
        <Animated.View
          style={[
            inkStyles.blob,
            {
              left: cx - r,
              top: cy - r,
              width: r * 2,
              height: r * 2,
              borderRadius: r,
              backgroundColor: themeById(ink.targetId).bodyBg,
              transform: [{ scale: inkAnim }],
            },
          ]}
        />
      </View>
    );
  }

  return null;
}

const inkStyles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 99999,
    elevation: 30,
    overflow: 'hidden',
  },
  blob: { position: 'absolute' },
});
