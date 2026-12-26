import React, { useMemo, useRef } from 'react';
import { PanResponder, View, type StyleProp, type ViewStyle } from 'react-native';

import type { HeroDragCallbacks } from './hero-drag.types';

/**
 * Web drag surface for the pull-down head. webapp/src/web/glue.ts
 * (guardPullToRefresh) already stops the page from scrolling for touches that
 * start inside [data-pull-head="1"], so a normal PanResponder gets every move.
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
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_e, g) =>
          Math.abs(g.dy) >= 7 && Math.abs(g.dy) >= Math.abs(g.dx) * 1.2,
        onMoveShouldSetPanResponder: (_e, g) =>
          Math.abs(g.dy) >= 7 && Math.abs(g.dy) >= Math.abs(g.dx) * 1.2,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => cb.current.onBegin(),
        onPanResponderMove: (_e, g) => cb.current.onMove(g.dy),
        onPanResponderRelease: (_e, g) => cb.current.onEnd(g.vy),
        onPanResponderTerminate: () => cb.current.onCancel(),
      }),
    [],
  );
  return (
    <View
      {...pan.panHandlers}
      // Must stay a prop, not a style entry: glue.ts looks for this attribute
      // on the DOM node. React Native Web hyphenates camelCase to data-pull-head.
      {...({ dataSet: { pullHead: '1' } } as any)}
      style={style}
    >
      {children}
    </View>
  );
}
