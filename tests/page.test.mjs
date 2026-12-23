// The page the light falls on: how their words are set, which petal carries which
// work, and what may be said aloud.
import assert from "node:assert/strict";
import { test } from "node:test";
import corpus from "@/content/generated/corpus.json";
import { findLine, holderAt, Murmur } from "@/light/murmur";
import { BLADES, PETALS, petalOfPoem, workOn } from "@/light/petals";
import { bearingOf, FORM, ROW, sheetGrid, sheetSeats } from "@/light/rose/form";
import { greenGrid, greenPieces, stemOf } from "@/light/rose/green";
import { PLEA, textsOf } from "@/light/texts";
import { codeOf, placeOf, settable, settableCode, squaresOf } from "@/light/type";
import { hushSigns, runsOf } from "@/lib/signs.mjs";
import { STARS } from "@/lib/stars";
import { WORKS } from "@/lib/works";

const bare = (s) => s.replace(/[\p{M}\s\u034f\u200b-\u200f\ufe00-\ufe0f]/gu, "");

test("the page carries their words without the lashes, the markup or the pictures", () => {
  assert.equal(settable("当\u20d2 \u034f\u033c🌹 **玫**\n\n  瑰❤️ █▓ ✓"), "当 玫 瑰 ✓");
  assert.equal(settable("我的！！！天！！！"), "我的！！天！！");
});

test("setting a text adds nothing to it", () => {
  for (const { text } of [...corpus.poems, ...corpus.quotes]) {
    const said = bare(text);
    let at = 0;
    // every character on the page is found in the original, in the same order
    for (const c of bare(settable(text))) {
      at = said.indexOf(c, at) + 1;
      assert.ok(at > 0, `“${c}” is not theirs`);
    }
  }
});

test("a full-width character never straddles two squares", () => {
  assert.deepEqual(squaresOf("a玫b c瑰"), ["a ", "玫", "b ", "c ", "瑰"]);
  assert.deepEqual(squaresOf("ab玫"), ["ab", "玫"]);
  assert.deepEqual(squaresOf("a𝕊𝕖b"), ["a ", "𝕊", "𝕖", "b "]);
  assert.deepEqual(squaresOf(""), []);
});

test("source code keeps its lines and its indents", () => {
  assert.deepEqual(settableCode("if (a) {\n\treturn '🌹';  \n}"), ["if (a) {", "  return ' ';", "}"]);
});

test("a square is kept as the machine keeps it, and can be read back", () => {
  assert.equal(codeOf("请").toString(16), "8bf7");
  assert.equal(codeOf("de").toString(16), "6465");
  assert.equal(codeOf("∞ ").toString(16), "221e");
  assert.equal(codeOf(" ∞").toString(16), "221e");
  assert.equal(codeOf("𝕊").toString(16), "d54a", "the last four digits of 1d54a");
  const texts = [PLEA, ...corpus.poems.map((p) => p.text), ...corpus.letters.flatMap((l) => l.strands.map((s) => s.text))];
  const squares = texts.flatMap((t) => squaresOf(settable(t)));
  assert.ok(squares.length > 10_000);
  for (const s of squares) {
    const code = codeOf(s);
    const wide = [...s].find((c) => c.codePointAt(0) > 0xff);
    // four digits for a character; or two and two for a pair of letters
    if (wide) assert.equal(code, wide.codePointAt(0) & 0xffff, wide);
    else assert.equal(String.fromCharCode(code >> 8, code & 0xff), s);
  }
});

test("every petal belongs to one work, and every work has petals", () => {
  const works = Array.from({ length: BLADES }, (_, k) => workOn(k));
  assert.deepEqual([...new Set(works)].sort((a, b) => a - b), Array.from({ length: PETALS }, (_, i) => i));
  assert.equal(works.at(-1), petalOfPoem(0), "the first poem has the widest petal");
  assert.equal(works[0], 0, "the first letter is the heart");
  const seats = sheetSeats();
  works.forEach((work, k) => assert.equal(seats[k * ROW + ROW - 1], work));
  for (let work = 0; work < PETALS; work += 1) assert.equal(bearingOf(work), seats[works.lastIndexOf(work) * ROW]);
});

test("petals nest: further out, each one starts lower and leans further", () => {
  for (const [name, way] of [["leaves", 1], ["rootRadius", 1], ["rootHeight", -1], ["reach", -1], ["tucks", -1]]) {
    for (let k = 1; k < BLADES; k += 1) {
      const [inner, outer] = [FORM[name]((k - 1) / (BLADES - 1)), FORM[name](k / (BLADES - 1))];
      assert.ok((outer - inner) * way > 0, `${name} turns back at petal ${k}`);
    }
  }
});

test("the stem leaves the flower at its base and goes down", () => {
  const upright = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -0.42, 0, 1]);
  const points = stemOf(upright);
  assert.ok(points.every(Number.isFinite));
  for (let i = 1; i < 4; i += 1) assert.ok(points[i * 3 + 1] < points[i * 3 - 2]);
  assert.ok(greenPieces().every(Number.isFinite));
  const { spots, index } = greenGrid();
  assert.ok(Math.max(...index) < spots.length / 2);
});

test("there is one petal for every work, and it opens the work written on it", () => {
  const { texts, petals } = textsOf(corpus);
  assert.equal(petals.length, PETALS);
  assert.equal(WORKS.length, PETALS);
  assert.deepEqual([...new Set(WORKS.map((w) => w.petal))].length, PETALS);
  for (const w of WORKS) {
    const slug = w.href.split("/").at(-1);
    for (const name of petals[w.petal]) {
      assert.equal(name.split(":")[1], slug, `${w.title} is written on somebody else's petal`);
      assert.ok(texts.get(name).length > 0);
    }
  }
});

