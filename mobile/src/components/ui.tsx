import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { Menu, Search } from 'lucide-react-native';

import { colors, fonts, glassShadow, nestedRadius, readableText, rgbaHelper, mutedOn } from '../theme';
import { useConnectivity } from '../lib/offline';
import { useTranslation } from '../lib/i18n';
import { useAppShell } from '../navigation/Shell';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Radius = number | 'full';

function radiusOf(r: Radius): number {
  return r === 'full' ? 999 : r;
}

export function GlassCard({
  children,
  variant = 'glass',
  pad = 16,
  radius = 22,
  style,
  visible = true,
}: {
  children: React.ReactNode;
  variant?: 'glass' | 'glassDark' | 'solid';
  pad?: number;
  radius?: Radius;
  style?: StyleProp<ViewStyle>;

  visible?: boolean;
}) {
  if (!visible) return null;

  

  const bg = variant === 'glassDark' && !colors.dark ? '#1e293b' : colors.card;
  const highlight = 'transparent';
  const border = colors.cardBorder;
  return (
    <View
      style={[
        {
          backgroundColor: bg,
          borderRadius: radiusOf(radius),
          borderWidth: 1,
          borderColor: border,
          borderTopColor: highlight,
          padding: pad,
          overflow: 'hidden',
        },
        glassShadow(variant === 'solid' ? 'sm' : 'md'),
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function PressScale({
  children,
  onPress,
  onLongPress,
  disabled,
  style,
  hitSlop,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  hitSlop?: number;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        { opacity: disabled ? 0.45 : 1 },
        pressed && !disabled ? { transform: [{ scale: 0.97 }] } : null,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

export function AppButton({
  label,
  onPress,
  disabled,
  busy,
  variant = 'accent',
  icon,
  style,
  labelStyle,
}: {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  busy?: boolean;
  variant?: 'accent' | 'dark' | 'ghost' | 'danger';
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  labelStyle?: object;
}) {
  const palettes: Record<string, { bg: string; fg: string; border?: string; pressedBg: string }> = {
    accent: { bg: colors.accent, fg: colors.accentText, pressedBg: colors.darkButtonPressed },
    dark: { bg: colors.darkButton, fg: colors.darkButtonText, pressedBg: colors.darkButtonPressed },
    ghost: { bg: colors.card, fg: colors.textPrimary, border: colors.cardBorder, pressedBg: colors.surfaceMuted },
    danger: { bg: 'rgba(225,29,72,0.1)', fg: colors.rose, border: colors.roseBg, pressedBg: colors.roseBg },
  };
  const p = palettes[variant];
  // While busy, the button becomes its own progress bar (a sheen slides across).
  const sheen = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!busy) return;
    sheen.setValue(0);
    const loop = Animated.loop(
      Animated.timing(sheen, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [busy, sheen]);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        { opacity: disabled || (busy && variant === 'ghost') ? 0.5 : 1 },
        pressed && !disabled && !busy ? { transform: [{ scale: 0.97 }] } : null,
        style,
      ]}
    >
      {({ pressed }) => (
        <View
          style={[
            {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: pressed ? p.pressedBg : p.bg,
              borderRadius: 999,
              paddingVertical: 14,
              paddingHorizontal: 18,
              borderWidth: p.border ? 1 : 0,
              borderColor: p.border,
              overflow: 'hidden',
            },
            variant === 'dark' && glassShadow('sm'),
            variant === 'accent' && { shadowColor: colors.accent, shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
          ]}
        >
          {busy ? (
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                width: '45%',
                backgroundColor: rgbaHelper(p.fg, 0.16),
                transform: [{
                  translateX: sheen.interpolate({ inputRange: [0, 1], outputRange: [-140, 420] }),
                }],
              }}
            />
          ) : null}
          {busy ? <ActivityIndicator color={p.fg} size="small" /> : icon}
          <Text numberOfLines={1} style={[{ color: p.fg, fontWeight: '700', fontSize: 16 }, labelStyle]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function PrimaryButton({ label, onPress, disabled, style }: { label: string; onPress?: () => void; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  return <AppButton label={label} onPress={onPress} disabled={disabled} variant="dark" style={style} />;
}

export function Chip({
  label,
  active,
  onPress,
  onLongPress,
  tone = 'accent',
  icon,
  style,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  tone?: 'accent' | 'neutral' | 'rose' | 'green';
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const activeBg = tone === 'rose' ? colors.rose : tone === 'green' ? colors.success : colors.accent;
  const activeFg = tone === 'accent' ? colors.accentText : readableText(activeBg);
  const chip = (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          borderRadius: 999,
          paddingHorizontal: 13,
          paddingVertical: 7,
          borderWidth: 1,
          borderColor: active ? 'transparent' : colors.cardBorder,
          backgroundColor: active ? activeBg : colors.card,
        },
        style,
      ]}
    >
      {icon}
      <Text
        style={{
          fontSize: 13,
          fontWeight: '600',
          color: active ? activeFg : colors.textSecondary,
        }}
      >
        {label}
      </Text>
    </View>
  );
  if (!onPress) return chip;
  return (
    <PressScale onPress={onPress} onLongPress={onLongPress} hitSlop={4}>
      {chip}
    </PressScale>
  );
}

export const Pill = Chip;

export function TextField(
  props: TextInputProps & { label?: string; icon?: React.ReactNode; inputStyle?: object },
) {
  const { label, icon, inputStyle, style, ...rest } = props;
  return (
    <View style={[{ marginBottom: 14 }, style as StyleProp<ViewStyle>]}>
      {

}
      <View style={{ minHeight: 17, justifyContent: 'center' }}>
        {label ? (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={{ fontSize: 12, fontWeight: '700', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.6, alignSelf: 'flex-start', paddingBottom: 4 }}
          >
            {label}
          </Text>
        ) : null}
      </View>
      <View
        style={[
          styles.inputWrap,
          { backgroundColor: colors.card, borderColor: colors.cardBorder, borderRadius: nestedRadius(16, 3) },
        ]}
      >
        {icon ? <View style={{ marginRight: 8 }}>{icon}</View> : null}
        <TextInput
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.textPrimary }, inputStyle, { backgroundColor: 'transparent' }]}
          {...rest}/>
      </View>
    </View>
  );
}

export function SearchField({
  value,
  onChangeText,
  placeholder,
  autoFocus,
  iconRight,
  onIconRightPress,
  style,
  onFocus,
  onBlur,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  iconRight?: React.ReactNode;
  onIconRightPress?: () => void;
  style?: StyleProp<ViewStyle>;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  const focus = useRef(new Animated.Value(autoFocus ? 1 : 0)).current;
  const animate = (to: number) => {
    Animated.spring(focus, { toValue: to, damping: 15, stiffness: 240, mass: 0.6, useNativeDriver: true }).start();
  };
  return (
    <Animated.View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.cardBorder,
          borderRadius: 14,
          paddingHorizontal: 12,
          transform: [{ scale: focus.interpolate({ inputRange: [0, 1], outputRange: [1, 1.015] }) }],
        },
        style,
      ]}
    >
      <Animated.View style={{ transform: [{ scale: focus.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }] }}>
        <Search color={colors.textSecondary} size={18} strokeWidth={2.2} />
      </Animated.View>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? 'Search'}
        placeholderTextColor={colors.textMuted}
        autoFocus={autoFocus}
        onFocus={() => { animate(1); onFocus?.(); }}
        onBlur={() => { animate(0); onBlur?.(); }}
        style={{ flex: 1, paddingVertical: 12, fontSize: 16, color: colors.textPrimary, backgroundColor: 'transparent' }}/>
      {iconRight ? (
        <Pressable onPress={onIconRightPress} hitSlop={8}>
          {iconRight}
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

export function MenuOrb({ tone = 'dark', style }: { tone?: 'dark' | 'light'; style?: StyleProp<ViewStyle> }) {
  const { toggle } = useAppShell();
  const fg = tone === 'dark' ? readableText(colors.darkButton) : colors.textPrimary;
  return (
    <Pressable
      onPress={toggle}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Menu"
      style={({ pressed }) => [
        {
          width: 40,
          height: 40,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: tone === 'dark' ? rgbaHelper(fg, 0.14) : colors.card,
          borderWidth: tone === 'dark' ? 0 : 1,
          borderColor: colors.cardBorder,
          opacity: pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      <Menu size={20} color={fg} strokeWidth={2.2} />
    </Pressable>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  subtitleNode,
  style,
  right,
  leading,
  children,
  bleed = 18,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  subtitleNode?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  right?: React.ReactNode;
  leading?: React.ReactNode;
  children?: React.ReactNode;
  bleed?: number;
}) {
  const conn = useConnectivity();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const fg = readableText(colors.darkButton);
  return (
    <View
      style={[
        {
          marginHorizontal: -bleed,
          marginBottom: 18,
          backgroundColor: colors.darkButton,
          paddingTop: insets.top + 14,
          paddingBottom: 24,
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
          <Text selectable={false} numberOfLines={1} style={{ flex: 1, fontSize: 11, fontWeight: '900', letterSpacing: 1.2, textTransform: 'uppercase', color: mutedOn(colors.darkButton, fg, 0.72) }}>
            {eyebrow}
          </Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {conn === 'offline' ? (
          <View style={{ borderRadius: 999, backgroundColor: rgbaHelper(fg, 0.14), paddingHorizontal: 9, paddingVertical: 4 }}>
            <Text style={{ fontSize: 10, fontWeight: '800', letterSpacing: 0.4, color: rgbaHelper(fg, 0.9) }}>{t('s.offlineLabel')}</Text>
          </View>
        ) : null}
        {right}
        <MenuOrb />
      </View>

      <Text selectable={false} style={{ fontFamily: fonts.display, fontSize: 30, lineHeight: 35, fontWeight: '900', color: fg, marginTop: 10 }}>
        {title}
      </Text>

      {subtitleNode ? (
        <View style={{ marginTop: 6 }}>{subtitleNode}</View>
      ) : subtitle ? (
        <Text selectable={false} style={{ fontSize: 13.5, lineHeight: 20, color: mutedOn(colors.darkButton, fg, 0.78), marginTop: 6 }}>{subtitle}</Text>
      ) : null}

      {children ? <View style={{ marginTop: 16 }}>{children}</View> : null}
    </View>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        backgroundColor: colors.card,
        padding: 3,
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <PressScale key={o.value} onPress={() => onChange(o.value)} style={{ flex: 1 }}>
            <View
              style={{
                paddingVertical: 9,
                borderRadius: 9,
                alignItems: 'center',
                backgroundColor: active ? colors.darkButton : 'transparent',
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '600', color: active ? readableText(colors.darkButton) : colors.textSecondary }}>{o.label}</Text>
            </View>
          </PressScale>
        );
      })}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24 }}>
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.accentSoft,
          marginBottom: 12,
        }}
      >
        {icon}
      </View>
      <Text style={{ fontSize: 18, fontWeight: '700', color: colors.textPrimary, textAlign: 'center' }}>{title}</Text>
      {body ? (
        <Text style={{ fontSize: 14, lineHeight: 21, color: colors.textSecondary, textAlign: 'center', marginTop: 6, maxWidth: 320 }}>
          {body}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: 16, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.cardBorder, marginVertical: 12 }, style]} />;
}

export function SectionLabel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Text style={[{ fontSize: 12, fontWeight: '700', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }, style]}>
      {children}
    </Text>
  );
}

export function InfoBox({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', paddingVertical: 10 }}>
      <Text style={{ fontSize: 17, fontWeight: '800', color: accent ? colors.accentInk : colors.textPrimary }}>{value}</Text>
      <Text style={{ fontSize: 11, color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 3 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    

    minHeight: 46,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
  },
});
