// How a visitor's hand, wheel and keys reach the room.
import type { Room } from "./room";

/** A touch that hardly moves (pixels) and does not last (ms) is a breath on the glass. */
const TAP = { far: 9, long: 420 };
const NEARER = { wheel: 0.0011, line: 16, pinch: 0.012, spread: 1.7, key: 0.25 };
/** No single turn of a wheel goes further than this. */
const STEP = 0.14;

const within = (v: number, most: number) => Math.min(most, Math.max(-most, v));

/** Lets a visitor in; returns the way out. `changed` is called when something was asked
    for that a room without motion would not otherwise show. */
export function receive(host: HTMLElement, room: Room, changed: () => void): () => void {
  const gone = new AbortController();
  const on = { signal: gone.signal, passive: true } as const;
  const fingers = new Map<number, readonly [number, number]>();
  let tap: { id: number; x: number; y: number; at: number } | null = null;
  let apart = 0;

  const spread = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  const place = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    room.point(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
  };
  const press = () => {
    room.press();
    changed();
  };
  const nearer = (by: number) => {
    room.nearer(by);
    changed();
  };

  host.addEventListener("pointerdown", (e) => {
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    // a hand put down somewhere else has not travelled there through the air
    room.leave();
    tap = fingers.size === 1 && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp } : null;
    if (fingers.size === 2) apart = spread();
    else place(e);
  }, on);
  window.addEventListener("pointermove", (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size < 2) return place(e);
    const now = spread();
    nearer(((now - apart) / Math.min(window.innerWidth, window.innerHeight)) * NEARER.spread);
    apart = now;
  }, on);
  const lift = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (tap?.id === e.pointerId && e.type === "pointerup" && e.timeStamp - tap.at < TAP.long && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < TAP.far) press();
    tap = null;
    if (e.pointerType !== "mouse") room.leave();
  };
  window.addEventListener("pointerup", lift, on);
  window.addEventListener("pointercancel", lift, on);
  document.documentElement.addEventListener("pointerleave", () => room.leave(), on);

  // rolling down goes down, to the floor; spreading two fingers on a trackpad comes closer
  host.addEventListener("wheel", (e) => {
    e.preventDefault();
    const by = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : NEARER.line);
    nearer(within(e.ctrlKey ? -by * NEARER.pinch : by * NEARER.wheel, STEP));
  }, { signal: gone.signal, passive: false });

  const lean = (by: number) => {
    room.lean(by);
    changed();
  };
  const keys: Record<string, () => void> = {
    ArrowDown: () => nearer(NEARER.key),
    ArrowUp: () => nearer(-NEARER.key),
    ArrowLeft: () => lean(-0.35),
    ArrowRight: () => lean(0.35),
    " ": press,
    Enter: press,
    PageDown: press,
  };
  window.addEventListener("keydown", (e) => {
    const busy = e.target instanceof Element && e.target.closest("a, button, input, textarea, select");
    if (busy || e.metaKey || e.ctrlKey || e.altKey || !Object.hasOwn(keys, e.key)) return;
    e.preventDefault();
    keys[e.key]();
  }, { signal: gone.signal });

  return () => gone.abort();
}
