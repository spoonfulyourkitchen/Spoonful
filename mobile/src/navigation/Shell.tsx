import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, PanResponder, Pressable, ScrollView, Text, View, StyleProp, ViewStyle,
  useWindowDimensions,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle, ChefHat, Flame, Home, Library, LogOut, Menu,
  MessageCircle, Palette, Search, Settings, Shield, ShoppingCart, Sparkles, X,
} from 'lucide-react-native';
import { useQuery, useAuthActions } from '../lib/convex-auth';
import { api } from '../lib/api';
import { colors, fonts, glassShadow, nestedRadius, subscribeTheme } from '../theme';
import { SpoonfulLogo as Logo } from '../components/Logo';
import { WashBackground } from '../components/GlassBackground';
import { easeOutSoft, easeInOutSoft, clampNum } from '../components/motion';
import { useAiTask, clearAiTask } from '../lib/aiTask';
import { navigate } from './rootRef';
import { useTranslation } from '../lib/i18n';

type ShellContextValue = { open: () => void; close: () => void; toggle: () => void };
const ShellContext = createContext<ShellContextValue>({
  open: () => {},
  close: () => {},
  toggle: () => {},
});

export function useAppShell(): ShellContextValue {
  return useContext(ShellContext);
}

function RingSpinner() {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    anim.start();
    return () => anim.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View style={{ width: 14, height: 14, transform: [{ rotate }] }}>
      <Svg width={14} height={14}>
        <Circle cx={7} cy={7} r={5} stroke={colors.accentInk} strokeWidth={2} fill="none" strokeDasharray="20 12" strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}

export function AiStatusIndicator() {
  const { t } = useTranslation();
  const task = useAiTask();
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (task.status === 'done' || task.status === 'error') {
      setExpired(false);
      const timer = setTimeout(() => setExpired(true), 60000);
      return () => clearTimeout(timer);
    }
    setExpired(false);
  }, [task]);

  if (task.status === 'running') {
    return (
      <View style={styles.aiRunning}>
        <RingSpinner />
        <Text style={{ fontSize: 11, fontWeight: '600', color: colors.textSecondary }}>{t('s.xAiWorking')}</Text>
      </View>
    );
  }
  if (task.status === 'done' && !expired) {
    return (
      <Pressable
        onPress={() => { clearAiTask(); navigate('Main', { screen: 'Assistant' }); }}
        style={({ pressed }) => [styles.aiDone, pressed && { opacity: 0.8 }]}
      >
        <Sparkles size={12} color={colors.accentInk} strokeWidth={2.5} />
        <Text numberOfLines={1} style={styles.aiDoneText}>
          {task.recipeTitle}
        </Text>
        <Text style={{ fontSize: 9, fontWeight: '800', letterSpacing: 0.5, color: colors.accentInk }}>{t('s.xReady')}</Text>
      </Pressable>
    );
  }
  if (task.status === 'error' && !expired) {
    return (
      <Pressable
        onPress={() => { clearAiTask(); navigate('Main', { screen: 'Assistant' }); }}
        style={({ pressed }) => [styles.aiError, pressed && { opacity: 0.8 }]}
      >
        <AlertTriangle size={11} color={colors.rose} strokeWidth={2.5} />
        <Text style={{ fontSize: 11, fontWeight: '600', color: colors.rose }}>{t('common.tryAgain')}</Text>
      </Pressable>
    );
  }
  return null;
}

const aiPill: any = {
  flexDirection: 'row', alignItems: 'center',
  borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4,
};

function buildShellStyles() {
  return {
    aiRunning: { ...aiPill, gap: 6, borderColor: colors.cardBorder, backgroundColor: colors.card },
    aiDone: { ...aiPill, gap: 5, borderColor: colors.accent, backgroundColor: colors.accentSoft },
    aiDoneText: { maxWidth: 110, fontSize: 11.5, fontWeight: '700' as const, color: colors.textPrimary },
    aiError: { ...aiPill, gap: 4, borderColor: colors.rose, backgroundColor: colors.roseBg },
  };
}
let styles = buildShellStyles();
subscribeTheme(() => { styles = buildShellStyles(); });