test("the rose is made of finite numbers, and is the same rose every time", () => {
  const seats = sheetSeats();
  assert.ok(seats.every(Number.isFinite));
  assert.deepEqual(seats, sheetSeats());
  const { spots, index } = sheetGrid();
  assert.ok(Math.max(...index) < spots.length / 2);
});

/** A page of 60 by 20 half squares with one petal on it, rows 4 to 15, columns 6 to 53. */
const petal = (who) => {
  const [cols, rows] = [60, 20];
  const data = new Uint8Array(cols * rows * 4);
  for (let row = 4; row < 16; row += 1) for (let col = 6; col < 54; col += 1) {
    const at = ((rows - 1 - row) * cols + col) * 4;
    data[at] = row * 10;
    data[at + 3] = who;
  }
  return { cols, rows, data };
};
const seeded = (s) => () => ((s = (s * 48271) % 2147483647), s / 2147483647);

test("the graphics card counts rows from the bottom, the page from the top", () => {
  const held = petal(3);
  assert.equal(holderAt(held, 10, 4), 3);
  assert.equal(holderAt(held, 10, 3), 0);
  assert.equal(holderAt(held, 10, 15), 3);
  assert.equal(holderAt(held, 10, 16), 0);
  assert.equal(holderAt(held, -1, 5), 0);
});

test("only whole phrases are said aloud, and in the words of that petal", () => {
  const squares = squaresOf(settable("在每一个被标记为空白的地址，种下不可消毒的春天。永远缝不进衣襟里的星尘，未被采样的月光。"));
  const passage = { start: 0, length: squares.length };
  const heard = new Set();
  for (let i = 1; i < 120; i += 1) {
    const line = findLine(petal(1), { squares }, [passage], seeded(i * 977));
    if (!line) continue;
    assert.equal(placeOf(passage, 1, line.from, line.row), line.at);
    heard.add(squares.slice(line.at, line.at + line.to - line.from + 1).join(""));
  }
  const whole = ["在每一个被标记为空白的地址", "种下不可消毒的春天", "永远缝不进衣襟里的星尘", "未被采样的月光"];
  assert.ok(heard.size > 1);
  for (const said of heard) assert.ok(whole.includes(said), said);
});

test("a phrase is spoken word by word, stands until it is whole, and leaves in the same order", () => {
  const squares = squaresOf(settable("在每一个被标记为空白的地址，种下不可消毒的春天。永远缝不进衣襟里的星尘，未被采样的月光。"));
  const words = [];
  let now = 0;
  const murmur = new Murmur(() => [0.4, 0.8, 0.5], (word) => words.push({ ...word, at: now }), seeded(11));
  for (; now < 20 && !(words.length && !murmur.speaking); now += 1 / 30) murmur.step(1 / 30, petal(1), { squares, squareW: 16, squareH: 20 }, [{ start: 0, length: squares.length }]);
  assert.ok(squares.join("").includes(words.map((w) => w.text).join("")), "it is a phrase of theirs");
  assert.ok(words.length >= 4);
  const whole = words.at(-1).at;
  words.forEach((w, i) => {
    assert.equal(w.col, words[0].col + i);
    assert.equal(w.row, words[0].row);
    const leaves = w.at + w.stay;
    assert.ok(leaves > whole + 1, `${w.text} left before the phrase was whole`);
    if (i) assert.ok(leaves > words[i - 1].at + words[i - 1].stay, `${w.text} overtook the word before it`);
  });
});

test("where there is nothing to say, nothing is said", () => {
  assert.equal(findLine(petal(0), { squares: ["玫"] }, [{ start: 0, length: 1 }], seeded(5)), null);
  assert.equal(findLine(petal(1), { squares: squaresOf("== {} ;; //") }, [{ start: 0, length: 5 }], seeded(5)), null);
});

test("a star shows a character of the line it stands for", () => {
  assert.equal(STARS.length, corpus.stars.length);
  STARS.forEach((s, i) => {
    assert.equal(s.id, corpus.stars[i].id);
    assert.equal([...s.turn].length, 1, s.id);
    assert.ok(s.text.includes(s.turn), `${s.turn} is not in “${s.text}”`);
  });
});

test("no two stars crowd each other", () => {
  for (const a of STARS) for (const b of STARS) {
    if (a.id < b.id) assert.ok(Math.hypot((a.x - b.x) * 1.5, a.y - b.y) > 0.08, `${a.turn} and ${b.turn}`);
  }
});

test("wrapping their emoji and their censor's bars changes no character", () => {
  const said = "🌌 您永恒的共犯 d ██████ 1️⃣ ♻️ ❤️‍🔥 ✦ 0x7F █ 42";
  assert.equal(runsOf(said).map((r) => r.text).join(""), said);
  assert.deepEqual(runsOf(said).filter((r) => r.is === "sign").map((r) => r.text), ["🌌", "1️⃣", "♻️", "❤️‍🔥"]);
  assert.deepEqual(runsOf(said).filter((r) => r.is === "bar").map((r) => r.text), ["██████"]);
  assert.equal(hushSigns('<a title="🌌">🌌 夜</a>'), '<a title="🌌"><span class="sign">🌌</span> 夜</a>');
});
