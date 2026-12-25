import { useEffect } from 'react';

let scrollY = 0;
const listeners = new Set<(y: number) => void>();
const topListeners = new Set<() => void>();

export function reportTabScroll(value: number): void {
  const next = Math.max(0, Number(value) || 0);
  if (Math.abs(next - scrollY) < 1) return;
  scrollY = next;
  listeners.forEach((fn) => fn(next));
}

export function resetTabScroll(): void {
  if (scrollY === 0) return;
  scrollY = 0;
  listeners.forEach((fn) => fn(0));
}

export function subscribeTabScroll(fn: (y: number) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function tabScrollHandler(event: any): void {
  reportTabScroll(event?.nativeEvent?.contentOffset?.y ?? 0);
}

/** Tapping the tab that is already open scrolls that page back to the top. */
export function requestTabScrollTop(): void {
  topListeners.forEach((fn) => fn());
}

export function useScrollTopOnTabPress(
  ref: { current: any },
  kind: 'scroll' | 'flat' = 'scroll',
): void {
  useEffect(() => {
    const fn = () => {
      const node = ref.current;
      if (!node) return;
      if (kind === 'flat' && typeof node.scrollToOffset === 'function') {
        node.scrollToOffset({ offset: 0, animated: true });
      } else if (typeof node.scrollTo === 'function') {
        node.scrollTo({ y: 0, animated: true });
      }
    };
    topListeners.add(fn);
    return () => {
      topListeners.delete(fn);
    };
  }, [ref, kind]);
}
