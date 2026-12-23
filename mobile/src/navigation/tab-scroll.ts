let scrollY = 0;
const listeners = new Set<(y: number) => void>();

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
