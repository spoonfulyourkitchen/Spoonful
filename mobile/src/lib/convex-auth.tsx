import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase, requireUserId, toError, type Session, type User } from './supabase';
import { api, runOp, isRef, type FnRef } from './api';
import { enqueueSerial } from './serial-queue';
import { AUTH_REDIRECT_URL, RESET_REDIRECT_URL, initAuthLinkHandling } from './auth-link';
import { exitLocalTest, isLocalTestActive } from './local-test';

export { supabase, api };

export const authStorage = AsyncStorage;

type AuthValue = {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  event: string | null;
  refresh: () => void;
};

const AuthContext = createContext<AuthValue>({ session: null, user: null, isLoading: true, event: null, refresh: () => {} });

let tick = 0;
const tickSubs = new Set<() => void>();
function bumpTick() {
  tick += 1;
  tickSubs.forEach((fn) => fn());
}
function subscribeTick(fn: () => void) {
  tickSubs.add(fn);
  return () => {
    tickSubs.delete(fn);
  };
}
const getTick = () => tick;

export function refreshAllQueries() {
  invalidateAllQueries();
}

export function clearQueryCacheAndRefresh() {
  // Keep the data on screen while it is refetched, so the UI does not flash.
  inFlight.clear();
  invalidateAllQueries();
}

export function ConvexAuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authEvent, setAuthEvent] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const unlink = initAuthLinkHandling();
    try {
      supabase.auth
        .getSession()
        .then(({ data }) => {
          if (!alive) return;
          setSession(data.session);
          setUser(data.session?.user ?? null);
          setAuthEvent(data.session ? 'INITIAL_SESSION' : null);
          setIsLoading(false);
        })
        .catch(() => {
          if (alive) setIsLoading(false);
        });

      const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
        if (!alive) return;
        setSession(next);
        setUser(next?.user ?? null);
        setAuthEvent(event);
        setIsLoading(false);
        

        if (!next?.user) clearQueryCache();
        bumpTick();
      });
      return () => {
        alive = false;
        unlink();
        try {
          sub.subscription.unsubscribe();
        } catch {}
      };
    } catch (e) {
      console.warn('[spoonful] auth init failed', e instanceof Error ? e.message : e);
      if (alive) {
        alive = false;
        setIsLoading(false);
      }
    }
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ session, user, isLoading, event: authEvent, refresh: bumpTick }),
    [session, user, isLoading, authEvent],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export function useConvexAuth() {
  const { session, isLoading, event } = useAuth();
  return { isAuthenticated: !!session, isLoading, event };
}

function cacheKey(ref: any, args: any, uid: string | null): string {
  const key = ref?.key ?? (typeof ref === 'string' ? ref : '');
  let argPart = '';
  try {
    argPart = JSON.stringify(args ?? {});
  } catch {
    argPart = String(args ?? '');
  }
  return `${key}|${argPart}|${uid ?? 'anon'}`;
}

type CacheEntry = { data: any; at: number };
const queryCache = new Map<string, CacheEntry>();
const keyListeners = new Map<string, Set<() => void>>();

type InFlight = { promise: Promise<void>; token: object };
const inFlight = new Map<string, InFlight>();

// Each query key has its own generation. When a key is invalidated, its
// generation rises and an older in-flight answer for that key is dropped, so
// it can never overwrite a newer local state. Other keys are not affected.
const keyGeneration = new Map<string, number>();
const QUERY_STALE_MS = 30_000;
const queryStamps = new WeakMap<object, number>();

// Mutations that are still running, per namespace. Queries of the same area
// wait for them, so a response from an intermediate server state can never
// replace the optimistic UI (no flicker / rollback on fast taps).
const pendingMutations = new Map<string, number>();

function namespaceTargets(mutationKey?: string): string[] | undefined {
  const ns = String(mutationKey ?? '').split('.')[0];
  return mutationKey ? NAMESPACE_ALIASES[ns] ?? [ns] : undefined;
}

function keyNamespace(key: string): string {
  const refKey = key.slice(0, Math.max(0, key.indexOf('|')));
  return refKey.split('.')[0];
}

