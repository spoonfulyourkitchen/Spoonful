import { supabase } from './supabase';
import { api } from './api';
import { convexClient } from './convex-auth';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Durable journal for optimistic delete/check actions.
//
// An action is written here (synchronously, localStorage) before the server
// request starts. Rows covered by a pending action are hidden or patched in
// every list (applyJournalToRows), so the UI stays stable even when a request is
// still running or the page is reloaded. If the request did not finish (reload
// cancels it), the journal replays it idempotently on the next start.
// Only the newest action per entity is kept, so "delete -> undo -> delete"
// always ends with the last intent.

export type JournalOp = {
  key: string;
  ns: string;
  kind: string;
  at: number;
  id?: string;
  recipeKey?: string;
  checked?: boolean;
  done?: boolean;
  items?: any[];
  payload?: any;
};

const STORAGE_KEY = 'pending-journal:v1';
const ops = new Map<string, JournalOp>();
const listeners = new Set<() => void>();
const replayListeners = new Set<() => void>();
let journalVersion = 0;

async function load() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (item && typeof item.key === 'string' && typeof item.kind === 'string' && typeof item.ns === 'string') {
        ops.set(item.key, item as JournalOp);
      }
    }
    if (ops.size) {
      emit();
      ensureFlush(1200);
    }
  } catch {
    // ignore broken test data
  }
}

function persist() {
  void (async () => {
    try {
      if (!ops.size) await AsyncStorage.removeItem(STORAGE_KEY);
      else await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(ops.values())));
    } catch {
      // storage full / blocked: journal still works in memory
    }
  })();
}

function emit() {
  journalVersion += 1;
  listeners.forEach((fn) => fn());
}

export function getJournalVersion(): number {
  return journalVersion;
}

