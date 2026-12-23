import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ChefHat,
  Droplets,
  Flame,
  Home,
  Library,
  MessageCircle,
  Plus,
  Scale,
  ScanLine,
  ShoppingCart,
  X,
} from 'lucide-react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors, fonts, nestedRadius, subscribeTheme } from '../theme';
import { navigate } from './rootRef';
import { openBarcode } from '../components/BarcodeHost';
import { setPendingBarcode } from '../lib/scan-bus';
import { useTranslation } from '../lib/i18n';
import { useTutorialTarget } from '../lib/tutorial';
import { resetTabScroll, subscribeTabScroll } from './tab-scroll';
import { easeOutSoft } from '../components/motion';
import { tr2 } from '../lib/hardcoded-l10n';

import { LibraryScreen } from '../screens/LibraryScreen';
import { MyRecipesScreen } from '../screens/MyRecipesScreen';
import { AssistantScreen } from '../screens/AssistantScreen';
import { TrackerScreen } from '../screens/TrackerScreen';
import { ShoppingScreen } from '../screens/ShoppingScreen';
import { HouseholdScreen } from '../screens/HouseholdScreen';

const Tab = createBottomTabNavigator();

export type RootTabScreenNames =
  | 'Library' | 'MyRecipes' | 'Assistant' | 'Tracker' | 'Shopping' | 'Household';

const ORDER: RootTabScreenNames[] = ['Library', 'MyRecipes', 'Assistant', 'Tracker', 'Shopping', 'Household'];

const ICONS: Record<RootTabScreenNames, React.ComponentType<any>> = {
  Library,
  MyRecipes: ChefHat,
  Assistant: MessageCircle,
  Tracker: Flame,
  Shopping: ShoppingCart,
  Household: Home,
};

const TAB_KEY: Record<RootTabScreenNames, string> = {
  Library: 'nav.discover',
  MyRecipes: 'nav.kitchen',
  Assistant: 'nav.ai',
  Tracker: 'nav.tracker',
  Shopping: 'nav.shopping',
  Household: 's.hhTab',
};

const SCREENS: Record<RootTabScreenNames, React.ComponentType<any>> = {
  Library: LibraryScreen,
  MyRecipes: MyRecipesScreen,
  Assistant: AssistantScreen,
  Tracker: TrackerScreen,
  Shopping: ShoppingScreen,
  Household: HouseholdScreen,
};

/** Gold progress ring for the hold gesture. Draws clockwise from 12 o'clock. */
function HoldRing({ progress }: { progress: number }) {
  const size = 46;
  const r = 20;
  const circumference = 2 * Math.PI * r;
  const dash = progress >= 1 ? 0.01 : Math.max(0.01, circumference * (1 - progress));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -1, top: -9, width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(202,138,4,0.18)" strokeWidth={2.6} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="#ca8a04"
          strokeWidth={2.6}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dash}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
    </View>
  );
}

