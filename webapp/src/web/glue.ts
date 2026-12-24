import { supabase } from '../../../mobile/src/lib/supabase';
import { SUPABASE_URL } from '../../../mobile/src/config';

const origin = window.location.origin;
const env = (import.meta as any).env ?? {};
const base = String(env.BASE_URL || '/');

export const WEB_AUTH_REDIRECT = String(env.VITE_AUTH_REDIRECT_URL || new URL(base, `${origin}/`).href);
export const WEB_RESET_REDIRECT = String(
  env.VITE_RESET_REDIRECT_URL || `${new URL(base, `${origin}/`).href}?type=recovery`,
);

function patchSupabaseRedirects() {
  const auth = supabase.auth as any;

  const patch = (name: string, rewrite: (args: any[]) => any[]) => {
    const original = auth[name];
    if (typeof original !== 'function') return;
    auth[name] = (...args: any[]) => original.apply(supabase.auth, rewrite(args));
  };

  patch('signInWithOAuth', (args) => {
    const [creds, ...rest] = args;
    return [{ ...creds, options: { ...creds?.options, redirectTo: WEB_AUTH_REDIRECT } }, ...rest];
  });

  patch('signUp', (args) => {
    const [creds, ...rest] = args;
    return [{ ...creds, options: { ...creds?.options, emailRedirectTo: WEB_AUTH_REDIRECT } }, ...rest];
  });

  patch('signInWithOtp', (args) => {
    const [creds, ...rest] = args;
    return [{ ...creds, options: { ...creds?.options, emailRedirectTo: WEB_AUTH_REDIRECT } }, ...rest];
  });

  patch('resetPasswordForEmail', (args) => {
    const [email, options, ...rest] = args;
    return [email, { ...options, redirectTo: WEB_RESET_REDIRECT }, ...rest];
  });
}

let cleanupTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleTokenCleanup() {
  const sensitive = /(access_token|refresh_token|token_hash|code)=/i.test(
    `${window.location.search}${window.location.hash}`,
  );
  if (!sensitive) return;
  if (cleanupTimer) clearTimeout(cleanupTimer);
  cleanupTimer = setTimeout(() => {
    const url = `${window.location.pathname}`;
    window.history.replaceState({}, document.title, url);
  }, 2500);
}

function patchConnectivityProbe() {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = ((input: any, init?: any) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.href : String(input?.url ?? '');
    const bare = url === SUPABASE_URL || url === `${SUPABASE_URL}/`;
    const isGet = !init || !init.method || String(init.method).toUpperCase() === 'GET';
    if (bare && isGet) return nativeFetch(`${SUPABASE_URL}/auth/v1/health`, init);
    return nativeFetch(input, init);
  }) as typeof window.fetch;
}

function findTabScroller(): HTMLElement | null {
  const tab = document.querySelector('[role="tab"]');
  if (!tab) return null;
  let node = tab.parentElement;
  while (node && node !== document.body) {
    const style = getComputedStyle(node);
    if (
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      node.scrollWidth > node.clientWidth + 4
    ) {
      node.style.overscrollBehaviorX = 'contain';
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

function enhanceTabBar() {
  let dragging = false;
  let swallowClick = false;
  let startX = 0;
  let startScroll = 0;

  document.addEventListener(
    'wheel',
    (event) => {
      const scroller = findTabScroller();
      if (!scroller || !(event.target instanceof Node) || !scroller.contains(event.target)) return;
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      scroller.scrollLeft += event.deltaY;
      event.preventDefault();
    },
    { passive: false, capture: true },
  );

  document.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || event.pointerType === 'touch') return;
      const scroller = findTabScroller();
      if (!scroller || !(event.target instanceof Node) || !scroller.contains(event.target)) return;
      dragging = true;
      startX = event.clientX;
      startScroll = scroller.scrollLeft;
      scroller.style.cursor = 'grabbing';
    },
    true,
  );

  document.addEventListener(
    'pointermove',
    (event) => {
      if (!dragging) return;
      const scroller = findTabScroller();
      if (!scroller) {
        dragging = false;
        return;
      }
      const dx = event.clientX - startX;
      if (Math.abs(dx) > 4) {
        swallowClick = true;
        scroller.scrollLeft = startScroll - dx;
      }
    },
    true,
  );

  const stopDragging = () => {
    if (!dragging) return;
    dragging = false;
    const scroller = findTabScroller();
    if (scroller) scroller.style.cursor = '';
    setTimeout(() => {
      swallowClick = false;
    }, 0);
  };
  document.addEventListener('pointerup', stopDragging, true);
  document.addEventListener('pointercancel', stopDragging, true);

  document.addEventListener(
    'click',
    (event) => {
      if (!swallowClick) return;
      swallowClick = false;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const scroller = findTabScroller();
    if (!scroller || !scroller.contains(document.activeElement)) return;
    scroller.scrollLeft += event.key === 'ArrowRight' ? 140 : -140;
    event.preventDefault();
  });
}