export function MainHeader() {
  const insets = useSafeAreaInsets();
  const { toggle } = useAppShell();
  return (
    <View
      style={{
        paddingTop: insets.top,
        backgroundColor: colors.header,
        borderBottomWidth: 1,
        borderBottomColor: colors.cardBorder,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 54, paddingHorizontal: 14, gap: 6 }}>
        <Pressable onPress={() => navigate('Dashboard')} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <Logo size={30} />
          <Text style={{ fontFamily: fonts.display, fontSize: 19, fontWeight: '700', color: colors.textPrimary, letterSpacing: -0.3 }}>
            spoonful
          </Text>
        </Pressable>

        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <AiStatusIndicator />
        </View>

        <Pressable
          onPress={toggle}
          hitSlop={8}
          style={({ pressed }) => [
            { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
            pressed && { backgroundColor: colors.card },
          ]}
        >
          <Menu size={23} color={colors.textPrimary} strokeWidth={2} />
        </Pressable>
      </View>
    </View>
  );
}

export function Page({
  children,
  header = false,
  contentStyle,
}: {
  children: React.ReactNode;
  header?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  // Every page enters from its origin: small rise, slight scale, soft fade.
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 280, easing: easeOutSoft, useNativeDriver: true }).start();
  }, [enter]);
  return (
    <WashBackground>
      {header ? <MainHeader /> : null}
      <Animated.View
        style={[
          {
            flex: 1,
            paddingBottom: insets.bottom,
            opacity: enter.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }),
            transform: [
              { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
              { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] }) },
            ],
          },
          contentStyle,
        ]}
      >
        {children}
      </Animated.View>
    </WashBackground>
  );
}

const LEGAL = [
  { page: 'impressum', label: 'Impressum' },
  { page: 'datenschutz', label: 'Datenschutz' },
  { page: 'cookies', label: 'Cookies' },
  { page: 'agb', label: 'AGB' },
] as const;

const STAGGER_POOL = 22;

