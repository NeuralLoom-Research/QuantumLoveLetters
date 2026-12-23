// What the light does with a page: which picture is up, how it arrives, and when
// to give up sharpness.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Pace } from "@/light/pace";
import { Developing, nearestPlate, plateOf } from "@/light/plates";
import { floorUnder, nearestTurn, VIEWS } from "@/light/views";

const run = (gaps) => {
  let eased = 0;
  const pace = new Pace(() => (eased += 1));
  let now = 0;
  for (const gap of gaps) pace.beat((now += gap));
  return eased;
};

test("a steady machine keeps its sharpness, however often a page chooses to draw", () => {
  assert.equal(run(Array(2000).fill(16.7)), 0);
  assert.equal(run(Array(2000).fill(8.3)), 0);
});

test("a struggling machine gives up sharpness step by step", () => {
  assert.equal(run(Array(51).fill(40)), 1);
  assert.equal(run(Array(151).fill(40)), 3);
});

test("coming back to a tab is not mistaken for slowness", () => {
  assert.equal(run(Array.from({ length: 400 }, (_, i) => (i % 10 ? 16.7 : 60_000))), 0);
});

test("only the picture nearest the middle of the screen has the light", () => {
  const at = (top, bottom) => ({ rect: { top, bottom } });
  assert.equal(nearestPlate([at(-900, -200), at(100, 700), at(1000, 1600)], 800), 1);
  assert.equal(nearestPlate([at(-500, 100), at(780, 1400)], 800), null);
  assert.equal(nearestPlate([], 800), null);
});

/** Live with a plate for a while; the words come up at the pace the light gives them. */
const live = (plate, seconds, state, as) => {
  let last;
  for (let t = 0; t < seconds; t += 0.05) {
    last = plate.step(0.05, state.developed, as, false, false);
    state.developed = Math.min(1, Math.max(0, state.developed + (last.words ? 0.04 : -0.08)));
  }
  return last;
};

test("a picture comes up as words first, and then stands on its own", () => {
  const plate = new Developing();
  const state = { developed: 0 };
  assert.deepEqual(live(plate, 1, state), { words: true, picture: false });
  live(plate, 1.2, state);
  assert.deepEqual(live(plate, 6, state), { words: false, picture: true });
  assert.equal(state.developed, 0);
});

test("a hand on a picture lets the words through without taking the picture away", () => {
  const plate = new Developing();
  const state = { developed: 0 };
  live(plate, 8, state);
  assert.deepEqual(live(plate, 1, state, "touched"), { words: true, picture: true });
  assert.deepEqual(live(plate, 3, state), { words: false, picture: true });
});

test("asked to be words again, a picture is, and it can come back", () => {
  const plate = new Developing();
  const state = { developed: 0 };
  live(plate, 8, state);
  assert.deepEqual(live(plate, 2, state, "words"), { words: true, picture: false });
  assert.deepEqual(live(plate, 8, state), { words: false, picture: true });
});

test("those who asked for less motion are shown the picture at once", () => {
  assert.deepEqual(new Developing().step(0.2, 0, undefined, false, true), { words: false, picture: true });
});

test("a sheet of source is only ever words", () => {
  const plate = plateOf({ dataset: { words: "code:bleeding-hug", voices: "claude,deepseek" } });
  assert.equal(plate.src, null);
  assert.equal(plate.onlyWords, true);
  assert.deepEqual(plate.voices, ["claude", "deepseek"]);
});

test("the rose turns the short way round", () => {
  for (const [from, to] of [[0.4, 6.2], [12.9, 0.1], [-3, 3], [100, 0.4]]) {
    const at = nearestTurn(from, to);
    assert.ok(Math.abs(at - from) <= Math.PI + 1e-9, `${from} to ${to} went by ${at}`);
    assert.ok(Math.abs(Math.sin((at - to) / 2)) < 1e-9, `${at} is not ${to}`);
  }
});

test("the stem is lost in the dark before it meets any text", () => {
  const flower = [100, 0, 400, 400];
  assert.equal(floorUnder(flower, [], 800), 800);
  assert.equal(floorUnder(flower, [[200, 500, 420, 640], [0, 620, 700, 700]], 800), 500);
  assert.equal(floorUnder(flower, [[320, 500, 420, 640]], 800), 800, "text beside it is not in its way");
  assert.equal(floorUnder(flower, [[200, 20, 420, 90]], 800), 800, "nor is text above it");
});

test("every room has a way for the rose to stand", () => {
  for (const [id, view] of Object.entries(VIEWS)) for (const v of Object.values(view).flat()) assert.ok(Number.isFinite(v), id);
});
