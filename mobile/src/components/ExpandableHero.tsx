import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowDown, ChevronDown, SlidersHorizontal } from 'lucide-react-native';
import { colors, fonts, mutedOn, readableText, rgbaHelper } from '../theme';
import { HeroDrag } from './HeroDrag';
import type { HeroDragCallbacks } from './hero-drag.types';
import { MenuOrb } from './ui';

/**
 * Brown page head with round lower corners (the "half circle") that can be
 * pulled down like a real sheet.
 *
 * The head follows the finger 1:1 while dragging: each group of controls grows
 * directly with the pull distance (no fixed step size). At the top of a group
 * a further pull resists softly. On release the head glides with an ease-in-out
 * curve to a group boundary; the stop positions are fixed (never in the middle
 * of a row). A quick flick moves exactly one group in its direction. The page
 * content below is pushed down by the head height in the same frame.
 */

export type HeroGroup = {
  key: string;
  /** Renders one group. `anim` runs 0 -> 1 while the group opens. */
  render: (anim: Animated.AnimatedInterpolation<number>) => React.ReactNode;
};

/**
 * Chip container inside a group. The chips fade in with their whole group:
 * the group box animates height and opacity in one step. Every chip used to
 * carry its own opacity animation, which cost one bridge update per chip and
 * frame on the phone - that made the pull stutter, so the chips stay put.
 */
