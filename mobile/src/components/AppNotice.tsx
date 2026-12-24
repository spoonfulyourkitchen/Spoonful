import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, Check, Info, X } from 'lucide-react-native';
import { colors, readableText, rgbaHelper } from '../theme';

export type NoticeAction = {
  label: string;
  onPress?: () => void;
  variant?: 'accent' | 'dark' | 'ghost' | 'danger';
};

export type Notice = {
  title: string;
  body?: string;
  actions?: NoticeAction[];
  tone?: 'info' | 'success' | 'error';
  /** Optional auto-hide time in ms. */
  duration?: number;
};

let current: Notice | null = null;
const listeners = new Set<(n: Notice | null) => void>();

function emit() {
  listeners.forEach((fn) => fn(current));
}

export function showNotice(notice: Notice): void {
  current = notice;
  emit();
}

export function dismissNotice(): void {
  if (current === null) return;
  current = null;
  emit();
}

function useNotice(): Notice | null {
  const [notice, setNotice] = useState<Notice | null>(current);
  useEffect(() => {
    listeners.add(setNotice);
    setNotice(current);
    return () => {
      listeners.delete(setNotice);
    };
  }, []);
  return notice;
}

const AUTO_HIDE_MS = 3200;
const AUTO_HIDE_ACTION_MS = 5600;
const ROSE = '#e11d48';

/**
 * One toast for the whole app. A bold inverted card at the top centre with a
 * tone icon tile, big title, body text, capsule action buttons and a thin
 * timer bar. Short spring in, soft slide out, swipe up or X closes.
 */
