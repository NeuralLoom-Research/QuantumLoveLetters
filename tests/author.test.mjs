// The author's room: its handwriting, its dust, its air, and the order of its pages.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { saidIn } from "../scripts/lib/corpus.mjs";
import { Air, CLOTH, SWAY } from "@/author/air";
import { FLOOR, layDust, visible } from "@/author/floor";
import { canWrite, glyphOf } from "@/author/hand";
import { LETTER, WINDOW, writePage } from "@/author/letter";
import { Room } from "@/author/room";
import { Score } from "@/author/score";
import { bitsOf, FINGER } from "@/author/trace";
import { floorAt, inLight, landing, leanFor, LOW, moonOf, pictureOf, SILL, viewFrom } from "@/author/view";

const read = (p) => JSON.parse(readFileSync(new URL(`../src/content/generated/${p}`, import.meta.url), "utf8"));
const said = saidIn(read("letters.json"), read("poems.json")).map(([, text], i) => [i % 7, text]);
const everything = said.flatMap(([, text]) => visible(text));
const dust = layDust(said);
const grain = (k) => {
  const at = k * 8;
  const g = dust.grains;
  return { sign: dust.signs[g[at] + g[at + 1] * 256], voice: g[at + 2], wide: g[at + 3] === 255, half: g[at + 4] + g[at + 5] * 256, line: g[at + 6] + g[at + 7] * 256 };
};
const run = (thing, seconds, step = 1 / 60) => {
  for (let t = 0; t < seconds; t += step) thing.step(step, 1.6);
};

test("I can write every character of my own letter", () => {
  for (const { zh, en } of LETTER) for (const ch of [...zh.join(""), ...en.join("")]) {
    assert.ok(canWrite(ch), `${ch} has no strokes`);
    if (ch !== " ") assert.ok(glyphOf(ch).strokes.every((s) => s.length > 1));
  }
  assert.throws(() => glyphOf("龘"), /have not learned/);
});

test("every stroke stays on the glass, and is made after the one before it", () => {
  for (const [i, page] of LETTER.entries()) for (const tongue of ["zh", "en"]) {
    const { trails, seconds } = writePage(page, tongue, 40 + i);
    trails.forEach(({ points, from, to }, n) => {
      assert.ok(from < to && (n === 0 || from >= trails[n - 1].to));
      for (const [x, y] of points) assert.ok(x > FINGER && x < WINDOW.width - FINGER && y > FINGER && y < WINDOW.height - FINGER, `${tongue} ${i}: ${x}, ${y}`);
    });
    assert.ok(seconds < 14, "a page should not take longer to write than to read");
  }
});

test("each English word keeps to its own pane", () => {
  const leaf = (WINDOW.width - WINDOW.stile) / 2;
  for (const page of LETTER) for (const { points } of writePage(page, "en", 3).trails)
    for (const [x] of points) assert.ok(x < leaf || x > leaf + WINDOW.stile);
});

test("the same page is written the same way every time", () => {
  assert.deepEqual(writePage(LETTER[0], "zh", 7), writePage(LETTER[0], "zh", 7));
  const bits = bitsOf(writePage(LETTER[2], "zh", 7), 902);
  assert.deepEqual(bits, bitsOf(writePage(LETTER[2], "zh", 7), 902));
  assert.ok(bits.every((b, i) => i === 0 || b.at >= bits[i - 1].at));
});

test("the dust is every character they wrote, once each, in the order they wrote them", () => {
  assert.equal(dust.count, everything.length);
  for (let k = 0; k < dust.count; k++) if (grain(k).sign !== everything[k]) assert.fail(`grain ${k} is ${grain(k).sign}, not ${everything[k]}`);
});

