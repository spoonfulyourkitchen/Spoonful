
const BASE = (
  process.env.NEXT_PUBLIC_WAITLIST_API ?? "https://abacus.jasoncameron.dev"
).replace(/\/+$/, "");

const NAMESPACE = process.env.NEXT_PUBLIC_WAITLIST_NAMESPACE ?? "spoonful-your-kitchen";
const KEY = process.env.NEXT_PUBLIC_WAITLIST_KEY ?? "chefs-waiting";

const STORAGE_KEY = "spoonful-waitlist-joined";
const TIMEOUT_MS = 6000;

export const WAITLIST_ENABLED = Boolean(BASE && NAMESPACE && KEY);

type CounterPayload = { value?: unknown; count?: unknown };

function readNumber(payload: unknown): number | null {
  if (typeof payload === "number" && Number.isFinite(payload)) return payload;
  if (payload && typeof payload === "object") {
    const { value, count } = payload as CounterPayload;
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof count === "number" && Number.isFinite(count)) return count;
    if (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

async function call(action: "get" | "hit"): Promise<number | null> {
  if (!WAITLIST_ENABLED) return null;

  const url = `${BASE}/${action}/${encodeURIComponent(NAMESPACE)}/${encodeURIComponent(KEY)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    });

    if (response.status === 404) return action === "get" ? 0 : null;
    if (!response.ok) return null;

    return readNumber(await response.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function readWaitlistCount(): Promise<number | null> {
  return call("get");
}

export function addWaitlistClick(): Promise<number | null> {
  return call("hit");
}

export function hasJoinedWaitlistLocally(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function rememberWaitlistJoin(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, "1");
  } catch {
  }
}
