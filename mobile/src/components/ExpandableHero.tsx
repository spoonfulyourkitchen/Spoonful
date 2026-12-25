import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown, SlidersHorizontal } from 'lucide-react-native';
import { colors, fonts, mutedOn, readableText, rgbaHelper } from '../theme';
import { MenuOrb } from './ui';

/**
 * Brown page head with round lower corners (the "half circle") that can be
 * pulled down like a real sheet.
 *
 * The head follows the finger 1:1 while dragging: each group of controls grows
 * directly with the pull distance (no fixed step size). At the top of a group
 * a further pull resists softly. On release the head springs to the nearest
 * group boundary, taking the fling velocity into account. The page content
 * below is pushed down by the head height in the same frame.
 */

export type HeroGroup = {
  key: string;
  /** Renders one group. `anim` runs 0 -> 1 while the group opens. */
  render: (anim: Animated.AnimatedInterpolation<number>) => React.ReactNode;
};

/** Staggered chip reveal inside a group (0 -> 1). */
export function RevealItem({
  anim,
  index,
  children,
  style,
}: {
  anim: Animated.AnimatedInterpolation<number>;
  index: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const start = Math.min(0.5, index * 0.12);
  const end = Math.min(0.97, start + 0.5);
  const opacity = anim.interpolate({
    inputRange: [start, end, 1],
    outputRange: [0, 1, 1],
    extrapolate: 'clamp',
  });
  // Fade in place only: sliders and chip rows must never slide or bounce while
  // the head is pulled (that felt unclean on the phone).
  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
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

/** Soft over-pull allowance past the last group. */
const OVERPULL_MAX = 34;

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
  onDragChange,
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
  /** Tells a parent list/scroll view to keep still while a finger is on the head. */
  onDragChange?: (active: boolean) => void;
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
  const pullRef = useRef(0);
  const dragRef = useRef({ active: false, startPull: 0 });
  const snapRef = useRef<(target: number, velocity?: number) => void>(() => {});
  const onDragChangeRef = useRef(onDragChange);
  onDragChangeRef.current = onDragChange;
  useEffect(() => () => onDragChangeRef.current?.(false), []);

  useEffect(() => {
    const id = pull.addListener(({ value }) => {
      pullRef.current = value;
    });
    return () => pull.removeListener(id);
  }, [pull]);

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

  const snapTo = (target: number, velocity = 0) => {
    const max = countRef.current;
    const clamped = Math.max(0, Math.min(max, target));
    setLevel(clamped);
    const to = boundary(clamped);
    const from = pullRef.current;
    if (Math.abs(to - from) < 0.5 && velocity === 0) return;
    // A fling keeps its momentum so the head feels like a physical sheet.
    Animated.spring(pull, {
      toValue: to,
      velocity: Math.max(-3, Math.min(3, velocity)),
      damping: 26,
      stiffness: 230,
      mass: 0.9,
      overshootClamping: clamped === 0 || clamped === max,
      useNativeDriver: false,
    }).start();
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
    if (max < countRef.current && levelRef.current > max) {
      setLevel(max);
    }
    const target = boundary(Math.min(levelRef.current, max));
    if (!dragRef.current.active && Math.abs(pullRef.current - target) > 1) {
      Animated.spring(pull, {
        toValue: target,
        damping: 28,
        stiffness: 240,
        mass: 0.9,
        overshootClamping: true,
        useNativeDriver: false,
      }).start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups.length, heights]);

  const pan = useRef(
    PanResponder.create({
      // A finger on the head belongs to the head only: pulling down opens it,
      // dragging up closes it, and an upward drag on a closed head does
      // nothing - it never scrolls the page. Touches on the head are claimed
      // at touch-down (chips and buttons are deeper and claim first), which
      // blocks the native ScrollView/FlatList from taking the gesture - the
      // same rule webapp/src/web/glue.ts applies on the web. Horizontal child
      // gestures (meal chip swipe) may still take over.
      // Do not claim at touch-down: that would starve horizontal child
      // gestures (meal chip swipe) of the move events they need to claim.
      // Claim on vertical move instead; the head is deeper than the native
      // ScrollView/FlatList, so a vertical drag on the head wins over scroll.
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        Math.abs(g.dy) >= 7 && Math.abs(g.dy) >= Math.abs(g.dx) * 1.2,
      onMoveShouldSetPanResponder: (_e, g) =>
        Math.abs(g.dy) >= 7 && Math.abs(g.dy) >= Math.abs(g.dx) * 1.2,
      onPanResponderTerminationRequest: (_e, g) => Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderGrant: () => {
        onDragChangeRef.current?.(true);
        pull.stopAnimation((v) => {
          pullRef.current = v;
        });
        dragRef.current.active = true;
        dragRef.current.startPull = pullRef.current;
      },
      onPanResponderMove: (_e, g) => {
        const max = countRef.current;
        const maxPull = boundary(max);
        const raw = dragRef.current.startPull + g.dy;
        let next: number;
        if (raw < 0) next = 0;
        else if (raw > maxPull) {
          // Soft rubber band past the last group.
          const over = raw - maxPull;
          next = maxPull + (over * OVERPULL_MAX) / (over + OVERPULL_MAX * 2.2);
        } else next = raw;
        pull.setValue(next);
      },
      onPanResponderRelease: (_e, g) => {
        onDragChangeRef.current?.(false);
        dragRef.current.active = false;
        const current = pullRef.current;
        const target = project(current, g.vy);
        snapRef.current(target, g.vy);
      },
      onPanResponderTerminate: () => {
        onDragChangeRef.current?.(false);
        dragRef.current.active = false;
        snapRef.current(Math.round(levelRef.current), 0);
      },
    }),
  ).current;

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
  const overHeight = pull.interpolate({
    inputRange: [0, totalHeight + OVERPULL_MAX],
    outputRange: [0, OVERPULL_MAX],
    extrapolate: 'clamp',
  });

  // Group heights are measured in a hidden, non-clipped twin (the native
  // counterpart of the browser's ResizeObserver measurement). On Android a
  // child inside a `height: 0` + overflow-hidden box reports 0 from onLayout,
  // so the visible wrappers can never learn their natural height.
  const measureAnim = pull.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <View
      {...pan.panHandlers}
      // Disable the parent list's scroll for the whole touch on the head, so
      // FlatList/ScrollView cannot steal a vertical pull before the head's
      // pan responder claims it (it claims on vertical move, not touch-down,
      // so horizontal child gestures such as the meal-chip swipe survive).
      onTouchStart={() => onDragChangeRef.current?.(true)}
      onTouchEnd={() => onDragChangeRef.current?.(false)}
      onTouchCancel={() => onDragChangeRef.current?.(false)}
      // Must stay a prop, not a style entry: webapp/src/web/glue.ts
      // (guardPullToRefresh) looks for [data-pull-head="1"] on the DOM node.
      // React Native Web hyphenates the camelCase key to data-pull-head.
      {...({ dataSet: { pullHead: '1' } } as any)}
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
          {hintOpen && hintLabel ? (
            <Pressable
              onPress={() => snapRef.current(Math.min(groups.length, levelRef.current + 1), 0)}
              hitSlop={6}
              accessibilityRole="button"
              style={({ pressed }) => [
                { flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.65 : 0.8 },
              ]}
            >
              <ChevronDown size={14} color={fg} strokeWidth={2.4} />
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: fg }}>{hintLabel}</Text>
            </Pressable>
          ) : (
            <View />
          )}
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
    </View>
  );
}

export default ExpandableHero;