function isBlockedByPendingMutation(key: string): boolean {
  if (!pendingMutations.size) return false;
  const ns = keyNamespace(key);
  for (const pendingNs of pendingMutations.keys()) {
    const targets = NAMESPACE_ALIASES[pendingNs] ?? [pendingNs];
    if (targets.includes(ns)) return true;
  }
  return false;
}

function hasPendingForTargets(targets?: string[]): boolean {
  if (!pendingMutations.size) return false;
  if (!targets) return true;
  for (const pendingNs of pendingMutations.keys()) {
    const t = NAMESPACE_ALIASES[pendingNs] ?? [pendingNs];
    if (t.some((x) => targets.includes(x))) return true;
  }
  return false;
}

function markStale(targets?: string[]) {
  const keys = new Set<string>([...queryCache.keys(), ...inFlight.keys()]);
  for (const key of keys) {
    const refKey = key.slice(0, Math.max(0, key.indexOf('|')));
    const hit = !targets || targets.some((t) => refKey === t || refKey.startsWith(t + '.'));
    if (!hit) continue;
    keyGeneration.set(key, (keyGeneration.get(key) ?? 0) + 1);
    inFlight.delete(key);
    const entry = queryCache.get(key);
    if (entry) entry.at = 0;
  }
}

function beginMutation(mutationKey?: string) {
  const ns = String(mutationKey ?? '').split('.')[0] || '*';
  pendingMutations.set(ns, (pendingMutations.get(ns) ?? 0) + 1);
  markStale(namespaceTargets(mutationKey));
}

function endMutation(mutationKey?: string, refresh = true) {
  const ns = String(mutationKey ?? '').split('.')[0] || '*';
  const left = Math.max(0, (pendingMutations.get(ns) ?? 1) - 1);
  if (left > 0) pendingMutations.set(ns, left);
  else pendingMutations.delete(ns);
  if (!refresh) return;
  const targets = namespaceTargets(mutationKey);
  markStale(targets);
  // Refetch only when no related mutation is still running; then the server
  // data contains every change and replaces the optimistic state in one step.
  if (!hasPendingForTargets(targets)) bumpTick();
}

// Time when the query layer last wrote this data object (server data).
export function queryDataStamp(data: unknown): number {
  return data && typeof data === 'object' ? queryStamps.get(data as object) ?? 0 : 0;
}

function notifyKey(key: string) {
  const set = keyListeners.get(key);
  if (set) set.forEach((fn) => fn());
}

function clearQueryCache() {
  const keys = new Set<string>([...queryCache.keys(), ...inFlight.keys()]);
  for (const key of keys) keyGeneration.set(key, (keyGeneration.get(key) ?? 0) + 1);
  pendingMutations.clear();
  queryCache.clear();
  inFlight.clear();
}

// A mutation only makes queries of the same area stale (e.g. savedRecipes.save
// -> savedRecipes.*). Other tabs keep their cached data and send no request.
const NAMESPACE_ALIASES: Record<string, string[]> = {
  recipes: ['recipes'],
  savedRecipes: ['savedRecipes'],
  collections: ['collections', 'savedRecipes'],
  shoppingList: ['shoppingList'],
  calorieEntries: ['calorieEntries'],
  tracker: ['tracker'],
  users: ['users'],
  sharing: ['sharing'],
  household: ['household', 'shoppingList'],
  householdCooking: ['householdCooking'],
  admin: ['admin'],
  feedback: ['feedback'],
};

function invalidateAllQueries() {
  markStale(undefined);
  bumpTick();
}

// Targeted invalidation for direct Supabase writes (lib/household.ts) without
// throwing away unrelated cached data.
export function invalidateQueries(namespaces: string[]) {
  markStale(namespaces);
  bumpTick();
}