export function subscribeJournal(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function subscribeJournalReplay(fn: () => void): () => void {
  replayListeners.add(fn);
  return () => replayListeners.delete(fn);
}

export function pendingJournalOps(): JournalOp[] {
  return Array.from(ops.values());
}

export function journalCount(): number {
  return ops.size;
}

export function setJournalOp(input: Omit<JournalOp, 'at'> & { at?: number }): JournalOp {
  const full: JournalOp = { ...input, at: input.at ?? Date.now() };
  ops.set(full.key, full);
  persist();
  emit();
  ensureFlush(2500);
  return full;
}

export function clearJournalOp(op: JournalOp | string): void {
  const key = typeof op === 'string' ? op : op.key;
  const cur = ops.get(key);
  if (!cur) return;
  // A newer action for the same entity is in the journal: keep it.
  if (typeof op !== 'string' && cur !== op) return;
  ops.delete(key);
  persist();
  emit();
}

export function clearJournalOps(list: JournalOp[]): void {
  let changed = false;
  for (const op of list) {
    if (ops.get(op.key) === op) {
      ops.delete(op.key);
      changed = true;
    }
  }
  if (changed) {
    persist();
    emit();
  }
}

function rowId(row: any): string {
  return String(row?._id ?? row?.id ?? '');
}

// Returns the rows as the user last intended them: pending deletes are hidden
// and pending check/toggle states are applied. Returns the input unchanged when
// no matching journal entry exists.
export function applyJournalToRows<T = any>(ns: string, rows: T[] | undefined | null): T[] | undefined | null {
  if (!rows || !ops.size) return rows;
  const removeIds = new Set<string>();
  const removeKeys = new Set<string>();
  const patches = new Map<string, Partial<JournalOp>>();
  let changed = false;
  for (const op of ops.values()) {
    if (op.ns !== ns) continue;
    if (op.kind.endsWith('-remove')) {
      changed = true;
      if (op.id) removeIds.add(String(op.id));
      if (op.recipeKey) removeKeys.add(String(op.recipeKey));
    } else if (op.kind.endsWith('-toggle')) {
      changed = true;
      if (op.id) patches.set(String(op.id), { ...(patches.get(String(op.id)) ?? {}), ...op });
    } else if (op.kind.endsWith('-items')) {
      changed = true;
      if (op.id) patches.set(String(op.id), { ...(patches.get(String(op.id)) ?? {}), ...op });
    }
  }
  if (!changed) return rows;
  let list = rows.filter((row: any) => {
    const id = rowId(row);
    if (id && removeIds.has(id)) return false;
    if (row?.recipeKey && removeKeys.has(String(row.recipeKey))) return false;
    return true;
  });
  if (patches.size) {
    list = list.map((row: any) => {
      const id = rowId(row);
      const patch = patches.get(id);
      if (!patch) return row;
      if (patch.kind === 'hh-list-items') return { ...row, items: patch.items ?? [] };
      const next: any = { ...row };
      if ('checked' in patch) next.checked = !!patch.checked;
      if ('done' in patch) next.done = !!patch.done;
      return next;
    });
  }
  // Pending favorite saves: show the saved snapshot until the server row exists.
  if (ns === 'saved') {
    for (const op of ops.values()) {
      if (op.ns !== 'saved' || op.kind !== 'saved-save' || !op.payload) continue;
      const key = String(op.recipeKey ?? op.payload?.recipeKey ?? '');
      if (!key) continue;
      if (list.some((row: any) => String(row?.recipeKey ?? '') === key)) continue;
      if (removeKeys.has(key)) continue;
      list = [{ _id: `tmp-journal-${key}`, ...op.payload }, ...list];
    }
  }
  return list;
}

const TABLE_BY_KIND: Record<string, string> = {
  'hh-task-remove': 'household_tasks',
  'hh-note-remove': 'household_notes',
  'hh-pantry-remove': 'household_pantry',
  'hh-plan-remove': 'household_plan',
  'hh-expense-remove': 'household_expenses',
};

async function replayOp(op: JournalOp): Promise<void> {
  switch (op.kind) {
    case 'shopping-remove':
      await convexClient.mutation(api.shoppingList.remove, { id: op.id });
      return;
    case 'shopping-toggle':
      // setCheckedMany sets the wanted state directly, so replaying after a
      // lost response cannot flip the checkbox a second time.
      await convexClient.mutation(api.shoppingList.setCheckedMany, { ids: [op.id], checked: !!op.checked });
      return;
    case 'saved-remove':
      await convexClient.mutation(api.savedRecipes.remove, {
        ...(op.id ? { id: op.id } : {}),
        recipeKey: op.recipeKey,
      });
      return;
    case 'saved-save':
      await convexClient.mutation(api.savedRecipes.save, op.payload);
      return;
    case 'recipe-remove':
      await convexClient.mutation(api.recipes.remove, { id: op.id });
      return;
    case 'calorie-remove':
      await convexClient.mutation(api.calorieEntries.remove, { id: op.id });
      return;
    case 'hh-task-toggle': {
      const { error } = await supabase
        .from('household_tasks')
        .update({ done: !!op.done, done_at: op.done ? new Date().toISOString() : null })
        .eq('id', op.id);
      if (error) throw new Error(error.message);
      return;
    }
    case 'hh-list-items': {
      const { error } = await supabase.rpc('update_household_list', { p_id: op.id, p_items: op.items ?? [] });
      if (error) throw new Error(error.message);
      return;
    }
    case 'hh-list-remove': {
      const { error } = await supabase.rpc('remove_household_list', { p_id: op.id });
      if (error) throw new Error(error.message);
      return;
    }
    default: {
      const table = TABLE_BY_KIND[op.kind];
      if (!table) return;
      const { error } = await supabase.from(table).delete().eq('id', op.id);
      if (error) throw new Error(error.message);
    }
  }
}

let flushing = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function ensureFlush(delay: number) {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushJournal().then(() => {
      if (ops.size) ensureFlush(3000);
    });
  }, delay);
}

async function flushJournal(): Promise<void> {
  if (flushing || !ops.size) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session?.user?.id) return;
  } catch {
    return;
  }
  flushing = true;
  let anySuccess = false;
  try {
    const list = Array.from(ops.values()).sort((a, b) => a.at - b.at);
    for (const op of list) {
      if (ops.get(op.key) !== op) continue; // superseded by a newer action
      try {
        await replayOp(op);
        if (ops.get(op.key) === op) {
          ops.delete(op.key);
          anySuccess = true;
        }
      } catch (e) {
        console.warn('[spoonful] journal replay failed', op.kind, e instanceof Error ? e.message : e);
      }
    }
  } finally {
    flushing = false;
    if (anySuccess) {
      persist();
      emit();
      replayListeners.forEach((fn) => fn());
    }
  }
}

void load();
try {
  supabase.auth.onAuthStateChange((_event, session) => {
    if (session && ops.size) ensureFlush(300);
  });
} catch {
  // auth listener not available (e.g. test env)
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('online', () => {
    if (ops.size) ensureFlush(300);
  });
}