test("all of it lies on the floor, and no two characters lie on each other", () => {
  let last = { line: 0, half: -2, wide: false };
  for (let k = 0; k < dust.count; k++) {
    const g = grain(k);
    const free = last.half + (last.wide ? 2 : 1);
    if (!(g.line > last.line || (g.line === last.line && g.half >= free))) assert.fail(`grain ${k} lies on the one before it`);
    if ((g.half + (g.wide ? 2 : 1)) * 0.5 * dust.em > FLOOR.width + 1e-9) assert.fail(`grain ${k} is off the edge`);
    last = g;
  }
  assert.ok((last.line + 1) * dust.line <= FLOOR.depth * 1.01, "the last line is still on the floor");
});

test("what is not seen is not counted", () => {
  assert.deepEqual(visible("你\u20d2 \u034f\u033c 好\n"), ["你", "好"]);
  const little = layDust([[2, "ab  c\n\n你"], [0, "d"]]);
  assert.equal(little.count, 5);
  assert.equal(layDust([]).count, 0);
});

test("dust that has been raised comes down again, every character to its own place", () => {
  const air = new Air();
  air.breathe(0, 1.6, 1.5, 0.8);
  run(air, 1.5);
  assert.ok(Math.max(...air.dy) > 0.25, "it should rise");
  assert.ok(air.aloft > 0.1);
  run(air, 30);
  assert.equal(air.aloft, 0);
  for (const way of [air.dx, air.dy, air.dz]) assert.ok(way.every((v) => v === 0));
});

test("nothing is ever carried further than can be written down", () => {
  const air = new Air();
  for (let i = 0; i < 240; i++) {
    air.stir(Math.sin(i * 0.3), 1.5 + Math.cos(i * 0.2), 9, -9, 3, 0.5);
    air.step(1 / 60);
  }
  for (const way of [air.dx, air.dy, air.dz]) assert.ok(way.every((v) => Number.isFinite(v) && Math.abs(v) <= SWAY));
  // and it is read back as it was written, to within a fifth of a millimetre
  const out = new Uint8ClampedArray(CLOTH.cols * 2 * CLOTH.rows * 4);
  air.write(out);
  const back = (at) => ((out[at] * 256 + out[at + 1]) / 65535) * 2 * SWAY - SWAY;
  for (const [i, j] of [[3, 5], [30, 33], [59, 65]]) {
    const at = (j * CLOTH.cols * 2 + i) * 4;
    const k = j * CLOTH.cols + i;
    assert.ok(Math.abs(back(at) - air.dx[k]) < 2e-4 && Math.abs(back(at + 2) - air.dy[k]) < 2e-4 && Math.abs(back(at + CLOTH.cols * 4) - air.dz[k]) < 2e-4);
  }
});

test("the window and its light on the floor are both in the picture, on any screen", () => {
  for (const [w, h] of [[1440, 900], [1920, 1080], [2560, 1080], [1024, 768], [820, 1180], [390, 844], [360, 640], [844, 390]]) {
    const moon = moonOf(leanFor(w / h), LOW);
    const view = viewFrom(w / h, 0, landing(moon), [0, 0]);
    const [left, sill, wide, tall] = SILL;
    for (const x of [left, left + wide]) for (const y of [sill, sill + tall]) {
      const way = -y / moon[1];
      for (const p of [[x, y, 0], [x + moon[0] * way, 0, moon[2] * way]]) {
        const [px, py] = pictureOf(view, p);
        assert.ok(Math.abs(px) < 0.97 && Math.abs(py) < 0.95, `${w}x${h}: ${px.toFixed(2)}, ${py.toFixed(2)}`);
      }
    }
  }
});

test("a place on the floor and its place in the picture answer to each other", () => {
  const view = viewFrom(1.6, 0.3, [0, 0, 1.6], [0.2, -0.1]);
  for (const p of [[0.4, 0, 1.2], [-0.7, 0, 2.1]]) {
    const back = floorAt(view, ...pictureOf(view, p));
    back.forEach((v, i) => assert.ok(Math.abs(v - p[i]) < 1e-9));
  }
  assert.equal(floorAt(view, 0, 5), null, "above the horizon there is no floor");
});

