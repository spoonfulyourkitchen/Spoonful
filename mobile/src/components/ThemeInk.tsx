import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Dimensions, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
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
 * On native the same blob path (same shape maths, easing and duration) is
 * drawn with react-native-svg in the target theme's page colour, growing out
 * of the tapped card; the theme swaps underneath once it covers the screen.
 * With reduced motion the theme switches cleanly in one step.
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
  const [nativeInk, setNativeInk] = useState<{
    key: number;
    targetId: string;
    x: number;
    y: number;
    vw: number;
    vh: number;
  } | null>(null);
  const [inkPath, setInkPath] = useState('');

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
    const doc = (globalThis as any).document;
    const root: HTMLElement | null = doc?.getElementById ? doc.getElementById('root') : null;
    const win: any = (globalThis as any).window;

    if (reduceMotion) {
      applyTheme(targetId);
      return;
    }
    if (!root || !doc?.body || !win) {
      // Native: no DOM clone to clip, so draw the ink blob with SVG instead.
      const winSize = Dimensions.get('window');
      setInkPath('');
      setNativeInk({
        key: req.key,
        targetId,
        x,
        y,
        vw: winSize.width || 1,
        vh: winSize.height || 1,
      });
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

  // Native ink: the same organic blob and droplets as the web wipe (same shape
  // maths, easing and duration). It grows from the tapped card in the target
  // theme's page colour; when it covers the screen the theme swaps underneath.
  useEffect(() => {
    if (!nativeInk) return;
    const { targetId, x, y, vw, vh } = nativeInk;
    const farthest = Math.max(
      Math.hypot(x, y),
      Math.hypot(vw - x, y),
      Math.hypot(x, vh - y),
      Math.hypot(vw - x, vh - y),
      1,
    );
    const maxR = farthest * 1.32 + CLEAR_MARGIN;
    // The blob's smallest radius is about 0.84 * R (wobble) and it is slightly
    // squashed vertically, so the screen is fully covered once R >= farthest*1.24.
    const applyAtR = farthest * 1.24;
    const finishAtR = farthest * 1.36;
    const now = () =>
      (globalThis as any).performance?.now ? (globalThis as any).performance.now() : Date.now();
    const start = now();
    let raf = 0;
    let done = false;
    let guard: ReturnType<typeof setTimeout> | null = null;
    let themeApplied = false;
    const applyOnce = () => {
      if (themeApplied) return;
      themeApplied = true;
      applyTheme(targetId);
    };
    const finish = () => {
      if (done) return;
      done = true;
      if (raf) cancelAnimationFrame(raf);
      if (guard) clearTimeout(guard);
      applyOnce();
      setNativeInk(null);
      setInkPath('');
    };
    const frame = () => {
      if (done) return;
      const t = Math.min(1, (now() - start) / INK_MS);
      const r = maxR * easeInk(t);
      const blob = inkBlob(x, y, r, t);
      const drops = inkDroplets(x, y, r, t, vw, vh);
      setInkPath(drops ? `${blob}${drops}` : blob);
      // Once the blob fully covers the screen, apply the theme underneath
      // while the ink still hides the app re-render, so the new screen is
      // ready as soon as the ink leaves.
      if (r >= applyAtR) applyOnce();
      if (t < 1 && r < finishAtR) raf = requestAnimationFrame(frame);
      else finish();
    };
    raf = requestAnimationFrame(frame);
    // Safety net (app in background, stalled frame loop): never leave the ink
    // covering the app.
    guard = setTimeout(finish, INK_MS + 1500);
    return () => {
      done = true;
      if (raf) cancelAnimationFrame(raf);
      if (guard) clearTimeout(guard);
    };
  }, [nativeInk]);

  if (nativeInk) {
    return (
      <View pointerEvents="none" style={inkStyles.host}>
        <Svg width={nativeInk.vw} height={nativeInk.vh} style={StyleSheet.absoluteFill}>
          <Path d={inkPath} fill={themeById(nativeInk.targetId).bodyBg} />
        </Svg>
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
});