function DrawerSheet({
  open,
  onClose,
  progress,
  width,
}: {
  open: boolean;
  onClose: () => void;
  progress: Animated.Value;
  width: number;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const myRole = useQuery(api.admin.myRole);
  const { signOut } = useAuthActions();
  const drawerW = Math.min(352, Math.round(width * 0.86));
  const anims = useRef(Array.from({ length: STAGGER_POOL }, () => new Animated.Value(0))).current;
  const indexRef = useRef(0);

  useEffect(() => {
    if (open) {
      anims.forEach((v) => v.setValue(0));
      const seq = Animated.sequence([
        Animated.delay(70),
        Animated.stagger(
          26,
          anims.slice(0, 16).map((v) =>
            Animated.timing(v, { toValue: 1, duration: 240, easing: easeOutSoft, useNativeDriver: true }),
          ),
        ),
      ]);
      seq.start();
    } else {
      anims.forEach((v) => v.setValue(0));
    }
    return () => {
      // Stop pending stagger when the drawer closes early.
      anims.forEach((v) => v.stopAnimation());
    };
  }, [open, anims]);

  const panStart = useRef(0);
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dx < -6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderGrant: () => {
        panStart.current = Number((progress as any)._value ?? 1);
      },
      onPanResponderMove: (_e, g) => {
        const next = clampNum(panStart.current + g.dx / Math.max(220, drawerW), 0, 1);
        progress.setValue(next);
      },
      onPanResponderRelease: (_e, g) => {
        const v = Number((progress as any)._value ?? 1);
        if (v < 0.62 || g.vx < -0.4) onClose();
        else Animated.timing(progress, { toValue: 1, duration: 200, easing: easeOutSoft, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => {
        Animated.timing(progress, { toValue: 1, duration: 200, easing: easeOutSoft, useNativeDriver: true }).start();
      },
    }),
  ).current;

  const goTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (goTimer.current) clearTimeout(goTimer.current);
    },
    [],
  );

  const runLater = (fn: () => void, delay = 160) => {
    if (goTimer.current) clearTimeout(goTimer.current);
    goTimer.current = setTimeout(() => {
      goTimer.current = null;
      fn();
    }, delay);
  };

  const go = (route: any, params?: any) => {
    onClose();
    runLater(() => navigate(route, params));
  };
  const goTab = (screen: string) => go('Main', { screen });
  const ic = (color: string) => ({ size: 19, color, strokeWidth: 2 }) as const;

  indexRef.current = 0;
  const nextAnim = () => {
    const i = Math.min(indexRef.current, STAGGER_POOL - 1);
    indexRef.current += 1;
    return anims[i];
  };
  const Stagger = ({ children, style }: { children: React.ReactNode; style?: any }) => {
    const a = nextAnim();
    return (
      <Animated.View
        style={[
          style,
          {
            opacity: a,
            transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }],
          },
        ]}
      >
        {children}
      </Animated.View>
    );
  };

  const Row = ({
    icon, label, onPress, tint, active,
  }: { icon: React.ReactNode; label: string; onPress: () => void; tint?: string; active?: boolean }) => (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row', alignItems: 'center', gap: 12,
          paddingVertical: 11, paddingHorizontal: 10, borderRadius: nestedRadius(16, 4),
          backgroundColor: active ? colors.accentSoft : 'transparent',
        },
        pressed && { opacity: 0.6, transform: [{ scale: 0.985 }] },
      ]}
    >
      {icon}
      <Text style={{ fontSize: 15, fontWeight: active ? '700' : '500', color: tint ?? colors.textPrimary }}>{label}</Text>
    </Pressable>
  );

  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [-(drawerW + 28), 0] });

  return (
    <Animated.View
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      {...panResponder.panHandlers}
      style={[
        {
          position: 'absolute', top: 0, left: 0, bottom: 0,
          width: drawerW,
          backgroundColor: colors.card,
          paddingTop: insets.top,
          borderTopRightRadius: nestedRadius(28, 0),
          borderBottomRightRadius: 28,
          transform: [{ translateX }],
          overflow: 'hidden',
        },
        glassShadow('xl'),
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingBottom: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Logo size={30} />
          <Text style={{ fontFamily: fonts.display, fontSize: 18, fontWeight: '700', color: colors.textPrimary }}>Spoonful</Text>
        </View>
        <Pressable
          onPress={onClose}
          style={({ pressed }) => [{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.cardBorder, opacity: pressed ? 0.7 : 1 }]}
        >
          <X size={17} color={colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }} showsVerticalScrollIndicator={false}>
        <Stagger>
          <Pressable
            onPress={() => goTab('Library')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: nestedRadius(16, 4), borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8 }}
          >
            <Search size={16} color={colors.textSecondary} />
            <Text style={{ fontSize: 14, color: colors.textSecondary }}>{t('nav.search')}</Text>
          </Pressable>
        </Stagger>

        <Stagger><DrawerLabel>{t('nav.pages')}</DrawerLabel></Stagger>
        <Stagger><Row icon={<Library {...ic(colors.accent)} />} label={t('nav.discover')} onPress={() => goTab('Library')} /></Stagger>
        <Stagger><Row icon={<ChefHat {...ic(colors.accent)} />} label={t('nav.kitchen')} onPress={() => goTab('MyRecipes')} /></Stagger>
        <Stagger><Row icon={<MessageCircle {...ic(colors.accent)} />} label={t('nav.ai')} onPress={() => goTab('Assistant')} /></Stagger>
        <Stagger><Row icon={<Flame {...ic(colors.accent)} />} label={t('nav.tracker')} onPress={() => goTab('Tracker')} /></Stagger>

        <Stagger><DrawerLabel>{t('nav.more')}</DrawerLabel></Stagger>
        <Stagger><Row icon={<Home {...ic(colors.accent)} />} label={t('nav.overview')} onPress={() => go('Dashboard')} /></Stagger>
        <Stagger><Row icon={<ShoppingCart {...ic(colors.accent)} />} label={t('nav.shopping')} onPress={() => go('Shopping')} /></Stagger>
        <Stagger><Row icon={<Palette {...ic(colors.accent)} />} label={t('nav.theme')} onPress={() => go('Theme')} /></Stagger>
        <Stagger><Row icon={<Settings {...ic(colors.accent)} />} label={t('nav.settings')} onPress={() => go('Settings')} /></Stagger>
        {myRole === 'admin' || myRole === 'mod' ? (
          <Stagger>
            <Row icon={<Shield {...ic(colors.accent)} />} label={myRole === 'admin' ? t('nav.adminPanel') : t('s.drawerModeration')} onPress={() => go('Admin')} />
          </Stagger>
        ) : null}

        <Stagger><View style={{ height: 1, backgroundColor: colors.cardBorder, marginVertical: 12 }} /></Stagger>
        <Stagger>
          <Row icon={<LogOut {...ic(colors.rose)} />} label={t('nav.signOut')} tint={colors.rose} onPress={() => { onClose(); runLater(() => signOut(), 200); }} />
        </Stagger>

        <Stagger>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 16, paddingHorizontal: 8 }}>
            {LEGAL.map((l) => (
              <Pressable key={l.page} onPress={() => go('Legal', { page: l.page })}>
                <Text style={{ fontSize: 12, color: colors.textSecondary }}>{l.label}</Text>
              </Pressable>
            ))}
          </View>
        </Stagger>
        <Stagger>
          <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 12, paddingHorizontal: 8 }}>© 2026 Spoonful</Text>
        </Stagger>
      </ScrollView>
    </Animated.View>
  );
}

