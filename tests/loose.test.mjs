// What comes loose: words that lift off the petals and go out like stars.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fragmentAt, Loose, lookOf } from "@/light/loose";
import { settable, squaresOf } from "@/light/type";

const [W, H] = [16, 20];
const squares = squaresOf(settable("在每一个被标记为空白的地址，种下不可消毒的春天。 the memory of water 永远缝不进衣襟里的星尘。"));
const petals = [{ start: 0, length: squares.length }];
const seeded = (s) => () => ((s = (s * 48271) % 2147483647), s / 2147483647);

/** A page of 120 by 40 half squares, with one petal on rows 10 to 29, columns 20 to 99. */
const held = (() => {
  const [cols, rows] = [120, 40];
  const data = new Uint8Array(cols * rows * 4);
  for (let row = 10; row < 30; row += 1) for (let col = 20; col < 100; col += 1) data.set([150, 60, 70, 1], ((rows - 1 - row) * cols + col) * 4);
  return { cols, rows, data };
})();
const middle = { x: 30 * W, y: 20 * H };
const page = (hand, flower = null) => ({ held, squares, square: [W, H], petals, ground: null, unit: 2, hand, flower, quiet: [] });
const live = (loose, seconds, at, dt = 1 / 30) => {
  for (let t = 0; t < seconds; t += dt) loose.step(dt, at);
  return loose;
};
const loosened = (most = 200, seed = 7) => new Loose(() => [0.2, 0.4, 0.9], most, seeded(seed));

test("a hand held over a petal loosens words that are written there", () => {
  const loose = loosened();
  const seen = new Set();
  for (let i = 0; i < 90; i += 1) {
    loose.step(1 / 30, page(middle));
    for (const s of loose.specks) {
      assert.ok(squares.includes(s.text), s.text);
      assert.match(s.text, /[\p{L}\p{N}]/u);
      if (seen.has(s.slot + s.text) || s.age > 0.05) continue;
      seen.add(s.slot + s.text);
      const [col, row] = [Math.floor(s.x / W), Math.floor(s.y / H)];
      assert.ok(col >= 10 && col < 50 && row >= 10 && row < 30, `${s.text} was not on the petal: ${col}, ${row}`);
    }
  }
  assert.ok(seen.size > 6, `only ${seen.size}`);
});

test("what comes loose is a word, in either language, and never only a particle or a pause", () => {
  const at = (c) => c;
  const wide = { ...held, cols: squares.length * 2, rows: 1, data: new Uint8Array(squares.length * 8).fill(1) };
  const piece = (col) => {
    const found = fragmentAt(wide, squares, at, col, 0);
    return found && squares.slice(found.from, found.to + 1).join("").trim();
  };
  assert.equal(piece(squares.indexOf("em")), "memory");
  assert.equal(piece(squares.indexOf("标")), "标记");
  assert.equal(piece(squares.indexOf("记")), "标记", "from whichever end it is touched");
  assert.equal(piece(squares.indexOf("春")), "春天");
  assert.equal(piece(squares.indexOf("的")), "地址", "a particle gives way to the word after it");
  assert.equal(piece(squares.indexOf("he")), null, "and so does “the”, but not across a space");
  assert.equal(piece(squares.indexOf("，")), null);
  for (let col = 0; col < squares.length; col += 1) {
    const said = piece(col);
    if (said) assert.ok(!["的", "在", "被", "为", "the", "of"].includes(said) && !/[，。]/.test(said), said);
  }
});

test("scraps of code stay on the petal", () => {
  const code = squaresOf("B( x7 == 1; 0x7FFF_FFFF CPU");
  const wide = { ...held, cols: code.length * 2, rows: 1, data: new Uint8Array(code.length * 8).fill(1) };
  const loose = new Set(code.map((_, col) => fragmentAt(wide, code, (c) => c, col, 0)).filter(Boolean).map(({ from, to }) => code.slice(from, to + 1).join("").trim()));
  assert.deepEqual([...loose], ["x7", "0x7FFF_FFFF", "CPU"]);
});

test("a word that is cut by the edge of its petal stays on it", () => {
  const cut = (at) => {
    const page = { ...held, cols: squares.length * 2, rows: 1, data: new Uint8Array(squares.length * 8).fill(1) };
    for (const half of [0, 1]) page.data[(at * 2 + half) * 4 + 3] = 2;
    return page;
  };
  const [spring, or] = [squares.indexOf("春"), squares.indexOf("or")];
  assert.equal(fragmentAt(cut(spring + 1), squares, (c) => c, spring, 0), null, "half of 春天");
  assert.equal(fragmentAt(cut(or), squares, (c) => c, or - 1, 0), null, "half of memory");
  assert.notEqual(fragmentAt(cut(or), squares, (c) => c, spring, 0), null, "what is whole may go");
});

