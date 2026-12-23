import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View, type StyleProp, type ViewStyle, type TextStyle } from 'react-native';
import { colors } from '../theme';

/** Fast start, soft landing. Used for entrances and menu growth. */
export const easeOutSoft = Easing.bezier(0.22, 1, 0.36, 1);
/** Soft in-out for longer moves (drawer, collapse). */
export const easeInOutSoft = Easing.bezier(0.4, 0, 0.2, 1);

export function clampNum(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Runs a 0 → 1 entrance animation when the component mounts. */
export function useEnter(delay = 0, duration = 300): Animated.Value {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(value, {
      toValue: 1,
      delay,
      duration,
      easing: easeOutSoft,
      useNativeDriver: true,
    }).start();
  }, [value, delay, duration]);
  return value;
}

/**
 * A pressable that dips on touch and springs back with a little overshoot.
 * Gives every tap a felt start (anticipation) and finish (follow-through).
 */
export function PressBounce({
  children,
  onPress,
  onLongPress,
  onPressIn,
  onPressOut,
  disabled,
  style,
  hitSlop,
  accessibilityLabel,
  dip = 0.94,
  spring = 1,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  onPressIn?: () => void;
  onPressOut?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  hitSlop?: number;
  accessibilityLabel?: string;
  dip?: number;
  spring?: number;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (value: number, bouncy: boolean) => {
    if (bouncy) {
      Animated.spring(scale, { toValue: value, damping: 8, stiffness: 340, mass: 0.55, useNativeDriver: true }).start();
    } else {
      Animated.timing(scale, { toValue: value, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    }
  };
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => {
        if (!disabled) to(dip, false);
        onPressIn?.();
      }}
      onPressOut={() => {
        if (!disabled) to(spring, true);
        onPressOut?.();
      }}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityLabel={accessibilityLabel}
      style={style}
    >
      <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>
    </Pressable>
  );
}

/**
 * Check mark that draws itself. Two bars rotate into place one after the
 * other, inside a circle that pops with a spring.
 */
export function AnimatedCheck({
  checked,
  size = 22,
  color = '#ffffff',
  circle = true,
  circleColor,
}: {
  checked: boolean;
  size?: number;
  color?: string;
  circle?: boolean;
  circleColor?: string;
}) {
  const pop = useRef(new Animated.Value(checked ? 1 : 0)).current;
  const long = useRef(new Animated.Value(checked ? 1 : 0)).current;
  const short = useRef(new Animated.Value(checked ? 1 : 0)).current;

  useEffect(() => {
    if (checked) {
      pop.setValue(0);
      long.setValue(0);
      short.setValue(0);
      Animated.sequence([
        Animated.spring(pop, { toValue: 1, damping: 9, stiffness: 320, mass: 0.55, useNativeDriver: true }),
        Animated.timing(long, { toValue: 1, duration: 130, easing: easeOutSoft, useNativeDriver: true }),
        Animated.timing(short, { toValue: 1, duration: 110, easing: easeOutSoft, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(long, { toValue: 0, duration: 90, useNativeDriver: true }),
        Animated.timing(short, { toValue: 0, duration: 90, useNativeDriver: true }),
        Animated.timing(pop, { toValue: 0, duration: 120, useNativeDriver: true }),
      ]).start();
    }
  }, [checked, pop, long, short]);

  const bar = Math.max(2, Math.round(size * 0.095));
  const longW = size * 0.5;
  const shortW = size * 0.28;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {circle ? (
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            borderRadius: size / 2,
            backgroundColor: circleColor ?? colors.success,
            transform: [{ scale: pop }],
            opacity: pop.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
          }}
        />
      ) : null}
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View
          style={{
            position: 'absolute',
            width: longW,
            height: bar,
            borderRadius: bar,
            backgroundColor: color,
            left: size * 0.13,
            top: size * 0.52,
            transform: [{ rotate: '45deg' }, { scaleX: long }],
          }}
        />
        <Animated.View
          style={{
            position: 'absolute',
            width: shortW,
            height: bar,
            borderRadius: bar,
            backgroundColor: color,
            left: size * 0.45,
            top: size * 0.56,
            transform: [{ rotate: '-45deg' }, { scaleX: short }],
          }}
        />
      </View>
    </View>
  );
}

/** Number that rolls up to its new value when it changes. */
export function CountUp({
  value,
  format,
  style,
  duration = 560,
}: {
  value: number;
  format: (n: number) => string;
  style?: StyleProp<TextStyle>;
  duration?: number;
}) {
  const [display, setDisplay] = useState(value);
  const previous = useRef(value);
  const raf = useRef<any>(null);

  useEffect(() => {
    const from = previous.current;
    const to = value;
    previous.current = value;
    if (from === to) {
      setDisplay(to);
      return;
    }
    const start = Date.now();
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [value, duration]);

  return (
    <Text selectable={false} style={style} numberOfLines={1}>
      {format(display)}
    </Text>
  );
}
