import React, { useMemo, useRef } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import type { HeroDragCallbacks } from './hero-drag.types';

/**
 * Native drag surface for the pull-down head.
 *
 * The pan is a native gesture recognizer, so it takes the gesture before the
 * surrounding ScrollView/FlatList intercepts the touch. A JS PanResponder
 * claims too late on a fast pull: the head then only followed after the finger
 * had been held still for a moment, and the list tried to scroll instead.
 */
export function HeroDrag({
  callbacks,
  style,
  children,
}: {
  callbacks: HeroDragCallbacks;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const cb = useRef(callbacks);
  cb.current = callbacks;
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        // Activate before the ScrollView touch slop (8 dp) so the native
        // scroll never wins a vertical pull. A horizontal move fails the pan,
        // which keeps the meal chip row swipe on the same head.
        .activeOffsetY([-5, 5])
        .failOffsetX([-14, 14])
        .onStart(() => cb.current.onBegin())
        .onUpdate((e) => cb.current.onMove(e.translationY))
        .onEnd((e, success) => {
          if (success) cb.current.onEnd(e.velocityY / 1000);
          else cb.current.onCancel();
        })
        // onFinalize always runs after onEnd. Both paths end in the same
        // guarded finish, so the head can never stay stuck between two
        // groups even when the end callback is missed.
        .onFinalize((e, success) => {
          if (success) cb.current.onEnd(e.velocityY / 1000);
          else cb.current.onCancel();
        }),
    [],
  );
  return (
    <GestureDetector gesture={pan}>
      <View style={style}>{children}</View>
    </GestureDetector>
  );
}