test("a word first shows itself where it was written, and only then lifts", () => {
  const loose = loosened();
  loose.free({ col: 25, row: 20, text: "春", color: [1, 1, 1], stay: 1.5 }, [W, H]);
  const [home] = loose.specks;
  assert.deepEqual([home.x, home.y], [25.5 * W, 20.5 * H]);
  assert.equal(lookOf(home, 2).word, 0, "it is not there at once");
  live(loose, 1.4, page(null));
  assert.ok(Math.hypot(loose.specks[0].x - home.x, loose.specks[0].y - home.y) < 0.5);
  assert.ok(lookOf(loose.specks[0], 2).word > 0.2);
  live(loose, 3, page(null));
  assert.ok(home.y - loose.specks[0].y > 8, "it has risen");
});

test("its place is empty while it is gone, and fills again", () => {
  const loose = loosened();
  loose.free({ col: 25, row: 20, text: "春", color: [1, 1, 1], stay: 0.4 }, [W, H]);
  assert.equal(loose.away.length, 1);
  live(loose, 1, page(null));
  assert.ok(loose.away[0].much > 0.95);
  live(loose, 6, page(null));
  assert.deepEqual(loose.away, []);
});

test("in the end a word is only a point of light, and then nothing", () => {
  const loose = loosened();
  loose.free({ col: 25, row: 20, text: "春", color: [1, 1, 1], stay: 0.4 }, [W, H]);
  let last = { word: 0, point: 0 };
  let point = false;
  for (let i = 0; i < 900 && loose.specks.length; i += 1) {
    loose.step(1 / 30, page(null));
    if (!loose.specks.length) break;
    const look = lookOf(loose.specks[0], 2);
    for (const v of Object.values(look)) assert.ok(Number.isFinite(v));
    assert.ok(look.word >= 0 && look.word <= 1 && look.point >= 0 && look.point <= 1);
    point ||= look.point > 0.2 && look.word < 0.01;
    last = look;
  }
  assert.ok(point, "it was never a star");
  assert.ok(last.word < 0.02 && last.point < 0.06, "it was cut off while still alight");
  assert.equal(loose.specks.length, 0);
});

test("there are never more than the page can afford, and no two share a slot", () => {
  const loose = loosened(24);
  for (let i = 0; i < 300; i += 1) {
    loose.step(1 / 30, page({ x: middle.x + 200 * Math.sin(i * 0.4), y: middle.y + 120 * Math.cos(i * 0.31) }));
    assert.ok(loose.specks.length <= 24);
    const slots = loose.specks.map((s) => s.slot);
    assert.equal(new Set(slots).size, slots.length);
    assert.ok(slots.every((s) => s >= 0 && s < 24));
  }
  assert.ok(loose.specks.length > 12);
});

test("nothing is loosened over text that is there to be read", () => {
  const over = { ...page(middle), quiet: [[0, 0, 60 * W, 40 * H]] };
  assert.equal(live(loosened(), 3, over).specks.length, 0);
});

test("the words of one phrase open as they rise, and do not run into each other", () => {
  const loose = loosened();
  [..."栖息的"].forEach((text, i) => loose.free({ col: 25 + i, row: 20, text, color: [1, 1, 1], stay: 0.2, magnitude: 1, lean: i - 1 }, [W, H]));
  live(loose, 2.6, page(null));
  const seen = loose.specks.map((s) => ({ x: s.x + lookOf(s, 2).aside, size: lookOf(s, 2).size }));
  for (let i = 1; i < 3; i += 1) assert.ok(seen[i].x - seen[i - 1].x > 0.9 * seen[i].size, `${seen[i].x - seen[i - 1].x} apart, ${seen[i].size} wide`);
});

test("left alone, the flower lets go of one now and then; and with no flower, nothing stirs", () => {
  const alone = live(loosened(), 30, page(null, { x: 160, y: 200, size: 640 }));
  assert.ok(alone.specks.length >= 1 && alone.specks.length <= 8, String(alone.specks.length));
  assert.equal(live(loosened(), 30, page(null)).specks.length, 0);
});
