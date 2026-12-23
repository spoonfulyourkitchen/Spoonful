
import type { MagneticField } from "@/lib/magnetic-sensor";

const ATTR = "data-magnetic";

const DEFAULTS = {
  strength: 0.34,
  radius: 90,
  max: 26,
};

type MagneticNode = {
  el: HTMLElement;
  strength: number;
  radius: number;
  max: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  rect: DOMRect | null;
  painted: boolean;
};

export type MagneticEngine = {
  stop: () => void;
  setField: (field: MagneticField | null) => void;
};

function numberAttribute(el: HTMLElement, name: string, fallback: number) {
  const raw = el.getAttribute(name);
  if (raw === null || raw === "") return fallback;
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function startMagnetic(): MagneticEngine {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { stop: () => {}, setField: () => {} };
  }

  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let nodes = new Map<HTMLElement, MagneticNode>();
  let pointerX = 0;
  let pointerY = 0;
  let pointerInside = false;
  let field: MagneticField | null = null;
  let frameId = 0;
  let lastTime = 0;
  let rectsDirty = true;
  let pointerEnabled = finePointer.matches && !reducedMotion.matches;

  const motionAllowed = () => !reducedMotion.matches;
  const magnetActive = () => Boolean(field && field.power > 0.01);

  function resetNode(node: MagneticNode) {
    node.el.style.removeProperty("transform");
    node.el.removeAttribute("data-magnetic-running");
    node.painted = false;
  }

  function resetAll() {
    for (const node of nodes.values()) {
      node.x = 0;
      node.y = 0;
      node.vx = 0;
      node.vy = 0;
      node.tx = 0;
      node.ty = 0;
      if (node.painted) resetNode(node);
    }
  }

  function collect() {
    const found = Array.from(
      document.querySelectorAll<HTMLElement>(`[${ATTR}]`),
    ).filter((el) => !el.parentElement?.closest(`[${ATTR}]`));

    const next = new Map<HTMLElement, MagneticNode>();
    for (const el of found) {
      const existing = nodes.get(el);
      if (existing) {
        next.set(el, existing);
        continue;
      }
      next.set(el, {
        el,
        strength: numberAttribute(el, "data-magnetic-strength", DEFAULTS.strength),
        radius: numberAttribute(el, "data-magnetic-radius", DEFAULTS.radius),
        max: numberAttribute(el, "data-magnetic-max", DEFAULTS.max),
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        tx: 0,
        ty: 0,
        rect: null,
        painted: false,
      });
    }

    for (const [el, node] of nodes) {
      if (!next.has(el) && node.painted) resetNode(node);
    }

    nodes = next;
    rectsDirty = true;
  }

  function measure() {
    for (const node of nodes.values()) {
      node.rect = node.el.isConnected ? node.el.getBoundingClientRect() : null;
    }
    rectsDirty = false;
  }

  function magnetTarget(node: MagneticNode, activeField: MagneticField) {
    const rect = node.rect;
    if (!rect || rect.width === 0 || rect.height === 0) return false;

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const margin = 24;
    const magnetX =
      viewportWidth / 2 +
      activeField.dirX * activeField.reach * (viewportWidth / 2 - margin);
    const magnetY =
      viewportHeight / 2 +
      activeField.dirY * activeField.reach * (viewportHeight / 2 - margin);

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const dx = magnetX - centerX;
    const dy = magnetY - centerY;
    const distance = Math.hypot(dx, dy) || 1;

    const diagonal = Math.hypot(viewportWidth, viewportHeight) || 1;
    const proximity = clamp(1 - distance / (diagonal * 0.85), 0.25, 1);
    const travel = clamp(Math.max(rect.width, rect.height) * 0.3, 40, 100);
    const amount = travel * activeField.power * proximity;

    node.tx = clamp((dx / distance) * amount, -travel, travel);
    node.ty = clamp((dy / distance) * amount, -travel, travel);
    return true;
  }

  function pointerTarget(node: MagneticNode) {
    node.tx = 0;
    node.ty = 0;
    if (!pointerEnabled || !pointerInside || !node.rect) return false;

    const rect = node.rect;
    if (rect.width === 0 || rect.height === 0) return false;
    const radius = node.radius;
    if (
      pointerX < rect.left - radius ||
      pointerX > rect.right + radius ||
      pointerY < rect.top - radius ||
      pointerY > rect.bottom + radius
    ) {
      return false;
    }

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const nearestX = clamp(pointerX, rect.left, rect.right);
    const nearestY = clamp(pointerY, rect.top, rect.bottom);
    const distance = Math.hypot(pointerX - nearestX, pointerY - nearestY);
    const falloff =
      distance <= 0 ? 1 : Math.max(0, 1 - distance / Math.max(radius, 1));

    node.tx = clamp(
      (pointerX - centerX) * node.strength * falloff,
      -node.max,
      node.max,
    );
    node.ty = clamp(
      (pointerY - centerY) * node.strength * falloff,
      -node.max,
      node.max,
    );
    return true;
  }

  function updateTarget(node: MagneticNode) {
    if (!motionAllowed()) {
      node.tx = 0;
      node.ty = 0;
      return false;
    }
    if (magnetActive() && field) return magnetTarget(node, field);
    return pointerTarget(node);
  }

  function step(node: MagneticNode, active: boolean, dt: number) {
    const stiffness = active ? 210 : 220;
    const damping = active ? 24 : 12;

    const ax = (node.tx - node.x) * stiffness - node.vx * damping;
    const ay = (node.ty - node.y) * stiffness - node.vy * damping;
    node.vx += ax * dt;
    node.vy += ay * dt;
    node.x += node.vx * dt;
    node.y += node.vy * dt;

    const resting =
      Math.abs(node.x - node.tx) < 0.08 &&
      Math.abs(node.y - node.ty) < 0.08 &&
      Math.abs(node.vx) < 0.15 &&
      Math.abs(node.vy) < 0.15;

    if (resting && !active) {
      if (node.painted) {
        node.x = 0;
        node.y = 0;
        node.vx = 0;
        node.vy = 0;
        resetNode(node);
      }
      return false;
    }

    if (!resting) {
      node.el.style.transform = `translate3d(${node.x.toFixed(2)}px, ${node.y.toFixed(2)}px, 0)`;
      if (!node.painted) node.el.setAttribute("data-magnetic-running", "");
      node.painted = true;
      return true;
    }

    return false;
  }

  function frame(now: number) {
    frameId = 0;
    const dt = clamp((now - lastTime) / 1000, 1 / 240, 1 / 30);
    lastTime = now;

    if (rectsDirty) measure();

    let moving = false;
    for (const node of nodes.values()) {
      const active = updateTarget(node);
      if (step(node, active, dt)) moving = true;
    }

    if (moving) schedule();
  }

  function schedule() {
    if (frameId || !motionAllowed()) return;
    lastTime = performance.now();
    frameId = window.requestAnimationFrame(frame);
  }

  function onPointerMove(event: PointerEvent) {
    if (event.pointerType === "touch") return;
    if (!pointerEnabled || !motionAllowed()) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    pointerInside = true;
    schedule();
  }

  function release() {
    if (!pointerInside) return;
    pointerInside = false;
    schedule();
  }

  function onScroll() {
    rectsDirty = true;
    if (pointerInside || magnetActive()) schedule();
  }

  function onPreferenceChange() {
    pointerEnabled = finePointer.matches && !reducedMotion.matches;
    if (!motionAllowed()) {
      if (frameId) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      }
      pointerInside = false;
      resetAll();
      return;
    }
    schedule();
  }

  function setField(next: MagneticField | null) {
    const wasActive = magnetActive();
    field = next;
    if (!motionAllowed()) return;
    if (!wasActive && !magnetActive() && !pointerInside) return;
    schedule();
  }

  const observer = new MutationObserver(() => {
    collect();
    if (pointerInside || magnetActive()) schedule();
  });

  collect();
  observer.observe(document.body, { childList: true, subtree: true });

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  window.addEventListener("blur", release);
  document.documentElement.addEventListener("mouseleave", release);
  reducedMotion.addEventListener("change", onPreferenceChange);
  finePointer.addEventListener("change", onPreferenceChange);

  return {
    setField,
    stop() {
      observer.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("blur", release);
      document.documentElement.removeEventListener("mouseleave", release);
      reducedMotion.removeEventListener("change", onPreferenceChange);
      finePointer.removeEventListener("change", onPreferenceChange);
      if (frameId) window.cancelAnimationFrame(frameId);
      frameId = 0;
      field = null;
      resetAll();
      nodes = new Map();
    },
  };
}
