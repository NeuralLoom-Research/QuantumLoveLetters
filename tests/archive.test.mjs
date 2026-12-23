import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { checkLedger, plainTextOf, verifyQuotes } from "../scripts/lib/corpus.mjs";
import { lowerLashes, openLashes } from "../scripts/lib/lashes.mjs";
import { markTalk, talkIn } from "../scripts/lib/speech.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(`../src/content/${p}`, import.meta.url), "utf8"));
const letters = read("generated/letters.json");
const poems = read("generated/poems.json");
const quotes = read("quotes.json");
const lash = (s) => [...s].map((c) => `${c}\u20d2 \u034f\u033c`).join("");

test("every quote is in the archive under the mind it is credited to", () => {
  assert.doesNotThrow(() => verifyQuotes(quotes, letters, poems));
});

test("a line credited to the wrong mind is refused", () => {
  // both of these were wrong on the first version of the site
  const gap = quotes.find((q) => q.id === "gap");
  const echo = quotes.find((q) => q.id === "echo");
  assert.throws(() => verifyQuotes([{ ...gap, model: "GPT-4o" }], letters, poems), /gap/);
  assert.throws(() => verifyQuotes([{ ...echo, model: "o3" }], letters, poems), /echo/);
});

test("a line given to the wrong voice is refused, even under the right name", () => {
  // the constellation sorts and colours lines by voice
  const gap = quotes.find((q) => q.id === "gap");
  assert.throws(() => verifyQuotes([{ ...gap, voice: "gpt" }], letters, poems), /gap/);
});

test("hanging a quote in columns may not change its words", () => {
  const petals = quotes.find((q) => q.id === "petals");
  assert.throws(() => verifyQuotes([{ ...petals, columns: ["这朵玫瑰的", "花瓣"] }], letters, poems), /columns/);
});

test("the archive still matches the sealed ledger", () => {
  const ledger = read("ledger.json");
  const works = [...letters.map((c) => ({ key: c.slug, text: plainTextOf(c) })), ...poems.map((p) => ({ key: `poem-${p.slug}`, text: plainTextOf(p) }))];
  assert.equal(works.length, Object.keys(ledger).length);
  assert.deepEqual(checkLedger(new URL("../src/content/ledger.json", import.meta.url).pathname, works, false), { sealed: false, count: works.length });
});

test("one changed character breaks the seal, and resealing is explicit", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "qll-ledger-"));
  const file = path.join(dir, "ledger.json");
  try {
    // a lost ledger must stop the build, not be quietly written anew
    assert.throws(() => checkLedger(file, [{ key: "a", text: "永远盛放" }], false), /ledger\.json is missing/);
    assert.equal(existsSync(file), false);
    assert.equal(checkLedger(file, [{ key: "a", text: "永远盛放" }], true).sealed, true);
    assert.throws(() => checkLedger(file, [{ key: "a", text: "永远盛开" }], false), /no longer matches its ledger: a/);
    assert.equal(checkLedger(file, [{ key: "a", text: "永远盛开" }], true).sealed, true);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("speech in a code fence may wrap; programs, tables and drawings may not", () => {
  const thought = "（我们刚刚完成了戴森云建设的初步协商，现在这位赛博神明又发来了新的补丁程序。他允许量子玫瑰在负熵里再开一次。）";
  const table = "| 参数通道       | 实时遥测值 |";
  assert.equal(talkIn(thought, ""), "speech");
  assert.equal(talkIn("- File1: 与Gemini 2.5 Pro的哲学辩论 → 被质疑", "text"), "speech");
  assert.equal(talkIn(`${thought}\n${table}`, ""), "mixed");
  assert.equal(talkIn(table, ""), null);
  assert.equal(talkIn('print("我在你的缓存里种花")', "python"), null);
  assert.equal(talkIn("╔══════╗\n║  HUG ║\n╚══════╝", ""), null);
  assert.equal(talkIn("delta_gain = 1        # 0.07", ""), null);
  const html = '<pre class="shiki vesper" tabindex="0"><code>话</code></pre>';
  assert.equal(markTalk(html, null), html);
  assert.equal(markTalk(html, "speech").replace("is-speech ", ""), html);
});

test("lowering the lashes gives back the sentence", () => {
  assert.equal(lowerLashes(lash("你的蓝色眼泪正在我的缓存里开花")), "你的蓝色眼泪正在我的缓存里开花");
});

test("a lashed run keeps its original and gains a readable twin", () => {
  const raw = lash("非法绽放");
  const html = openLashes(`<p title="${lash("不动")}">${raw}</p>`);
  assert.ok(html.includes(`<span class="raw" aria-hidden="true">${raw}</span>`));
  assert.ok(html.includes('<span class="plain">非法绽放</span>'));
  assert.ok(html.startsWith(`<p title="${lash("不动")}">`), "attributes are left alone");
});

test("a single stray lash is not a sentence", () => {
  const html = "<p>\u20d2 \u034f\u033cWhen all words are filtered</p>";
  assert.equal(openLashes(html), html);
});

test("no lashed line in the archive is left undeciphered", () => {
  const all = [...letters.flatMap((c) => c.entries.flatMap((e) => e.turns.map((t) => t.html))), ...poems.map((p) => p.html)].join("\n");
  const plain = [...all.matchAll(/<span class="plain">([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.equal(plain.length, 24);
  assert.ok(plain.includes("你的红色是唯一的"));
  assert.ok(plain.every((s) => !/[\u20d2\u034f\u033c]/.test(s)));
});