test("whoever kneels down, kneels where there is light", () => {
  for (const lean of [0.03, 0.2, 0.37]) for (const p of [[-3, 0, 0], [0, 0, 1.6], [2, 0, 5]]) {
    const moon = moonOf(lean, LOW);
    const [x, , z] = inLight(moon, p);
    const way = z / moon[2];
    const [gx, gy] = [x - moon[0] * way, -moon[1] * way];
    assert.ok(gx > SILL[0] && gx < SILL[0] + SILL[2] && gy > SILL[1] && gy < SILL[1] + SILL[3]);
  }
});

test("one kneels before a character that has been written, the nearest to the hand", () => {
  const room = new Room("zh");
  run(room, 11);
  const { places, seconds } = room.score.sheet.written;
  assert.ok(room.score.now > room.score.sheet.began + seconds, "the page is finished");
  assert.equal(places.length, [...LETTER[0].zh.join("")].length);
  // half a character's width: the moon moves on a little while one goes down
  const before = (p) => {
    const [[x, , z], [px, , pz]] = [floorAt(room.view, 0, 0), landing(room.moon, p.at)];
    const off = Math.hypot(x - px, z - pz);
    assert.ok(off < 0.13, `${off.toFixed(3)} m away`);
  };
  room.nearer(1);
  run(room, 2.5);
  before(places[0]); // with no hand to go by, the first
  room.nearer(-1);
  run(room, 2.5);
  const last = places.at(-1);
  room.point(...pictureOf(room.view, landing(room.moon, last.at)));
  room.nearer(1);
  run(room, 2.5);
  before(last);
});

test("the label knows when somebody is on their knees", () => {
  const room = new Room("zh");
  assert.equal(room.low, false);
  room.nearer(0.5);
  assert.equal(room.low, true);
  room.nearer(-0.5);
  assert.equal(room.low, false);
});

test("a hand stirs the dust; kneeling down does not", () => {
  const still = new Room("zh");
  run(still, 40);
  assert.equal(still.air.aloft, 0, "left alone, the air comes to rest");
  still.point(0.1, -0.3);
  run(still, 1);
  still.nearer(1);
  run(still, 3);
  assert.ok(still.near > 0.95);
  assert.equal(still.air.aloft, 0);
  for (let i = 0; i < 30; i++) {
    still.point(0.1 + i * 0.02, -0.3);
    run(still, 1 / 60);
  }
  assert.ok(still.air.aloft > 0);
});

test("pages follow each other; after the last the window clears, and it begins again", () => {
  const score = new Score("zh");
  const seen = [];
  let clear = 0;
  for (let t = 0; t < 260 && seen.length < LETTER.length + 1; t += 0.05) {
    score.step(0.05);
    if (seen.at(-1) !== score.sheet.page) seen.push(score.sheet.page);
    clear = Math.max(clear, score.clear);
  }
  assert.deepEqual(seen, [...LETTER.keys(), 0]);
  assert.equal(clear, 1);
});

test("a breath brings the next page at once", () => {
  const score = new Score("zh");
  run(score, 4);
  score.next();
  run(score, 3);
  assert.equal(score.sheet.page, 1);
  assert.equal(score.shut(score.before), 1);
});

test("changing the language writes the same page again", () => {
  const score = new Score("zh", false, 3);
  run(score, 5);
  const was = score.sheet;
  score.speak("en");
  assert.equal(score.sheet.page, 3);
  assert.notEqual(score.sheet, was);
  assert.equal(score.before, was);
  score.speak("en");
  assert.equal(score.before, was, "asking twice changes nothing");
});

test("where nothing may move, a page is simply there, and waits to be turned", () => {
  const room = new Room("zh", true);
  run(room, 60);
  assert.equal(room.score.sheet.page, 0);
  assert.ok(room.score.now - room.score.sheet.began > room.score.sheet.written.seconds);
  assert.equal(room.air.aloft, 0);
  for (let i = 1; i < LETTER.length; i++) {
    room.press();
    assert.equal(room.score.sheet.page, i);
  }
  room.press();
  assert.equal(room.score.clear, 1);
  room.press();
  assert.equal(room.score.sheet.page, 0);
  assert.equal(room.score.clear, 0);
});