function keepDocumentTitle() {
  const apply = () => {
    if (!document.title || document.title === 'undefined') document.title = 'Spoonful';
  };
  apply();
  const title = document.querySelector('title');
  if (title) new MutationObserver(apply).observe(title, { childList: true });
}

/**
 * Blocks the browser's own pull-to-refresh while the finger pulls a
 * pull-down head at the very top. The non-passive touchmove listener must be
 * on document and registered before the gesture: a listener on the head
 * element alone lets Chromium start the scroll first, so touchmove becomes
 * non-cancelable, and a listener added during touchstart is not cancelable on
 * iOS Safari. Only a downward drag at scrollTop 0 is prevented; every other
 * touchmove returns at once and scrolls natively.
 */
function guardPullToRefresh() {
  let active = false;
  let startX = 0;
  let startY = 0;
  let scroller: HTMLElement | null = null;
  const findScroller = (node: HTMLElement | null): HTMLElement | null => {
    let cur = node;
    while (cur && cur !== document.body) {
      const cs = getComputedStyle(cur);
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && cur.scrollHeight > cur.clientHeight + 2) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  };
  document.addEventListener(
    'touchstart',
    (event) => {
      if (event.touches.length !== 1) {
        active = false;
        return;
      }
      const el = event.target as HTMLElement | null;
      active = !!(el && el.closest && el.closest('[data-pull-head="1"]'));
      if (active) {
        startX = event.touches[0].clientX;
        startY = event.touches[0].clientY;
        scroller = findScroller(el);
      }
    },
    { passive: true, capture: true },
  );
  document.addEventListener(
    'touchmove',
    (event) => {
      if (!active || event.touches.length !== 1) return;
      const t = event.touches[0];
      const dy = t.clientY - startY;
      const dx = t.clientX - startX;
      // Only a downward drag at the very top is a head pull. Upward drags and
      // drags while the list is scrolled stay with the page.
      if (dy > 3 && dy > Math.abs(dx) * 1.05) {
        const top = scroller ? scroller.scrollTop : window.scrollY || 0;
        if (top <= 0 && event.cancelable) event.preventDefault();
      }
    },
    { passive: false, capture: true },
  );
  const stop = () => {
    active = false;
  };
  document.addEventListener('touchend', stop, { passive: true, capture: true });
  document.addEventListener('touchcancel', stop, { passive: true, capture: true });
}

const LAST_SCREEN_KEY = 'spoonful:last-screen';
const MAIN_SCREEN_PATH = /^\/(app\/)?(library|my-recipes|assistant|tracker|shopping-tab|household)(\/|$)/;

/** Opening the app returns to the tab that was open last, without a splash wait. */
function installLastScreen() {
  try {
    const path = window.location.pathname;
    const isRoot = /^\/(app\/?)?$/.test(path);
    const saved = window.localStorage.getItem(LAST_SCREEN_KEY);
    const hasAuthParams = /[?&](type=recovery|code=|access_token|error|token_hash)/.test(window.location.search + window.location.hash);
    if (isRoot && saved && MAIN_SCREEN_PATH.test(saved) && !hasAuthParams) {
      window.history.replaceState(null, '', saved);
    }
    if (MAIN_SCREEN_PATH.test(window.location.pathname)) {
      window.localStorage.setItem(LAST_SCREEN_KEY, window.location.pathname);
    }
  } catch {}
  const remember = () => {
    try {
      if (MAIN_SCREEN_PATH.test(window.location.pathname)) {
        window.localStorage.setItem(LAST_SCREEN_KEY, window.location.pathname);
      }
    } catch {}
  };
  try {
    const wrap = (name: 'pushState' | 'replaceState') => {
      const original = window.history[name].bind(window.history);
      window.history[name] = ((...args: any[]) => {
        const result = (original as any)(...args);
        remember();
        return result;
      }) as any;
    };
    wrap('pushState');
    wrap('replaceState');
  } catch {}
  window.addEventListener('popstate', remember);
  window.addEventListener('hashchange', remember);
}

export function installWebGlue() {
  keepDocumentTitle();
  enhanceTabBar();
  patchConnectivityProbe();
  patchSupabaseRedirects();
  scheduleTokenCleanup();
  guardPullToRefresh();
  installLastScreen();
  window.addEventListener('hashchange', scheduleTokenCleanup);

  document.documentElement.style.height = '100%';
  document.body.style.height = '100%';
  document.documentElement.style.overscrollBehavior = 'none';
  document.body.style.overscrollBehavior = 'none';
}
