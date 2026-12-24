import { useTranslation } from '../lib/i18n';
import { themeText, themeUi } from '../lib/i18n-theme';
import React, { useEffect, useRef } from 'react';
import { Animated, Dimensions, Easing, Pressable, ScrollView, Text, View } from 'react-native';
import { Check, Moon, Sun } from 'lucide-react-native';
import { getThemeId, themes } from '../theme';
import { colors, fonts, nestedRadius } from '../theme';
import { startThemeInk } from '../components/ThemeInk';
import { easeOutSoft } from '../components/motion';
import { Page } from '../navigation/Shell';
import { GlassCard, PageHeader } from '../components/ui';
import { useSyncExternalStore } from 'react';
import { subscribeTheme } from '../theme';

function useThemeId(): string {
  return useSyncExternalStore(subscribeTheme, getThemeId, getThemeId);
}

export function ThemeScreen() {
  const selected = useThemeId();
  const { t, lang } = useTranslation();
  return (
    <Page>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 0, paddingBottom: 32 }}>
        <PageHeader
          eyebrow={themeUi(lang, 'personalize')}
          title={t('s.xChooseTheme')}
          subtitle={t('s.xChooseThemeSub')}
        />

        <View style={{ flexDirection: 'row', gap: 12, marginBottom: 16 }}>
          <View style={pillRow}>
            <Sun size={15} color={colors.accentInk} />
            <Text style={{ fontSize: 13, color: colors.textPrimary }}>{themeUi(lang, 'light')}</Text>
          </View>
          <View style={pillRow}>
            <Moon size={15} color={colors.accentInk} />
            <Text style={{ fontSize: 13, color: colors.textPrimary }}>{themeUi(lang, 'dark')}</Text>
          </View>
        </View>

        {themes.map((theme) => {
          const active = selected === theme.id;
          return (
            <ThemeRow
              key={theme.id}
              active={active}
              themeId={theme.id}
              accent={theme.accent}
              accentText={theme.accentText}
            >
              <GlassCard
                pad={14}
                radius={20}
                variant="solid"
                style={[
                  { marginBottom: 12, borderWidth: active ? 2 : 1, borderColor: active ? theme.accent : colors.cardBorder },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', gap: 6, flex: 1 }}>
                    {theme.colors.map((c, i) => (
                      <View key={i} style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)' }} />
                    ))}
                  </View>
                  {active ? (
                    <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center' }}>
                      <Check size={15} color={theme.accentText} strokeWidth={3} />
                    </View>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: colors.textPrimary, fontFamily: fonts.display }}>{themeText(lang, theme.id, 'name', theme.name)}</Text>
                    <Text numberOfLines={1} style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>{themeText(lang, theme.id, 'tag', theme.tagline)}</Text>
                  </View>
                  <View style={{ height: 34, flex: 0.7, borderRadius: nestedRadius(20, 12), backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.cardBorder }} />
                  <View style={{ width: 30, height: 34, borderRadius: nestedRadius(20, 12), backgroundColor: theme.accent }} />
                </View>
              </GlassCard>
            </ThemeRow>
          );
        })}
      </ScrollView>
    </Page>
  );
}

function ThemeRow({
  children,
  active,
  themeId,
}: {
  children: React.ReactNode;
  active: boolean;
  themeId: string;
  accent: string;
  accentText: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const check = useRef(new Animated.Value(active ? 1 : 0)).current;
  const box = useRef<any>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);

  const measure = () => {
    const node = box.current;
    if (node?.measureInWindow) {
      node.measureInWindow((x: number, y: number, w: number, h: number) => {
        if (w > 0 && h > 0) origin.current = { x: x + w / 2, y: y + h / 2 };
      });
    }
  };

  const handlePress = () => {
    if (origin.current) {
      startThemeInk(themeId, origin.current);
      return;
    }
    const win = Dimensions.get('window');
    const center = { x: win.width / 2, y: win.height / 2 };
    const node = box.current;
    if (node?.measureInWindow) {
      node.measureInWindow((x: number, y: number, w: number, h: number) => {
        startThemeInk(themeId, w > 0 && h > 0 ? { x: x + w / 2, y: y + h / 2 } : center);
      });
      return;
    }
    startThemeInk(themeId, center);
  };
  useEffect(() => {
    Animated.spring(check, {
      toValue: active ? 1 : 0,
      damping: 11,
      stiffness: 280,
      mass: 0.55,
      useNativeDriver: true,
    }).start();
  }, [active, check]);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        ref={box as any}
        onPress={handlePress}
        onPressIn={() => {
          measure();
          Animated.spring(scale, { toValue: 0.975, damping: 14, stiffness: 360, mass: 0.5, useNativeDriver: true }).start();
        }}
        onPressOut={() => {
          Animated.spring(scale, { toValue: 1, damping: 8, stiffness: 300, mass: 0.55, useNativeDriver: true }).start();
        }}
      >
        <Animated.View style={{ opacity: 1, transform: [{ translateY: check.interpolate({ inputRange: [0, 1], outputRange: [0, 0] }) }] }}>
          {children}
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

function buildPillRow() {
  return {
    flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6,
    borderRadius: 999, borderWidth: 1, borderColor: colors.cardBorder,
    backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 6,
  };
}
let pillRow = buildPillRow();
subscribeTheme(() => { pillRow = buildPillRow(); });
