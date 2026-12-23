import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, useWindowDimensions, View } from 'react-native';
import { applyTheme, getThemeId, themeById } from '../theme';

/**
 * Ink-wipe theme change.
 *
 * The screen keeps the old theme while a few overlapping blobs of the new
 * background grow from the tapped card. When they cover the whole screen the
 * new theme is applied and the overlay is removed in the same frame, so no
 * old colour or veil stays behind.
 */

const INK_MS = 1700;
const WAVE_DELAYS = [0, 160, 340];
const HALO_OUTER = 0.14;
const HALO_INNER = 0.26;
const INK_EASE = Easing.bezier(0.42, 0, 0.22, 1);

type InkRequest = { key: number; targetId: string; x: number; y: number };
type Circle = { dx: number; dy: number; r: number };

let listener: ((req: InkRequest) => void) | null = null;
let seq = 0;
let activeTarget: string | null = null;

/** Starts the ink wipe from a screen point. Last tap always wins. */
export function startThemeInk(themeId: string, origin: { x: number; y: number }) {
  if (activeTarget === themeId) return;
  if (activeTarget === null && getThemeId() === themeId) return;
  if (!listener) {
    applyTheme(themeId);
    return;
  }
  activeTarget = themeId;
  seq += 1;
  listener({ key: seq, targetId: themeId, x: origin.x, y: origin.y });
}

function ring(count: number, startDeg: number, dist: number, minR: number, maxR: number, seed: number): Circle[] {
  const out: Circle[] = [];
  for (let i = 0; i < count; i += 1) {
    const deg = startDeg + (i * 360) / count + Math.sin(seed + i * 1.7) * 14;
    const a = (deg * Math.PI) / 180;
    const d = dist + Math.sin(seed * 2 + i * 2.3) * 0.05;
    const r = minR + (0.5 + 0.5 * Math.sin(seed * 3 + i * 1.3)) * (maxR - minR);
    out.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d, r });
  }
  return out;
}

// Each wave is a main disc plus a ring of bumps, sized in units of the
// screen-covering radius. Different rings and turns make the edge liquid.
const WAVES = [
  { main: 0.94, circles: ring(6, 20, 0.9, 0.24, 0.32, 1.3), rot: [-10, 8] },
  { main: 0.9, circles: ring(7, 57, 0.89, 0.2, 0.34, 4.1), rot: [14, -6] },
  { main: 0.86, circles: ring(5, 5, 0.86, 0.26, 0.4, 7.7), rot: [-18, 4] },
];

function readReducedMotionSync(): boolean {
  try {
    const win: any = (globalThis as any).window;
    const mq = win?.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq) return !!mq.matches;
  } catch {}
  return false;
}

export function ThemeInkHost() {
  const { width, height } = useWindowDimensions();
  const [req, setReq] = useState<InkRequest | null>(null);
  const [reduceMotion, setReduceMotion] = useState(readReducedMotionSync);
  const wave = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current;
  const fade = useRef(new Animated.Value(0)).current;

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
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (on: boolean) => setReduceMotion(!!on));
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    if (!req) return;
    const { targetId } = req;
    let cancelled = false;

    const finish = () => {
      applyTheme(targetId);
      if (activeTarget === targetId) activeTarget = null;
      setReq(null);
    };

    wave.forEach((v) => {
      v.stopAnimation();
      v.setValue(0);
    });
    fade.stopAnimation();
    fade.setValue(0);

    if (reduceMotion) {
      const anim = Animated.timing(fade, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });
      anim.start(({ finished }) => {
        if (cancelled || !finished) return;
        finish();
      });
      return () => {
        cancelled = true;
        anim.stop();
      };
    }

    const group = Animated.parallel(
      wave.map((v, i) =>
        Animated.timing(v, {
          toValue: 1,
          delay: WAVE_DELAYS[i],
          duration: INK_MS - WAVE_DELAYS[i],
          easing: INK_EASE,
          useNativeDriver: true,
        }),
      ),
    );
    group.start(({ finished }) => {
      if (cancelled || !finished) return;
      finish();
    });
    return () => {
      cancelled = true;
      group.stop();
    };
  }, [req, reduceMotion, wave, fade]);

  if (!req) return null;
  const bg = themeById(req.targetId).bodyBg;

  if (reduceMotion) {
    return (
      <Animated.View
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          position: 'absolute', left: 0, top: 0, right: 0, bottom: 0,
          backgroundColor: bg, opacity: fade, zIndex: 2000, elevation: 2000,
        }}
      />
    );
  }

  const maxR = Math.max(
    Math.hypot(req.x, req.y),
    Math.hypot(width - req.x, req.y),
    Math.hypot(req.x, height - req.y),
    Math.hypot(width - req.x, height - req.y),
    1,
  );
  const R = maxR * 1.08;

  const layer = (waveIndex: number, kind: 'outer' | 'inner' | 'solid') => {
    const w = WAVES[waveIndex];
    const v = wave[waveIndex];
    const scaleTo = kind === 'outer' ? 1.11 : kind === 'inner' ? 1.05 : 1;
    const opacity = kind === 'outer' ? HALO_OUTER : kind === 'inner' ? HALO_INNER : 1;
    const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0, scaleTo] });
    const rotate = v.interpolate({ inputRange: [0, 1], outputRange: [`${w.rot[0]}deg`, `${w.rot[1]}deg`] });
    return (
      <Animated.View
        key={`${req.key}-${waveIndex}-${kind}`}
        pointerEvents="none"
        style={{
          position: 'absolute', left: req.x, top: req.y, width: 1, height: 1,
          opacity, transform: [{ rotate }, { scale }],
        }}
      >
        <View
          style={{
            position: 'absolute',
            left: -w.main * R, top: -w.main * R,
            width: w.main * R * 2, height: w.main * R * 2,
            borderRadius: w.main * R, backgroundColor: bg,
          }}
        />
        {w.circles.map((c, i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: c.dx * R - c.r * R, top: c.dy * R - c.r * R,
              width: c.r * R * 2, height: c.r * R * 2,
              borderRadius: c.r * R, backgroundColor: bg,
            }}
          />
        ))}
      </Animated.View>
    );
  };

  return (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden', zIndex: 2000, elevation: 2000 }}
    >
      {WAVES.map((_, i) => (
        <React.Fragment key={i}>{layer(i, 'outer')}</React.Fragment>
      ))}
      {WAVES.map((_, i) => (
        <React.Fragment key={i}>{layer(i, 'inner')}</React.Fragment>
      ))}
      {WAVES.map((_, i) => (
        <React.Fragment key={i}>{layer(i, 'solid')}</React.Fragment>
      ))}
    </View>
  );
}
