import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'spoonful:tracker-local:v1';

export type WeightEntry = { id: string; kg: number; at: number; synced: boolean };

type Store = {
  day: string;
  // Total confirmed on the server.
  serverMl: number;
  // Amounts of the water entries that are confirmed on the server, oldest
  // first. The minus button removes the last entry, so the local value must
  // know its size instead of always subtracting 250 ml.
  history: number[];
  // Additions that are not confirmed by the server yet.
  pending: number[];
  // Undos that are not confirmed by the server yet.
  pendingRemoves: number[];
  weights: WeightEntry[];
};

const today = () => new Date().toISOString().slice(0, 10);

const numberList = (value: unknown, min = -Infinity): number[] =>
  Array.isArray(value) ? value.map(Number).filter((n) => Number.isFinite(n) && n >= min) : [];

let store: Store = { day: today(), serverMl: 0, history: [], pending: [], pendingRemoves: [], weights: [] };
let loaded = false;
const listeners = new Set<() => void>();

let waterSnapshot = {
  totalMl: 0,
  serverMl: 0,
  pendingMl: 0,
  pending: [] as number[],
  pendingRemoves: [] as number[],
};
let weightSnapshot: WeightEntry[] = [];

function recompute() {
  const pendingMl = store.pending.reduce((s, n) => s + n, 0);
  const removedMl = store.pendingRemoves.reduce((s, n) => s + n, 0);
  waterSnapshot = {
    totalMl: Math.max(0, store.serverMl + pendingMl - removedMl),
    serverMl: store.serverMl,
    pendingMl,
    pending: store.pending,
    pendingRemoves: store.pendingRemoves,
  };
  weightSnapshot = [...store.weights].sort((a, b) => b.at - a.at);
}

function emit() {
  listeners.forEach((fn) => fn());
}

function persist() {
  try {
    void AsyncStorage.setItem(KEY, JSON.stringify(store));
  } catch {}
}

function apply(patch: Partial<Store>) {
  store = { ...store, ...patch };
  recompute();
  persist();
  emit();
}

export function subscribeTrackerLocal(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function hydrateTrackerLocal(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        store = {
          day: typeof parsed.day === 'string' ? parsed.day : today(),
          serverMl: Number(parsed.serverMl) || 0,
          history: numberList(parsed.history, 1),
          pending: numberList(parsed.pending, 1),
          pendingRemoves: numberList(parsed.pendingRemoves, 1),
          weights: Array.isArray(parsed.weights) ? parsed.weights.filter((w: any) => w && Number.isFinite(Number(w.kg))) : [],
        };
      }
    }
    if (store.day !== today()) store = { ...store, day: today(), serverMl: 0, history: [], pendingRemoves: [] };
  } catch {}
  recompute();
  emit();
}

export function getWaterLocal() {
  return waterSnapshot;
}

export function addWaterLocal(ml: number) {
  const value = Math.max(50, Math.min(2000, Math.round(ml)));
  apply({ pending: [...store.pending, value] });
}

// Removes the most recent addition (local, queued or synced) and returns its
// size in ml (0 when there is nothing to undo).
export function undoWaterLocal(): number {
  const stack = [...store.history, ...store.pending];
  let amount = stack.length ? stack[stack.length - 1] : 0;
  if (!amount && store.serverMl > 0) amount = Math.min(250, store.serverMl);
  if (!amount) return 0;
  apply({ pendingRemoves: [...store.pendingRemoves, amount] });
  return amount;
}

// Called when the server query delivered the exact current list of entries.
export function waterServerTotal(totalMl: number, amounts?: number[]) {
  const value = Number(totalMl);
  if (!Number.isFinite(value)) return;
  if (store.pending.length || store.pendingRemoves.length) return;
  const nextTotal = Math.max(0, Math.round(value));
  const nextHistory = Array.isArray(amounts) ? amounts.map(Number).filter((n) => Number.isFinite(n) && n > 0) : store.history;
  const sameHistory = nextHistory.length === store.history.length && nextHistory.every((n, i) => n === store.history[i]);
  if (nextTotal === store.serverMl && sameHistory) return;
  apply({ serverMl: nextTotal, history: nextHistory });
}

// Server confirmed one addition.
export function waterConfirmAdd(ml: number) {
  const value = Math.max(0, Math.round(Number(ml) || 0));
  const index = store.pending.indexOf(value);
  const pending = index >= 0 ? [...store.pending.slice(0, index), ...store.pending.slice(index + 1)] : store.pending;
  apply({
    pending,
    serverMl: store.serverMl + (index >= 0 ? value : 0),
    history: [...store.history, value],
  });
}

// Server confirmed one undo (removeWater deletes the last entry).
export function waterConfirmRemove(ml?: number) {
  const value = Math.max(0, Math.round(Number(ml) || 0));
  const index = value ? store.pendingRemoves.indexOf(value) : (store.pendingRemoves.length ? 0 : -1);
  const pendingRemoves = index >= 0
    ? [...store.pendingRemoves.slice(0, index), ...store.pendingRemoves.slice(index + 1)]
    : store.pendingRemoves;
  const removed = index >= 0 ? store.pendingRemoves[index] : value;
  const history = store.history.length ? store.history.slice(0, -1) : store.history;
  apply({
    pendingRemoves,
    serverMl: Math.max(0, store.serverMl - removed),
    history,
  });
}

export function getWeightsLocal(): WeightEntry[] {
  return weightSnapshot;
}

export function addWeightLocal(kg: number, at = Date.now()): WeightEntry {
  const entry: WeightEntry = {
    id: `loc-${at.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    kg: Math.round(kg * 10) / 10,
    at,
    synced: false,
  };
  apply({ weights: [entry, ...store.weights].slice(0, 200) });
  return entry;
}

export function weightsServerList(rows: { id?: string; _id?: string; weightKg?: number; loggedAt?: number }[]) {
  const next = [...store.weights];
  for (const row of rows) {
    const id = String(row?.id ?? row?._id ?? '');
    const kg = Number(row?.weightKg);
    const at = Number(row?.loggedAt ?? 0);
    if (!id || !Number.isFinite(kg)) continue;
    const known = next.findIndex((w) => w.id === id);
    if (known !== -1) {
      next[known] = { ...next[known], synced: true, kg, at: at || next[known].at };
      continue;
    }
    next.push({ id, kg, at: at || Date.now(), synced: true });
  }
  const sorted = next.sort((a, b) => b.at - a.at).slice(0, 200);
  if (JSON.stringify(sorted) !== JSON.stringify(store.weights)) apply({ weights: sorted });
}

export function weightPending(): WeightEntry[] {
  return store.weights.filter((w) => !w.synced);
}

export function weightMarkSynced(id: string, serverId?: string) {
  apply({ weights: store.weights.map((w) => (w.id === id ? { ...w, id: serverId || w.id, synced: true } : w)) });
}
