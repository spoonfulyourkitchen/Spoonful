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

const AUTO_HIDE_MS = 3000;
const AUTO_HIDE_ACTION_MS = 5200;

/**
 * One toast for the whole app. Clean card at the top centre, never clipped,
 * readable in every theme, with a short spring in and a soft slide out.
 */
export function AppNoticeHost() {
  const notice = useNotice();
  const insets = useSafeAreaInsets();
  const [shown, setShown] = useState<Notice | null>(null);
  const shownRef = useRef<Notice | null>(null);
  const enter = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    if (notice) {
      shownRef.current = notice;
      setShown(notice);
      enter.stopAnimation();
      drag.stopAnimation();
      drag.setValue(0);
      enter.setValue(0);
      Animated.spring(enter, {
        toValue: 1,
        damping: 17,
        stiffness: 250,
        mass: 0.75,
        useNativeDriver: true,
      }).start();
      const hasActions = !!notice.actions?.length;
      if (notice.tone !== 'error' || hasActions) {
        const ms = notice.duration ?? (hasActions ? AUTO_HIDE_ACTION_MS : AUTO_HIDE_MS);
        timer.current = setTimeout(() => {
          timer.current = null;
          dismissNotice();
        }, ms);
      }
    } else if (shownRef.current) {
      Animated.timing(enter, {
        toValue: 0,
        duration: 190,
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
  }, [notice, enter, drag]);

  if (!shown) return null;

  const tone = shown.tone ?? 'info';
  const bg = colors.textPrimary;
  const fg = readableText(bg);
  const iconColor = tone === 'error' ? (colors.dark ? '#9f1239' : '#fecdd3') : fg;
  const Icon = tone === 'error' ? AlertTriangle : tone === 'success' ? Check : Info;
  const actions = shown.actions ?? [];

  const translateY = Animated.add(
    enter.interpolate({ inputRange: [0, 1], outputRange: [-28, 0] }),
    drag,
  );
  const scale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });

  return (
    <Animated.View
      pointerEvents="box-none"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: insets.top + 10,
        zIndex: 5000,
        elevation: 5000,
        alignItems: 'center',
        paddingHorizontal: 58,
      }}
    >
      <Animated.View
        pointerEvents="box-none"
        style={{
          width: '100%',
          maxWidth: 430,
          opacity: enter,
          transform: [{ translateY }, { scale }],
        }}
      >
        <View
          {...pan.panHandlers}
          accessibilityRole="alert"
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 10,
            borderRadius: 18,
            backgroundColor: bg,
            borderWidth: 1,
            borderColor: rgbaHelper(fg, 0.08),
            paddingLeft: 12,
            paddingRight: 8,
            paddingVertical: 11,
            shadowColor: '#000000',
            shadowOpacity: 0.22,
            shadowRadius: 20,
            shadowOffset: { width: 0, height: 10 },
            elevation: 12,
          }}
        >
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: rgbaHelper(fg, 0.14),
              marginTop: 1,
            }}
          >
            <Icon size={16} color={iconColor} strokeWidth={2.6} />
          </View>

          <View style={{ flex: 1, paddingTop: 1 }}>
            <Text
              numberOfLines={2}
              style={{ fontSize: 14, lineHeight: 19, fontWeight: '800', color: fg }}
            >
              {shown.title}
            </Text>
            {shown.body ? (
              <Text
                numberOfLines={3}
                style={{ marginTop: 2, fontSize: 12.5, lineHeight: 17.5, color: rgbaHelper(fg, 0.78) }}
              >
                {shown.body}
              </Text>
            ) : null}
            {actions.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                {actions.map((action, i) => (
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
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        backgroundColor: rgbaHelper(fg, 0.16),
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '800',
                        color: action.variant === 'danger' ? iconColor : fg,
                      }}
                    >
                      {action.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>

          <Pressable
            onPress={dismissNotice}
            hitSlop={10}
            accessibilityRole="button"
            style={({ pressed }) => [{ padding: 4, opacity: pressed ? 0.6 : 1 }]}
          >
            <X size={15} color={rgbaHelper(fg, 0.68)} />
          </Pressable>
        </View>
      </Animated.View>
    </Animated.View>
  );
}