function TabIcon({ name, focused, pressScale, pressed }: { name: RootTabScreenNames; focused: boolean; pressScale: Animated.Value; pressed: boolean }) {
  const Icon = ICONS[name];
  const scale = useRef(new Animated.Value(1)).current;
  const glow = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      Animated.timing(glow, { toValue: focused ? 1 : 0, duration: 180, useNativeDriver: true }).start();
      return;
    }
    // Focused icon lands with a small bounce; idle icons settle softly.
    const seq = focused
      ? [
          Animated.spring(scale, { toValue: 1.22, damping: 8, stiffness: 340, mass: 0.5, useNativeDriver: true }),
          Animated.spring(scale, { toValue: 1.06, damping: 11, stiffness: 260, mass: 0.6, useNativeDriver: true }),
        ]
      : [Animated.spring(scale, { toValue: 1, damping: 12, stiffness: 240, mass: 0.6, useNativeDriver: true })];
    Animated.parallel([
      Animated.sequence(seq),
      Animated.timing(glow, { toValue: focused ? 1 : 0, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [focused, scale, glow]);
  const lift = pressScale.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  return (
    <View style={{ width: 44, height: 28, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={{
          position: 'absolute',
          width: 42,
          height: 26,
          borderRadius: 13,
          backgroundColor: colors.accentSoft,
          opacity: glow,
          transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
        }}
      />
      <Animated.View style={{ transform: [{ scale }, { translateY: lift }] }}>
        <Icon size={21} strokeWidth={focused || pressed ? 2.5 : 2} color={focused ? colors.accentInk : colors.textSecondary} />
      </Animated.View>
    </View>
  );
}

function TabLabel({ name, focused }: { name: RootTabScreenNames; focused: boolean }) {
  const { t } = useTranslation();
  return (
    <Text
      style={{
        fontSize: 10,
        fontWeight: focused ? '800' : '500',
        color: focused ? colors.accentInk : colors.textSecondary,
        marginTop: 3,
      }}
      numberOfLines={1}
    >
      {t(TAB_KEY[name])}
    </Text>
  );
}

function TabButton({
  name,
  focused,
  width,
  onPress,
  onOpenShortcuts,
}: {
  name: RootTabScreenNames;
  focused: boolean;
  width: number;
  onPress: () => void;
  onOpenShortcuts: () => void;
}) {
  const { t } = useTranslation();
  const hold = useRef(new Animated.Value(0)).current;
  const holdValue = useRef(0);
  const [ringPct, setRingPct] = useState(0);
  const [holding, setHolding] = useState(false);
  const holdFired = useRef(false);
  const holdAnim = useRef<Animated.CompositeAnimation | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressScale = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const id = hold.addListener(({ value }) => {
      holdValue.current = value;
      setRingPct(value);
    });
    return () => hold.removeListener(id);
  }, [hold]);

  useEffect(() => () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdAnim.current?.stop();
  }, []);

  const isTracker = name === 'Tracker';

  const startPress = () => {
    Animated.spring(pressScale, { toValue: 1, damping: 10, stiffness: 320, mass: 0.5, useNativeDriver: true }).start();
    if (!isTracker) return;
    holdFired.current = false;
    hold.setValue(0);
    holdValue.current = 0;
    setRingPct(0);
    setHolding(true);
    holdAnim.current = Animated.timing(hold, {
      toValue: 1,
      duration: 350,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    });
    holdAnim.current.start(({ finished }) => {
      if (!finished) return;
      holdFired.current = true;
      setHolding(false);
      holdTimer.current = setTimeout(() => {
        onOpenShortcuts();
        hold.setValue(0);
        setRingPct(0);
      }, 20);
    });
  };

  const endPress = () => {
    Animated.spring(pressScale, { toValue: 0, damping: 9, stiffness: 300, mass: 0.5, useNativeDriver: true }).start();
    if (!isTracker) return;
    holdAnim.current?.stop();
    if (!holdFired.current) {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      setHolding(false);
      Animated.timing(hold, { toValue: 0, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(() => setRingPct(0));
    }
  };

  const target = useTutorialTarget(`tut-tab-${name}`, { onPress });
  const handlePress = () => {
    if (holdFired.current) {
      holdFired.current = false;
      return;
    }
    target.onPress();
  };

  return (
    <Pressable
      ref={target.ref as any}
      collapsable={false}
      onPress={handlePress}
      onPressIn={startPress}
      onPressOut={endPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      style={({ pressed }) => [
        { width, alignItems: 'center', justifyContent: 'center', paddingVertical: 1 },
        pressed && !isTracker && { opacity: 0.85 },
      ]}
    >
      <View style={{ alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 5, borderRadius: nestedRadius(18, 4) }}>
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          {isTracker && (holding || ringPct > 0) ? <HoldRing progress={ringPct} /> : null}
          <TabIcon name={name} focused={focused} pressScale={pressScale} pressed={holding} />
        </View>
        <TabLabel name={name} focused={focused} />
      </View>
    </Pressable>
  );
}

function ScrollableTabBar({
  state,
  navigation,
  onOpenShortcuts,
  onCloseShortcuts,
  onBarLayout,
  onIndexSeen,
}: any) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const itemW = Math.max(70, Math.round(width / 5));
  const scrollRef = useRef<any>(null);

  const indicatorX = useRef(new Animated.Value(state.index * itemW)).current;
  const shrink = useRef(new Animated.Value(0)).current;
  const barHeight = useRef(new Animated.Value(64 + Math.max(insets.bottom, 4))).current;

  useEffect(() => {
    onIndexSeen?.(state.index);
  }, [state.index, onIndexSeen]);

  useEffect(() => {
    Animated.spring(indicatorX, {
      toValue: state.index * itemW,
      damping: 16,
      stiffness: 190,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
    const x = Math.max(0, state.index * itemW - (width - itemW) / 2);
    scrollRef.current?.scrollTo({ x, animated: true });
  }, [state.index, itemW, width, indicatorX]);

  useEffect(() => {
    const unsub = subscribeTabScroll((y) => {
      const target = y > 28 ? 1 : y < 12 ? 0 : null;
      if (target === null) return;
      Animated.timing(shrink, { toValue: target, duration: 200, easing: easeOutSoft, useNativeDriver: false }).start();
    });
    return unsub;
  }, [shrink]);

  const pillW = Math.max(52, itemW - 16);
  const pillH = shrink.interpolate({ inputRange: [0, 1], outputRange: [52, 44] });
  const contentScale = shrink.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] });

  return (
    <View
      onLayout={(e) => onBarLayout?.(e.nativeEvent.layout.height)}
      style={{
        backgroundColor: colors.bottomBar,
        borderTopWidth: 1,
        borderTopColor: colors.cardBorder,
      }}
    >
      <Animated.View
        style={{
          height: shrink.interpolate({ inputRange: [0, 1], outputRange: [62 + Math.max(insets.bottom, 4), 50 + Math.max(insets.bottom, 4)] }),
          overflow: 'hidden',
        }}
      >
        <ScrollView
          ref={scrollRef as any}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            position: 'relative',
            paddingLeft: 6,
            paddingRight: 6,
            paddingTop: 5,
            paddingBottom: Math.max(insets.bottom, 4),
          }}
        >
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 5,
              left: 0,
              width: pillW,
              height: pillH,
              borderRadius: 18,
              backgroundColor: colors.accentSoft,
              borderWidth: 1,
              borderColor: colors.accentBorder,
              transform: [{ translateX: Animated.add(indicatorX, 6 + 8) }],
            }}
          />
          <Animated.View style={{ flexDirection: 'row', transform: [{ scale: contentScale }] }}>
            {state.routes.map((route: any, index: number) => {
              const focused = state.index === index;
              const name = route.name as RootTabScreenNames;
              return (
                <TabButton
                  key={route.key}
                  name={name}
                  focused={focused}
                  width={itemW}
                  onOpenShortcuts={onOpenShortcuts}
                  onPress={() => {
                    onCloseShortcuts?.();
                    const ev = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                    if (!focused && !ev.defaultPrevented) navigation.navigate(route.name);
                    else if (focused) scrollRef.current?.scrollTo({ x: Math.max(0, index * itemW - (width - itemW) / 2), animated: true });
                  }}
                />
              );
            })}
          </Animated.View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

