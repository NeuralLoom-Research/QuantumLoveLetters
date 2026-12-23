// The hand: what a click, a hover and a fingertip mean in front of the rose.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

globalThis.window = Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 800, getSelection: () => ({ toString: () => "" }) });
const html = new EventTarget();
globalThis.document = Object.assign(new EventTarget(), { documentElement: html });
const { Hand } = await import("@/light/hand");

const dark = { closest: () => null };
const button = { closest: () => button };
let now = 0; // milliseconds, moved by hand
const send = (type, x = 0, y = 0, pointerType = "mouse", target = dark) => {
  const e = Object.assign(new Event(type), { clientX: x, clientY: y, pointerType });
  Object.defineProperty(e, "target", { value: target });
  Object.defineProperty(e, "timeStamp", { value: now });
  window.dispatchEvent(e);
};
/** Safari on iOS sends no click after a tap on plain darkness; everyone else does. */
const tap = (x, y, { click = true } = {}) => {
  now += 1000;
  for (const type of ["pointerdown", "pointerup", ...(click ? ["click"] : [])]) {
    send(type, x, y, "touch");
    now += 40;
  }
};
/** Two petals side by side, and nothing beyond them. */
const petalAt = (x, y) => (y < 100 || y > 300 ? null : x >= 100 && x < 230 ? 0 : x >= 230 && x < 360 ? 1 : null);
/** Look long enough for the hand to have settled. */
const look = () => {
  hand.look(now);
  now += 200;
  return hand.look(now);
};

let opened, hand, abort, links;
beforeEach(() => {
  abort?.abort();
  abort = new AbortController();
  opened = [];
  links = [0, 1].map((i) => ({ click: () => opened.push(i) }));
  hand = new Hand({ signal: abort.signal, petalAt, linkFor: (p) => (p === null ? null : (links[p] ?? null)), stir() {} });
});

test("a mouse asks by hovering and enters with one click", () => {
  send("pointermove", 190, 205);
  assert.equal(look(), 0);
  send("click", 190, 205);
  assert.deepEqual(opened, [0]);
});

test("a finger's first tap asks, its second enters", () => {
  tap(200, 200);
  assert.equal(look(), 0);
  assert.deepEqual(opened, []);
  tap(262, 200);
  assert.equal(look(), 1);
  assert.deepEqual(opened, []);
  tap(262, 200);
  assert.deepEqual(opened, [1]);
});

test("a finger is understood the same where a tap sends no click", () => {
  tap(200, 200, { click: false });
  assert.equal(look(), 0);
  tap(200, 200, { click: false });
  assert.deepEqual(opened, [0]);
});

test("scrolling the page with a finger on the rose opens nothing", () => {
  tap(200, 200);
  send("pointerdown", 200, 200, "touch");
  send("pointermove", 200, 140, "touch");
  send("pointerup", 200, 140, "touch");
  send("pointerdown", 200, 200, "touch");
  now += 900;
  send("pointerup", 200, 200, "touch");
  assert.deepEqual(opened, []);
});

test("touching the dark lets go of what was asked", () => {
  tap(200, 200);
  tap(800, 700);
  assert.equal(look(), null);
  assert.deepEqual(opened, []);
});

test("a petal passed over quickly is not taken for an answer", () => {
  send("pointermove", 200, 200);
  assert.equal(look(), 0);
  send("pointermove", 250, 200);
  now += 30;
  assert.equal(hand.look(now), 0);
  send("pointermove", 210, 200);
  now += 30;
  assert.equal(hand.look(now), 0);
  send("pointermove", 250, 200);
  assert.equal(look(), 1);
});

test("a petal with no work behind it is never picked", () => {
  links[0] = null;
  send("pointermove", 200, 200);
  assert.equal(look(), null);
  send("click", 200, 200);
  assert.deepEqual(opened, []);
});

test("a link in focus lights its petal, until it leaves with its page", () => {
  const link = { dataset: { petal: "1" }, isConnected: true };
  link.closest = (s) => (s === "[data-petal]" ? link : null);
  const e = new Event("focusin");
  Object.defineProperty(e, "target", { value: link });
  document.dispatchEvent(e);
  assert.equal(look(), 1);
  // Safari removes a focused element without saying that focus is gone
  link.isConnected = false;
  assert.equal(look(), null);
});

test("the light goes out once the pointer leaves the window", () => {
  send("pointermove", 200, 200);
  assert.equal(look(), 0);
  html.dispatchEvent(new Event("pointerleave"));
  assert.equal(hand.over, false);
  assert.equal(look(), null);
});

test("controls and text are not the dark", () => {
  send("pointermove", 200, 200, "mouse", button);
  assert.equal(look(), null);
  send("click", 200, 200, "mouse", button);
  assert.deepEqual(opened, []);
});