export function AppNoticeHost() {
  const notice = useNotice();
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState<Notice | null>(null);
  const shownRef = useRef<Notice | null>(null);
  const enter = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const timerBar = useRef(new Animated.Value(1)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [timerOn, setTimerOn] = useState(false);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) =>
        Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
      onPanResponderMove: (_e, g) => drag.setValue(Math.min(0, g.dy)),
      onPanResponderRelease: (_e, g) => {
        if (g.dy < -26 || g.vy < -0.45) {
          dismissNotice();
          Animated.spring(drag, { toValue: 0, damping: 18, stiffness: 260, useNativeDriver: true }).start();
        } else {
          Animated.spring(drag, { toValue: 0, damping: 16, stiffness: 240, useNativeDriver: true }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(drag, { toValue: 0, damping: 16, stiffness: 240, useNativeDriver: true }).start();
      },
    }),
  ).current;

  useEffect(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    timerBar.stopAnimation();
    if (notice) {
      shownRef.current = notice;
      setShown(notice);
      enter.stopAnimation();
      drag.stopAnimation();
      drag.setValue(0);
      enter.setValue(0);
      Animated.spring(enter, {
        toValue: 1,
        damping: 16,
        stiffness: 240,
        mass: 0.8,
        useNativeDriver: true,
      }).start();
      const hasActions = !!notice.actions?.length;
      // Errors always stay until dismissed, even when they carry action pills.
      const autoHide = notice.tone !== 'error';
      if (autoHide) {
        const ms = notice.duration ?? (hasActions ? AUTO_HIDE_ACTION_MS : AUTO_HIDE_MS);
        timerBar.setValue(1);
        setTimerOn(true);
        Animated.timing(timerBar, {
          toValue: 0,
          duration: ms,
          easing: Easing.linear,
          useNativeDriver: false,
        }).start();
        timer.current = setTimeout(() => {
          timer.current = null;
          dismissNotice();
        }, ms);
      } else {
        setTimerOn(false);
      }
    } else if (shownRef.current) {
      setTimerOn(false);
      Animated.timing(enter, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        if (current === null) {
          shownRef.current = null;
          setShown(null);
        }
      });
    }
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
  }, [notice, enter, drag, timerBar]);

  if (!shown) return null;

  const tone = shown.tone ?? 'info';
  const toneColor = tone === 'error' ? ROSE : colors.accent;
  const bg = colors.dark ? '#f8f3ea' : '#1d1815';
  const fg = colors.dark ? '#1c1917' : '#fdf9f3';
  const Icon = tone === 'error' ? AlertTriangle : tone === 'success' ? Check : Info;
  const actions = shown.actions ?? [];

  const translateY = Animated.add(
    enter.interpolate({ inputRange: [0, 1], outputRange: [-84, 0] }),
    drag,
  );
  const scale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  const opacity = enter.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  const barWidth = timerBar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <Animated.View
      pointerEvents="box-none"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: insets.top + 10,
        zIndex: 6000,
        elevation: 6000,
        alignItems: 'center',
        paddingHorizontal: 12,
      }}
    >
      <Animated.View
        pointerEvents="box-none"
        style={{
          width: '100%',
          maxWidth: 440,
          opacity,
          transform: [{ translateY }, { scale }],
        }}
      >
        <View
          {...pan.panHandlers}
          accessibilityRole="alert"
          style={{
            borderRadius: 26,
            backgroundColor: bg,
            borderWidth: 1,
            borderColor: rgbaHelper(fg, 0.08),
            overflow: 'hidden',
            shadowColor: '#000000',
            shadowOpacity: 0.3,
            shadowRadius: 28,
            shadowOffset: { width: 0, height: 14 },
            elevation: 18,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingLeft: 14, paddingRight: 10, paddingTop: 14, paddingBottom: 14 }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: toneColor,
                shadowColor: toneColor,
                shadowOpacity: 0.35,
                shadowRadius: 10,
                shadowOffset: { width: 0, height: 4 },
              }}
            >
              <Icon size={21} color={readableText(toneColor)} strokeWidth={2.8} />
            </View>

            <View style={{ flex: 1, paddingTop: 1 }}>
              <Text
                numberOfLines={2}
                style={{ fontSize: 15.5, lineHeight: 20, fontWeight: '800', color: fg, letterSpacing: -0.1 }}
              >
                {shown.title}
              </Text>
              {shown.body ? (
                <Text
                  numberOfLines={4}
                  style={{ marginTop: 3, fontSize: 13, lineHeight: 18.5, color: rgbaHelper(fg, 0.76) }}
                >
                  {shown.body}
                </Text>
              ) : null}
              {actions.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 11 }}>
                  {actions.map((action, i) => {
                    const primary = action.variant === 'dark' || action.variant === 'accent' || (!action.variant && i === 0);
                    const danger = action.variant === 'danger';
                    const pillBg = danger ? ROSE : primary ? fg : rgbaHelper(fg, 0.13);
                    const pillFg = danger ? readableText(ROSE) : primary ? bg : rgbaHelper(fg, 0.9);
                    return (
                      <Pressable
                        key={`${action.label}-${i}`}
                        onPress={() => {
                          dismissNotice();
                          action.onPress?.();
                        }}
                        hitSlop={6}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          {
                            borderRadius: 999,
                            paddingHorizontal: 16,
                            paddingVertical: 9,
                            backgroundColor: pillBg,
                            opacity: pressed ? 0.75 : 1,
                            transform: pressed ? [{ scale: 0.97 }] : undefined,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 13.5, fontWeight: '800', color: pillFg }}>
                          {action.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>

            <Pressable
              onPress={dismissNotice}
              hitSlop={10}
              accessibilityRole="button"
              style={({ pressed }) => [{
                width: 30,
                height: 30,
                borderRadius: 15,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: rgbaHelper(fg, 0.1),
                opacity: pressed ? 0.65 : 1,
              }]}
            >
              <X size={15} color={rgbaHelper(fg, 0.72)} strokeWidth={2.6} />
            </Pressable>
          </View>

          {timerOn ? (
            <View style={{ height: 3, backgroundColor: rgbaHelper(fg, 0.1) }}>
              <Animated.View style={{ height: '100%', width: barWidth, backgroundColor: toneColor, borderRadius: 2 }} />
            </View>
          ) : null}
        </View>
      </Animated.View>
    </Animated.View>
  );
}