function TrackerShortcuts({
  open,
  bottom,
  onClose,
}: {
  open: boolean;
  bottom: number;
  onClose: () => void;
}) {
  const { t, lang } = useTranslation();
  const card = useRef(new Animated.Value(0)).current;
  const items = useRef([0, 1, 2, 3].map(() => new Animated.Value(0))).current;
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      card.setValue(0);
      items.forEach((v) => v.setValue(0));
      Animated.parallel([
        Animated.spring(card, { toValue: 1, damping: 15, stiffness: 240, mass: 0.7, useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(90),
          Animated.stagger(
            45,
            items.map((v) => Animated.timing(v, { toValue: 1, duration: 200, easing: easeOutSoft, useNativeDriver: true })),
          ),
        ]),
      ]).start();
    } else if (mounted) {
      Animated.timing(card, { toValue: 0, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => setMounted(false));
    }
  }, [open, card, items, mounted]);

  if (!mounted) return null;

  const goTracker = (params: Record<string, any>) => {
    onClose();
    navigate('Main', { screen: 'Tracker', params: { ...params, nonce: Date.now() } } as any);
  };

  const actions = [
    {
      key: 'meal',
      label: tr2('Mahlzeit', 'Meal', lang),
      Icon: Plus,
      onPress: () => goTracker({ openForm: true }),
    },
    {
      key: 'water',
      label: t('x.water'),
      Icon: Droplets,
      onPress: () => goTracker({ tab: 'water' }),
    },
    {
      key: 'weight',
      label: tr2('Gewicht', 'Weight', lang),
      Icon: Scale,
      onPress: () => goTracker({ tab: 'weight' }),
    },
    {
      key: 'barcode',
      label: 'Barcode',
      Icon: ScanLine,
      onPress: () => {
        onClose();
        openBarcode({
          accept: 'numeric',
          onCode: (code) => {
            setPendingBarcode(code);
            navigate('Main', { screen: 'Tracker', params: { tab: 'barcode', nonce: Date.now() } } as any);
          },
        });
      },
    },
  ];

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 60 }}>
      <Animated.View
        pointerEvents="auto"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom,
          backgroundColor: 'rgba(15,23,42,1)',
          opacity: card.interpolate({ inputRange: [0, 1], outputRange: [0, 0.42] }),
        }}
      >
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={t('common.close')} />
      </Animated.View>
      <Animated.View
        pointerEvents="auto"
        style={{
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: bottom + 8,
          backgroundColor: '#ffffff',
          borderRadius: nestedRadius(28, 10),
          padding: 14,
          borderWidth: 1,
          borderColor: 'rgba(0,0,0,0.06)',
          shadowColor: '#1c1917',
          shadowOpacity: 0.22,
          shadowRadius: 30,
          shadowOffset: { width: 0, height: 16 },
          elevation: 12,
          opacity: card,
          transform: [
            { translateY: card.interpolate({ inputRange: [0, 1], outputRange: [34, 0] }) },
            { scale: card.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
          ],
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4, paddingBottom: 10 }}>
          <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: '#f5ede0', alignItems: 'center', justifyContent: 'center' }}>
            <Flame size={17} color="#92400e" strokeWidth={2.3} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 17, fontWeight: '800', color: '#1c1917' }}>{t('nav.tracker')}</Text>
            <Text style={{ fontSize: 11.5, fontWeight: '600', color: '#78716c', marginTop: 1 }}>{t('tracker.today')}</Text>
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            style={({ pressed }) => [{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f1ea', opacity: pressed ? 0.7 : 1 }]}
          >
            <X size={16} color="#57534e" strokeWidth={2.2} />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {actions.map((action, i) => {
            const a = items[i];
            return (
              <Animated.View
                key={action.key}
                style={{
                  width: '48%',
                  flexGrow: 1,
                  opacity: a,
                  transform: [
                    { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
                    { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
                  ],
                }}
              >
                <Pressable
                  onPress={action.onPress}
                  style={({ pressed }) => [{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 9,
                    borderRadius: nestedRadius(18, 5),
                    backgroundColor: pressed ? '#f5ede0' : '#faf7f2',
                    borderWidth: 1,
                    borderColor: 'rgba(120,90,50,0.10)',
                    paddingHorizontal: 11,
                    paddingVertical: 12,
                    transform: pressed ? [{ scale: 0.97 }] : undefined,
                  }]}
                >
                  <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: '#f5ede0', alignItems: 'center', justifyContent: 'center' }}>
                    <action.Icon size={15} color="#92400e" strokeWidth={2.4} />
                  </View>
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, fontWeight: '700', color: '#292524' }}>{action.label}</Text>
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      </Animated.View>
    </View>
  );
}

export function RootTabs() {
  const insets = useSafeAreaInsets();
  const [barHeight, setBarHeight] = useState(64 + Math.max(insets.bottom, 4));
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const lastIndex = useRef<number | null>(null);

  const tabBar = useMemo(
    () => (props: any) => {
      const index = props.state.index;
      void index;
      return (
        <ScrollableTabBar
          {...props}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onCloseShortcuts={() => setShortcutsOpen(false)}
          onBarLayout={(h: number) => {
            if (h > 0 && Math.abs(h - barHeight) > 1) setBarHeight(h);
          }}
          onIndexSeen={(i: number) => {
            if (lastIndex.current !== null && lastIndex.current !== i) {
              resetTabScroll();
              setShortcutsOpen(false);
            }
            lastIndex.current = i;
          }}
        />
      );
    },
    [shortcutsOpen, barHeight],
  );

  return (
    <View style={{ flex: 1 }}>
      <Tab.Navigator
        tabBar={tabBar}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: 'transparent' },
          animation: 'shift',
        }}
      >
        {ORDER.map((name) => (
          <Tab.Screen key={name} name={name} component={SCREENS[name]} />
        ))}
      </Tab.Navigator>
      <TrackerShortcuts open={shortcutsOpen} bottom={barHeight} onClose={() => setShortcutsOpen(false)} />
    </View>
  );
}

export default RootTabs;