function loadQuery(key: string, ref: any, args: any, uid: string): Promise<void> {
  const gen = keyGeneration.get(key) ?? 0;
  const existing = inFlight.get(key);
  // One request per key, shared by every component that asks for it.
  if (existing) return existing.promise;
  const token = {};
  const run = (async () => {
    let attempt = 0;
    try {
      for (;;) {
        try {
          const result = await runOp(ref, 'query', uid, args);
          if ((keyGeneration.get(key) ?? 0) !== gen) return;
          if (result && typeof result === 'object') queryStamps.set(result, Date.now());
          queryCache.set(key, { data: result, at: Date.now() });
          notifyKey(key);
          return;
        } catch (e) {
          console.warn('[spoonful] query failed', key, e instanceof Error ? e.message : e);
          if (attempt >= 3) return;
          attempt += 1;
          await new Promise((r) => setTimeout(r, 4000 * attempt));
          if ((keyGeneration.get(key) ?? 0) !== gen) return;
        }
      }
    } finally {
      const cur = inFlight.get(key);
      if (cur && cur.token === token) inFlight.delete(key);
    }
  })();
  inFlight.set(key, { promise: run, token });
  return run;
}

export function useQuery(ref: any, args?: any): any {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const refreshTick = useSyncExternalStore(subscribeTick, getTick, getTick);
  const key = cacheKey(ref, args, uid);
  const [value, setValue] = useState<any>(() => (uid && ref ? queryCache.get(key)?.data : undefined));
  const latest = useRef({ ref, args });
  latest.current = { ref, args };

  useEffect(() => {
    if (!uid || !latest.current.ref) {
      setValue(undefined);
      return;
    }
    let cancelled = false;
    const sync = () => {
      if (!cancelled) setValue(queryCache.get(key)?.data);
    };
    let listeners = keyListeners.get(key);
    if (!listeners) {
      listeners = new Set();
      keyListeners.set(key, listeners);
    }
    listeners.add(sync);
    sync();
    // On mount / navigation: reuse fresh cache, else refresh in the background.
    const entry = queryCache.get(key);
    if (!entry || entry.at === 0 || Date.now() - entry.at >= QUERY_STALE_MS) {
      if (!isBlockedByPendingMutation(key)) {
        void loadQuery(key, latest.current.ref, latest.current.args, uid);
      }
    }
    return () => {
      cancelled = true;
      const set = keyListeners.get(key);
      if (set) {
        set.delete(sync);
        if (!set.size) keyListeners.delete(key);
      }
    };
  }, [key, uid]);

  // On a mutation tick: only refetch entries that were marked stale (at = 0).
  useEffect(() => {
    if (!uid || !latest.current.ref) return;
    if (isBlockedByPendingMutation(key)) return;
    const entry = queryCache.get(key);
    if (entry && entry.at > 0) return;
    void loadQuery(key, latest.current.ref, latest.current.args, uid);
  }, [key, uid, refreshTick]);

  return value;
}

// Mutations on the same entry run one after another in tap order (two quick
// taps on one toggle, or toggle + delete). Mutations on different entries run
// in parallel. The pending counter starts at call time, so the query refetch
// waits for every queued mutation of the area.
function mutationQueueKey(key?: string, args?: any): string {
  const ns = String(key ?? '').split('.')[0] || '*';
  if (args && typeof args === 'object') {
    if (args.recipeKey != null && String(args.recipeKey) !== '') return `${ns}:r:${args.recipeKey}`;
    if (args.id != null) return `${ns}:id:${args.id}`;
  }
  return `${ns}:_`;
}

export function useMutation(ref: any) {
  const { user } = useAuth();
  return useCallback(
    async (args?: any) => {
      const key = ref?.key;
      const queueKey = mutationQueueKey(key, args);
      beginMutation(key);
      let ok = false;
      try {
        const uid = user?.id ?? (await requireUserId());
        const result = await enqueueSerial(queueKey, async () => {
          const res = await runOp(ref, 'mutation', uid, args ?? {});
          ok = true;
          return res;
        });
        return result;
      } catch (e) {
        throw toError(e);
      } finally {
        endMutation(key, ok);
      }
    },
    [ref, user?.id],
  );
}

export function useAction(ref: any) {
  const { user } = useAuth();
  return useCallback(
    async (args?: any) => {
      try {
        const uid = user?.id ?? (await requireUserId());
        return await runOp(ref, 'action', uid, args ?? {});
      } catch (e) {
        throw toError(e);
      }
    },
    [ref, user?.id],
  );
}

