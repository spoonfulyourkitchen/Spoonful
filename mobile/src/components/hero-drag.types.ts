/**
 * Callbacks of the pull-down head drag. The web and the native build use
 * different gesture surfaces (DOM touch events vs. a native pan recognizer)
 * but drive the same pull logic in ExpandableHero.
 */
export type HeroDragCallbacks = {
  /** The drag owns the finger. */
  onBegin: () => void;
  /** Vertical drag distance since touch-down, in dp. */
  onMove: (dy: number) => void;
  /** Drag ended; velocity in dp/ms (same unit as PanResponder's vy). */
  onEnd: (vy: number) => void;
  /** Drag was cancelled before release. */
  onCancel: () => void;
};
