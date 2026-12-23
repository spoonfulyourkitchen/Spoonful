import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, readableText } from '../theme';
import { easeOutSoft } from './motion';

/**
 * Square action button with a short, clean press feedback:
 * the surface fills with the accent colour, the icon pops and a soft ring
 * spreads out. Keeps the filled state while `active` is true.
 */
export function PressFillButton({
  renderIcon,
  onPress,
  active = false,
  activeColor,
  inactiveColor,
  inactiveIconColor,
  accessibilityLabel,
  disabled,
  fluid = false,
  size = 50,
  radius = 15,
  style,
}: {
  renderIcon: (color: string, active: boolean) => React.ReactNode;
  onPress?: () => void;
  active?: boolean;
  activeColor?: string;
  inactiveColor?: string;
  inactiveIconColor?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  /** Fill the available width of the parent instead of a fixed square. */
  fluid?: boolean;
  size?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const fillColor = activeColor ?? colors.accent;
  const activeIcon = readableText(fillColor);
  const fill = useRef(new Animated.Value(active ? 1 : 0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const ripple = useRef(new Animated.Value(0)).current;
  const prevActive = useRef(active);

  useEffect(() => {
    if (active === prevActive.current) return;
    prevActive.current = active;
    if (active) {
      fill.stopAnimation();
      ripple.stopAnimation();
      fill.setValue(0);
      ripple.setValue(0);
      Animated.parallel([
        Animated.timing(fill, { toValue: 1, duration: 170, easing: easeOutSoft, useNativeDriver: true }),
        Animated.sequence([
          Animated.spring(pop, { toValue: 1.26, damping: 8, stiffness: 340, mass: 0.55, useNativeDriver: true }),
          Animated.spring(pop, { toValue: 0.94, damping: 10, stiffness: 300, mass: 0.55, useNativeDriver: true }),
          Animated.spring(pop, { toValue: 1, damping: 11, stiffness: 240, mass: 0.6, useNativeDriver: true }),
        ]),
        Animated.timing(ripple, { toValue: 1, duration: 430, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]).start();
    } else {
      Animated.timing(fill, { toValue: 0, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    }
  }, [active, fill, pop, ripple]);

  const pressIn = () => {
    Animated.spring(scale, { toValue: 0.9, damping: 14, stiffness: 420, mass: 0.5, useNativeDriver: true }).start();
    if (!active) {
      fill.stopAnimation();
      Animated.timing(fill, { toValue: 1, duration: 125, easing: easeOutSoft, useNativeDriver: true }).start();
    }
    pop.stopAnimation();
    Animated.sequence([
      Animated.spring(pop, { toValue: 1.16, damping: 9, stiffness: 380, mass: 0.5, useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, damping: 10, stiffness: 300, mass: 0.6, useNativeDriver: true, delay: 40 }),
    ]).start();
  };

  const pressOut = () => {
    Animated.spring(scale, { toValue: 1, damping: 8, stiffness: 320, mass: 0.55, useNativeDriver: true }).start();
    if (!active) {
      fill.stopAnimation();
      Animated.timing(fill, {
        toValue: 0,
        delay: 110,
        duration: 220,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    }
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={pressIn}
      onPressOut={pressOut}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={style}
    >
      <Animated.View
        style={{
          width: fluid ? '100%' : size,
          height: size,
          borderRadius: radius,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 1,
          borderColor: colors.cardBorder,
          backgroundColor: inactiveColor ?? colors.card,
          transform: [{ scale }],
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            borderRadius: radius,
            backgroundColor: fillColor,
            opacity: fill,
            transform: [
              { scale: fill.interpolate({ inputRange: [0, 0.65, 1], outputRange: [0.62, 1.03, 1] }) },
            ],
          }}
        />
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: size,
            height: size,
            borderRadius: radius,
            borderWidth: 2,
            borderColor: fillColor,
            opacity: ripple.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.5, 0] }),
            transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.84, 1.4] }) }],
          }}
        />
        <Animated.View style={{ alignItems: 'center', justifyContent: 'center', transform: [{ scale: pop }] }}>
          <Animated.View style={{ opacity: fill.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
            {renderIcon(inactiveIconColor ?? colors.textPrimary, false)}
          </Animated.View>
          <View pointerEvents="none" style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View style={{ opacity: fill }}>
              {renderIcon(activeIcon, true)}
            </Animated.View>
          </View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

export default PressFillButton;