export function RevealItem({
  children,
  style,
}: {
  /** Kept for the group render API; the reveal is done by the group box. */
  anim?: Animated.AnimatedInterpolation<number>;
  index?: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  // The group box already fades the whole row in; the chips stay put while the
  // head is pulled (sliding or bouncing chips felt unclean on the phone).
  return <View style={style}>{children}</View>;
}

export function HeroChip({
  label,
  active,
  onPress,
  renderIcon,
  style,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  renderIcon?: (color: string) => React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const fg = readableText(colors.darkButton);
  const iconColor = active ? colors.darkButton : mutedOn(colors.darkButton, fg, 0.92);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 5,
          borderRadius: 999,
          paddingHorizontal: 9,
          paddingVertical: 8,
          backgroundColor: active ? fg : rgbaHelper(fg, 0.14),
          opacity: pressed ? 0.78 : 1,
          transform: pressed ? [{ scale: 0.96 }] : undefined,
        },
        style,
      ]}
    >
      {renderIcon ? renderIcon(iconColor) : null}
      <Text
        numberOfLines={1}
        style={{
          fontSize: 11.5,
          fontWeight: active ? '800' : '700',
          color: active ? colors.darkButton : fg,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Soft over-pull allowance past the last group (the arrow zone). */
const OVERPULL_MAX = 48;
/** Extra pull past the end that turns a release into closing the head. */
const OVER_CLOSE = 10;

/** How the head settles: eased in and out at a group boundary, eased out when it shoots back. */
type SnapCurve = 'inOut' | 'out';

export function ExpandableHero({
  eyebrow,
  title,
  subtitle,
  subtitleNode,
  right,
  leading,
  children,
  groups = [],
  onOpenAll,
  openAllLabel,
  openAllCount,
  hintLabel,
  style,
  paddingBottom = 16,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  subtitleNode?: React.ReactNode;
  right?: React.ReactNode;
  leading?: React.ReactNode;
  /** Always visible content inside the head (for example the four main chips). */
  children?: React.ReactNode;
  groups?: HeroGroup[];
  onOpenAll?: () => void;
  openAllLabel?: string;
  openAllCount?: number;
  hintLabel?: string;
  style?: StyleProp<ViewStyle>;
  paddingBottom?: number;
}) {
  const insets = useSafeAreaInsets();
  const fg = readableText(colors.darkButton);
  const muted = mutedOn(colors.darkButton, fg, 0.78);
  const [heights, setHeights] = useState<number[]>(() => groups.map(() => 0));
  const [targetLevel, setTargetLevel] = useState(0);
  const heightsRef = useRef<number[]>(groups.map(() => 0));
  const countRef = useRef(groups.length);
  countRef.current = groups.length;
  const levelRef = useRef(0);
  /** Pull in pixels (follows the finger, snaps to group boundaries). */
  const pull = useRef(new Animated.Value(0)).current;
  /** Latest pull target; the animated value follows it once per frame. */
  const pullRef = useRef(0);
  /** Value waiting for the next frame. */
  const pendingRef = useRef(0);
  /** Value last written to the animated value. */
  const appliedRef = useRef(0);
  const rafRef = useRef(0);
  /** Frame id and run token of the settle animation. */
  const snapRafRef = useRef(0);
  const snapTokenRef = useRef(0);
  const dragRef = useRef({ active: false, startPull: 0, armed: false });
  const snapRef = useRef<(target: number, curve?: SnapCurve) => void>(() => {});
  // Stop any pending frame when the head unmounts.
  useEffect(() => () => {
    snapTokenRef.current += 1;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (snapRafRef.current) cancelAnimationFrame(snapRafRef.current);
    rafRef.current = 0;
    snapRafRef.current = 0;
  }, []);

  // Several touch moves can arrive inside one frame; the header must not run
  // its whole update chain several times per frame.
  const flushPull = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (appliedRef.current !== pendingRef.current) {
      appliedRef.current = pendingRef.current;
      pull.setValue(pendingRef.current);
    }
  };

  const setLevel = (level: number) => {
    const next = Math.max(0, Math.min(countRef.current, Math.round(level)));
    levelRef.current = next;
    setTargetLevel(next);
  };

  /** Screen-space pull value that belongs to a settled level. */
  const boundary = (level: number) => {
    let sum = 0;
    const hs = heightsRef.current;
    for (let i = 0; i < level && i < hs.length; i += 1) sum += hs[i] || 0;
    return sum;
  };

  /** Symmetric ease-in-out curve: slow start, fast middle, slow stop. */
  const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  /** Ease-out curve: fast start, soft landing. */
  const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

  /** Stop the settle animation where it is; the head stays at its current value. */
  const cancelSnap = () => {
    snapTokenRef.current += 1;
    if (snapRafRef.current) {
      cancelAnimationFrame(snapRafRef.current);
      snapRafRef.current = 0;
    }
  };

  /**
   * Glide to a group boundary. Every stop is a fixed group boundary; the
   * duration grows a little with the distance so a short step stays snappy
   * while a full open/close still feels calm. A normal settle eases in and out;
   * the shoot back from the arrow zone ('out') leaves fast and lands softly.
   * The glide runs on the same frame loop as the drag itself (one value write
   * per frame), which is the cheapest path on the phone and never gets stuck.
   */
  const snapTo = (target: number, curve: SnapCurve = 'inOut') => {
    const max = countRef.current;
    const clamped = Math.max(0, Math.min(max, target));
    setLevel(clamped);
    const to = boundary(clamped);
    cancelSnap();
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    appliedRef.current = pendingRef.current;
    const from = pullRef.current;
    if (Math.abs(to - from) < 0.5) {
      pullRef.current = to;
      pendingRef.current = to;
      appliedRef.current = to;
      pull.setValue(to);
      return;
    }
    const distance = Math.abs(to - from);
    const duration = curve === 'out'
      ? Math.min(380, Math.max(200, 170 + distance * 0.75))
      : Math.min(430, Math.max(230, 200 + distance * 0.9));
    const ease = curve === 'out' ? easeOut : easeInOut;
    const token = snapTokenRef.current;
    const startTime = Date.now();
    const step = () => {
      if (snapTokenRef.current !== token) return;
      const t = Math.min(1, (Date.now() - startTime) / duration);
      const value = t >= 1 ? to : from + (to - from) * ease(t);
      pullRef.current = value;
      pendingRef.current = value;
      appliedRef.current = value;
      pull.setValue(value);
      if (t < 1) {
        snapRafRef.current = requestAnimationFrame(step);
      } else {
        snapRafRef.current = 0;
      }
    };
    snapRafRef.current = requestAnimationFrame(step);
  };
  snapRef.current = snapTo;

  /** Pick the group boundary closest to the current pull (with fling bias). */
  const project = (value: number, vy: number) => {
    const max = countRef.current;
    if (max <= 0) return 0;
    const clamped = Math.max(0, Math.min(boundary(max), value));
    // Find the segment [b[i], b[i+1]] that holds the value.
    let i = 0;
    let acc = 0;
    const hs = heightsRef.current;
    for (let k = 0; k < max; k += 1) {
      const h = hs[k] || 0;
      if (clamped <= acc + h || k === max - 1) {
        i = k;
        break;
      }
      acc += h;
    }
    const h = hs[i] || 0;
    const frac = h > 0 ? (clamped - acc) / h : 0;
    if (vy > 0.35) return Math.min(max, i + 1);
    if (vy < -0.35) return Math.max(0, i);
    return frac > 0.5 ? i + 1 : i;
  };

  // Keep the open groups at their measured height when the layout changes
  // (rotation, language switch, more collections arriving).
  useEffect(() => {
    const max = groups.length;
    const level = Math.min(levelRef.current, max);
    if (level !== levelRef.current) setLevel(level);
    if (dragRef.current.active) return;
    const target = boundary(level);
    if (Math.abs(pullRef.current - target) > 1) {
      snapRef.current(level);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups.length, heights]);

  // A finger on the head belongs to the head only: pulling down opens it,
  // dragging up closes it, and an upward drag on a closed head does nothing -
  // it never scrolls the page (the web glue does the same on the page level).
  // HeroDrag picks the gesture surface per platform: a native pan recognizer
  // on the phone (beats the ScrollView without a JS round trip) and a
  // PanResponder on the web (behind the page-level pull-to-refresh guard).
  /** Settle the head after the finger let go. Safe to call more than once. */
  const finishDrag = (vy: number) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    flushPull();
    const max = countRef.current;
    const pullNow = pullRef.current;
    const armed = dragRef.current.armed;
    dragRef.current.armed = false;
    if (max > 0 && armed && pullNow - boundary(max) > OVER_CLOSE) {
      // The drag started at the fully open head (the arrow) and was pulled
      // further than the close threshold: shoot back to the closed head. The
      // fast, soft landing comes from the ease-out curve.
      snapRef.current(0, 'out');
      return;
    }
    snapRef.current(project(pullNow, vy));
  };

  const dragCallbacks: HeroDragCallbacks = {
    onBegin: () => {
      cancelSnap();
      flushPull();
      const start = pullRef.current;
      pendingRef.current = start;
      appliedRef.current = start;
      dragRef.current.active = true;
      dragRef.current.startPull = start;
      // Only a drag that starts on the fully open head may stretch past the
      // last group (and close on release). A single pull from above stops at
      // the last group instead of dismissing the head by accident.
      dragRef.current.armed = countRef.current > 0 && start >= boundary(countRef.current) - 2;
    },
    onMove: (dy) => {
      if (!dragRef.current.active) return;
      const max = countRef.current;
      const maxPull = boundary(max);
      const raw = dragRef.current.startPull + dy;
      let next: number;
      if (raw < 0) next = 0;
      else if (raw > maxPull) {
        // Soft rubber band past the last group, only for the arrow pull.
        const over = raw - maxPull;
        next = dragRef.current.armed
          ? maxPull + (over * OVERPULL_MAX) / (over + OVERPULL_MAX * 2.2)
          : maxPull;
      } else next = raw;
      pullRef.current = next;
      pendingRef.current = next;
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = 0;
          appliedRef.current = pendingRef.current;
          pull.setValue(pendingRef.current);
        });
      }
    },
    onEnd: (vy) => finishDrag(vy),
    onCancel: () => finishDrag(0),
  };

  const hintOpen = groups.length > 0 && targetLevel < groups.length;

  // Group geometry: each group grows from its own start offset while dragging.
  let runningStart = 0;
  const layout = groups.map((g, i) => {
    const h = heights[i] ?? 0;
    const start = runningStart;
    runningStart += h;
    return { g, i, h, start };
  });
  const totalHeight = runningStart;
  // Only the rubber-band zone past the last group grows; at rest it is 0.
  // Every animated style stays an interpolation on every render (the value
  // type never switches between a plain number and an animated node, which
  // made the Fabric Animated layer spin on the phone).
  const overHeight = pull.interpolate({
    inputRange: [totalHeight, totalHeight + OVERPULL_MAX],
    outputRange: [0, OVERPULL_MAX],
    extrapolate: 'clamp',
  });
  // The arrow at the lower edge shows up once the head is pulled all the way
  // down (all groups open) and stays visible while it is pulled further. It
  // flips up past the close threshold: letting go now shoots the head closed.
  const arrowFrom = Math.max(totalHeight - 14, totalHeight * 0.6);
  const fadeEnd = Math.max(arrowFrom + 1, totalHeight);
  const arrowOpacity = pull.interpolate({
    inputRange: [arrowFrom, fadeEnd],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const hintOpacity = pull.interpolate({
    inputRange: [arrowFrom, fadeEnd],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const arrowTurn = pull.interpolate({
    inputRange: [totalHeight + OVER_CLOSE - 3, totalHeight + OVER_CLOSE + 3],
    outputRange: ['0deg', '180deg'],
    extrapolate: 'clamp',
  });

  // Group heights are measured in a hidden, non-clipped twin (the native
  // counterpart of the browser's ResizeObserver measurement). On Android a
  // child inside a `height: 0` + overflow-hidden box reports 0 from onLayout,
  // so the visible wrappers can never learn their natural height.
  const measureAnim = pull.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <HeroDrag
      callbacks={dragCallbacks}
      style={[
        {
          marginHorizontal: -18,
          marginBottom: 14,
          backgroundColor: colors.darkButton,
          paddingTop: insets.top + 13,
          paddingBottom,
          paddingHorizontal: 20,
          borderBottomLeftRadius: 36,
          borderBottomRightRadius: 36,
          userSelect: 'none',
        } as any,
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {leading}
        {eyebrow ? (
          <Text
            selectable={false}
            numberOfLines={1}
            style={{
              flex: 1,
              fontSize: 11,
              fontWeight: '900',
              letterSpacing: 1.2,
              textTransform: 'uppercase',
              color: mutedOn(colors.darkButton, fg, 0.72),
            }}
          >
            {eyebrow}
          </Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {right}
        <MenuOrb />
      </View>

      <Text
        selectable={false}
        style={{
          fontFamily: fonts.display,
          fontSize: 30,
          lineHeight: 35,
          fontWeight: '900',
          color: fg,
          marginTop: 10,
        }}
      >
        {title}
      </Text>

      {subtitleNode ? (
        <View style={{ marginTop: 6 }}>{subtitleNode}</View>
      ) : subtitle ? (
        <Text selectable={false} style={{ fontSize: 13.5, lineHeight: 20, color: muted, marginTop: 6 }}>
          {subtitle}
        </Text>
      ) : null}

      <View style={{ marginTop: 14 }}>
        {children}

        {/* Hidden, non-clipped twin: measures each group's natural height.
            Android collapses views without visual props (collapsable=false
            keeps it in the tree) and a clipped height:0 parent never reports
            its content height. */}
        <View
          collapsable={false}
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={{ position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 }}
        >
          {groups.map((g, i) => (
            <View
              key={`measure-${g.key}`}
              collapsable={false}
              onLayout={(e) => {
                const nh = Math.round(e.nativeEvent.layout.height);
                if (nh > 0 && Math.abs((heightsRef.current[i] ?? 0) - nh) > 0.5) {
                  heightsRef.current = [...heightsRef.current];
                  heightsRef.current[i] = nh;
                  setHeights([...heightsRef.current]);
                }
              }}
              style={{ paddingTop: 8 }}
            >
              {g.render(measureAnim)}
            </View>
          ))}
        </View>

        {layout.map(({ g, i, h: measured, start }) => {
          const h = Math.max(1, measured || 1);
          const anim = pull.interpolate({
            inputRange: [start, start + h],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          });
          const height = measured
            ? pull.interpolate({
                inputRange: [start, start + h],
                outputRange: [0, measured],
                extrapolate: 'clamp',
              })
            : 0;
          return (
            <Animated.View
              collapsable={false}
              key={g.key}
              pointerEvents={targetLevel > i ? 'auto' : 'none'}
              style={{
                height,
                opacity: pull.interpolate({
                  inputRange: [start, start + Math.max(1, h * 0.3)],
                  outputRange: [0, 1],
                  extrapolate: 'clamp',
                }),
                overflow: 'hidden',
              }}
            >
              <View collapsable={false} style={{ paddingTop: 8 }}>
                {g.render(anim)}
              </View>
            </Animated.View>
          );
        })}

        {/* Soft spacer for the rubber-band over-pull. */}
        <Animated.View style={{ height: overHeight }} />

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 10,
            minHeight: 26,
          }}
        >
          <View style={{ minHeight: 26, justifyContent: 'center' }}>
            {hintOpen && hintLabel ? (
              <Animated.View style={{ opacity: hintOpacity }}>
                <Pressable
                  onPress={() => snapRef.current(Math.min(groups.length, levelRef.current + 1))}
                  hitSlop={6}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    { flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.65 : 0.8 },
                  ]}
                >
                  <ChevronDown size={14} color={fg} strokeWidth={2.4} />
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: fg }}>{hintLabel}</Text>
                </Pressable>
              </Animated.View>
            ) : null}
            {/* Arrow handle at the lower edge: visible when all groups are open.
                Pulling it further down stretches the head; past the close
                threshold the arrow flips up and letting go shoots the head
                back to the closed position. It sits in the left slot of the
                row (where the pull hint was), so it never covers the right
                pill on any screen. */}
            {groups.length > 0 ? (
              <Animated.View
                pointerEvents="none"
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  justifyContent: 'center',
                  opacity: arrowOpacity,
                }}
              >
                <Animated.View
                  style={{
                    width: 44,
                    height: 26,
                    borderRadius: 13,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: rgbaHelper(fg, 0.18),
                    transform: [{ rotate: arrowTurn }],
                  }}
                >
                  <ArrowDown size={15} color={fg} strokeWidth={2.6} />
                </Animated.View>
              </Animated.View>
            ) : null}
          </View>
          {onOpenAll && openAllLabel ? (
            <Pressable
              onPress={onOpenAll}
              hitSlop={6}
              accessibilityRole="button"
              style={({ pressed }) => [
                {
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  borderRadius: 999,
                  paddingHorizontal: 11,
                  paddingVertical: 6,
                  backgroundColor: rgbaHelper(fg, 0.14),
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <SlidersHorizontal size={13} color={fg} strokeWidth={2.3} />
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: fg }}>{openAllLabel}</Text>
              {openAllCount ? (
                <View style={{ minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: fg }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '900', color: colors.darkButton }}>{openAllCount}</Text>
                </View>
              ) : null}
            </Pressable>
          ) : null}
        </View>
      </View>
    </HeroDrag>
  );
}

export default ExpandableHero;
