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
import { clampNum } from './motion';
import { MenuOrb } from './ui';

/**
 * Brown page head with round lower corners (the "half circle") that can be
 * pulled down. Every pull opens one more group of controls and pushes the page
 * content below down with it. Groups animate in one after another.
 */

export type HeroGroup = {
  key: string;
  /** Renders one group. `anim` runs 0 -> 1 while the group opens. */
  render: (anim: Animated.Value) => React.ReactNode;
};

/** Staggered chip reveal inside a group (0 -> 1). */
export function RevealItem({
  anim,
  index,
  children,
  style,
}: {
  anim: Animated.Value;
  index: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const start = Math.min(0.55, index * 0.13);
  const end = Math.min(0.985, start + 0.45);
  const opacity = anim.interpolate({
    inputRange: [start, end, 1],
    outputRange: [0, 1, 1],
    extrapolate: 'clamp',
  });
  const translateY = anim.interpolate({
    inputRange: [start, end, 1],
    outputRange: [10, 0, 0],
    extrapolate: 'clamp',
  });
  const scale = anim.interpolate({
    inputRange: [start, end, 1],
    outputRange: [0.94, 1, 1],
    extrapolate: 'clamp',
  });
  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }, { scale }] }]}>
      {children}
    </Animated.View>
  );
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

const POOL_SIZE = 28;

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
  hintLabel?: string;
  style?: StyleProp<ViewStyle>;
  paddingBottom?: number;
}) {
  const insets = useSafeAreaInsets();
  const fg = readableText(colors.darkButton);
  const muted = mutedOn(colors.darkButton, fg, 0.78);
  const [heights, setHeights] = useState<Record<number, number>>({});
  const [targetLevel, setTargetLevel] = useState(0);
  const pool = useRef(Array.from({ length: POOL_SIZE }, () => new Animated.Value(0))).current;
  const levelRef = useRef(0);
  const startRef = useRef(0);
  const maxLevel = Math.min(groups.length, POOL_SIZE);
  const maxLevelRef = useRef(maxLevel);
  const groupsRef = useRef(groups);
  groupsRef.current = groups;

  const applyLevel = (level: number) => {
    const max = maxLevelRef.current;
    const clamped = clampNum(level, 0, max);
    levelRef.current = clamped;
    for (let i = 0; i < max; i += 1) {
      pool[i].setValue(clampNum(clamped - i, 0, 1));
    }
  };

  const animateTo = (target: number, from?: number) => {
    const max = maxLevelRef.current;
    const clamped = clampNum(target, 0, max);
    const prev = from ?? levelRef.current;
    setTargetLevel(clamped);
    for (let i = 0; i < max; i += 1) {
      const open = clamped > i;
      const v = pool[i];
      v.stopAnimation();
      const delay = open && clamped > prev ? Math.max(0, i - Math.floor(prev)) * 45 : 0;
      Animated.spring(v, {
        toValue: open ? 1 : 0,
        delay,
        damping: 18,
        stiffness: 205,
        mass: 0.8,
        useNativeDriver: false,
      }).start();
    }
  };
  const animateToRef = useRef(animateTo);
  animateToRef.current = animateTo;

  useEffect(() => {
    maxLevelRef.current = maxLevel;
    if (levelRef.current > maxLevel) {
      for (let i = 0; i < maxLevel; i += 1) pool[i].setValue(1);
      levelRef.current = maxLevel;
      setTargetLevel(maxLevel);
    }
  }, [maxLevel, pool]);

  const pan = useRef(
    PanResponder.create({
      // Only claim a real pull, so taps on chips and buttons still work.
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        Math.abs(g.dy) > 9 && Math.abs(g.dy) > Math.abs(g.dx) * 1.15,
      onMoveShouldSetPanResponder: (_e, g) =>
        Math.abs(g.dy) > 9 && Math.abs(g.dy) > Math.abs(g.dx) * 1.15,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        startRef.current = levelRef.current;
        const max = maxLevelRef.current;
        for (let i = 0; i < max; i += 1) pool[i].stopAnimation();
      },
      onPanResponderMove: (_e, g) => {
        const max = maxLevelRef.current;
        const next = clampNum(startRef.current + g.dy / 58, 0, max);
        levelRef.current = next;
        for (let i = 0; i < max; i += 1) pool[i].setValue(clampNum(next - i, 0, 1));
      },
      onPanResponderRelease: (_e, g) => {
        const level = levelRef.current;
        let target = Math.round(level);
        if (g.vy > 0.45) target = Math.ceil(level - 0.0001);
        else if (g.vy < -0.45) target = Math.floor(level + 0.0001);
        animateToRef.current(target, level);
      },
      onPanResponderTerminate: () => animateToRef.current(Math.round(levelRef.current), levelRef.current),
    }),
  ).current;

  const hintOpen = groups.length > 0 && targetLevel < groups.length;

  return (
    <View
      {...pan.panHandlers}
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

        {groups.slice(0, POOL_SIZE).map((g, i) => {
          const a = pool[i];
          const h = heights[i] ?? 0;
          return (
            <Animated.View
              key={g.key}
              pointerEvents={targetLevel > i ? 'auto' : 'none'}
              style={{
                height: a.interpolate({ inputRange: [0, 1], outputRange: [0, h] }),
                opacity: a.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0.55, 1] }),
                overflow: 'hidden',
              }}
            >
              <View
                onLayout={(e) => {
                  const nh = Math.round(e.nativeEvent.layout.height);
                  if (nh > 0 && Math.abs((heights[i] ?? 0) - nh) > 0.5) {
                    setHeights((prev) => ({ ...prev, [i]: nh }));
                  }
                }}
                style={{ paddingTop: 8 }}
              >
                {g.render(a)}
              </View>
            </Animated.View>
          );
        })}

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
              onPress={() => animateToRef.current(Math.min(maxLevel, targetLevel + 1))}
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
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export default ExpandableHero;