export function useAuthActions() {
  const refresh = useAuth().refresh;

  const getSession = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    return data.session;
  }, []);

  const signUp = useCallback(
    async (opts: {
      email: string;
      password: string;
      name?: string;
      cookingExperience?: string;
      

      ageConfirmed?: boolean;
      termsAcceptedAt?: number;
      healthConsentAt?: number;
    }) => {
      try {
        const { data, error } = await supabase.auth.signUp({
          email: opts.email.trim().toLowerCase(),
          password: opts.password,
          options: {
            data: {
              name: opts.name ?? '',
              cooking_experience: opts.cookingExperience ?? '',
              age_confirmed: opts.ageConfirmed ?? false,
              terms_accepted_at: opts.termsAcceptedAt ?? null,
              health_consent_at: opts.healthConsentAt ?? null,
            },
            emailRedirectTo: AUTH_REDIRECT_URL,
          },
        });
        if (error) throw error;
        const user = data.user;
        if (user && opts.name) {
          await supabase
            .from('users')
            .update({
              name: opts.name,
              cooking_experience: opts.cookingExperience ?? undefined,
              updated_at: Date.now(),
            })
            .eq('id', user.id);
        }
        return data;
      } catch (e) {
        throw toError(e);
      }
    },
    [],
  );

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw error;
    } catch (e) {
      throw toError(e);
    }
  }, []);

  
  

  const signInWithGoogle = useCallback(async () => {
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: AUTH_REDIRECT_URL, skipBrowserRedirect: true },
      });
      if (error) throw error;
      if (data?.url) await Linking.openURL(data.url);
    } catch (e) {
      throw toError(e);
    }
  }, []);

  const sendOtp = useCallback(async (email: string) => {
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: AUTH_REDIRECT_URL },
      });
      if (error) throw error;
    } catch (e) {
      throw toError(e);
    }
  }, []);

  const verifyOtp = useCallback(
    async (opts: { email: string; token: string; type: 'email' | 'signup' | 'recovery' }) => {
      try {
        const { data, error } = await supabase.auth.verifyOtp({
          email: opts.email.trim().toLowerCase(),
          token: opts.token,
          type: opts.type,
        });
        if (error) throw error;
        refresh();
        return data;
      } catch (e) {
        throw toError(e);
      }
    },
    [refresh],
  );

  
  const sendReset = useCallback(async (email: string) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: RESET_REDIRECT_URL,
      });
      if (error) throw error;
    } catch (e) {
      throw toError(e);
    }
  }, []);

  
  const signIn = useCallback(
    async (method: string, opts: any) => {
      if (method === 'password' && opts?.flow === 'signUp') {
        return signUp({ email: opts.email, password: opts.password, name: opts.name });
      }
      if (method === 'password') {
        return signInWithPassword(opts?.email, opts?.password);
      }
      if (method === 'otp') {
        return sendOtp(opts?.email);
      }
      throw new Error(`Unsupported auth method: ${method}`);
    },
    [signUp, signInWithPassword, sendOtp],
  );

  const signOut = useCallback(async () => {
    if (isLocalTestActive()) {
      await exitLocalTest();
      return;
    }
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } finally {
      refresh();
    }
  }, [refresh]);

  const onAuthStateChange = useCallback(
    (callback: (event: string, session: Session | null) => void) => {
      const { data } = supabase.auth.onAuthStateChange((event, session) => callback(event, session));
      return () => data.subscription.unsubscribe();
    },
    [],
  );

  return {
    getSession,
    signUp,
    signInWithPassword,
    signInWithGoogle,
    signIn,
    sendOtp,
    verifyOtp,
    sendReset,
    signOut,
    onAuthStateChange,
  };
}

export const convexClient = {
  async mutation(ref: any, args?: any) {
    const key = ref?.key;
    const queueKey = mutationQueueKey(key, args);
    beginMutation(key);
    let ok = false;
    try {
      const result = await enqueueSerial(queueKey, async () => {
        const res = await runOp(ref, 'mutation', null, args ?? {});
        ok = true;
        return res;
      });
      return result;
    } finally {
      endMutation(key, ok);
    }
  },
  async query(ref: any, args?: any) {
    return runOp(ref, 'query', null, args ?? {});
  },
  async action(ref: any, args?: any) {
    return runOp(ref, 'action', null, args ?? {});
  },
};

export type { FnRef };
export { isRef };

