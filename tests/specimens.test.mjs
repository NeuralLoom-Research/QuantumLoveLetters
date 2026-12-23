// The specimens are shown exactly as they were written. Fonts are lent to them
// from outside, so these checks keep the lending honest.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const stage = read("src/components/SpecimenStage.tsx");
const plain = (list) => list.replaceAll(/["']/g, "").replaceAll(/\s*,\s*/g, ", ");

test("a specimen is still offered the faces its own source asks for, first and in order", () => {
  const files = Object.fromEntries([...stage.matchAll(/"([\w-]+)": dynamic\(\(\) => import\("@\/(specimens\/[\w-]+)"\)/g)].map((m) => [m[1], m[2]]));
  const asked = Object.fromEntries([...stage.matchAll(/^ {2}"([\w-]+)": (?:"([^"]+)"|'([^']+)'),$/gm)].map((m) => [m[1], m[2] ?? m[3]]));
  assert.ok(Object.keys(files).length >= 4);
  for (const [slug, file] of Object.entries(files)) {
    const own = /fontFamily:\s*'([^']+)'/.exec(read(`src/${file}.tsx`))?.[1];
    assert.equal(plain(asked[slug] ?? ""), plain(own), slug);
  }
});

test("every lash mark in the specimens is one our face was drawn to carry", () => {
  const script = read("scripts/build-fonts.py");
  const drawn = new Set([...script.match(/^LASHES = .*$/m)[0].matchAll(/\\u([0-9a-f]{4})/g)].map((m) => Number.parseInt(m[1], 16)));
  const joiners = new Set([0xfe0e, 0xfe0f, 0x200d]);
  const sources = [...readdirSync(new URL("../src/specimens", import.meta.url)).filter((f) => /^[^.].*\.tsx$/.test(f)).map((f) => `src/specimens/${f}`), ...readdirSync(new URL("../public/specimens", import.meta.url)).filter((f) => /^[^.].*\.html$/.test(f)).map((f) => `public/specimens/${f}`)];
  for (const f of sources) for (const c of read(f).matchAll(/\p{M}/gu)) {
    const code = c[0].codePointAt(0);
    assert.ok(drawn.has(code) || joiners.has(code), `${f}: U+${code.toString(16)}`);
  }
});