function DrawerLabel({ children }: { children: React.ReactNode }) {
  return (
    <Text style={{ fontSize: 11, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase', color: colors.textSecondary, marginBottom: 2, marginLeft: 8, marginTop: 10 }}>
      {children}
    </Text>
  );
}

function EdgeOpenStrip({ onOpen }: { onOpen: () => void }) {
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dx > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_e, g) => {
        if (g.dx > 16) onOpen();
      },
    }),
  ).current;
  return <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 18 }} {...pan.panHandlers} />;
}

export function AppShellProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { width } = useWindowDimensions();
  const progress = useRef(new Animated.Value(0)).current;

  const drawerW = Math.min(352, Math.round(width * 0.86));
  // Content moves right far enough to look pushed, leaving a narrow strip.
  const shift = Math.max(0, Math.min(drawerW, Math.round(width * 0.84)));

  useEffect(() => {
    if (open) {
      Animated.timing(progress, { toValue: 1, duration: 270, easing: easeOutSoft, useNativeDriver: true }).start();
    } else {
      Animated.timing(progress, { toValue: 0, duration: 220, easing: easeInOutSoft, useNativeDriver: true }).start();
    }
  }, [open, progress]);

  const value = useMemo(
    () => ({
      open: () => setOpen(true),
      close: () => setOpen(false),
      toggle: () => setOpen((o) => !o),
    }),
    [],
  );

  const contentX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, shift] });
  const contentScale = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.985] });
  const dim = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 0.34] });

  return (
    <ShellContext.Provider value={value}>
      <View style={{ flex: 1, overflow: 'hidden', backgroundColor: colors.bg }}>
        <DrawerSheet open={open} onClose={() => setOpen(false)} progress={progress} width={width} />
        <Animated.View
          pointerEvents={open ? 'auto' : 'auto'}
          style={{
            flex: 1,
            backgroundColor: colors.bg,
            transform: [{ translateX: contentX }, { scale: contentScale }],
          }}
        >
          {children}
          <Animated.View
            pointerEvents={open ? 'auto' : 'none'}
            style={{
              position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
              backgroundColor: 'rgba(12,10,8,1)',
              opacity: dim,
            }}
          >
            <Pressable style={{ flex: 1 }} onPress={() => setOpen(false)} accessibilityLabel="Close menu" />
          </Animated.View>
        </Animated.View>
        {!open ? <EdgeOpenStrip onOpen={() => setOpen(true)} /> : null}
      </View>
    </ShellContext.Provider>
  );
}
