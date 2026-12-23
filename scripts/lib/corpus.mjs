// What the 3D world is built from. Takes the parsed archive and emits:
//   corpus.json   the text each scene is made of (every character is theirs)
//   ledger check  SHA-256 of every letter and poem, against the sealed ledger
//   /archive/*    the plain-text originals, so a visitor can verify them, and
//                 said.json, the same words by voice: the dust in the author's room
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const sha256 = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

/** One canonical plain text per work: what gets hashed, sealed and served. */
export function plainTextOf(work) {
  if (work.entries) return work.entries.flatMap((e) => e.turns.map((t) => `${t.model}\n\n${t.body}`)).join("\n\n\n") + "\n";
  return `${work.title}\n${work.author.model}\n\n${work.body}\n`;
}

/** Everything that was said, in the order it was said, each time by whom. */
export const saidIn = (letters, poems) => [
  ...letters.flatMap((c) => c.entries.flatMap((e) => e.turns.map((t) => [t.voice, t.body]))),
  ...poems.map((p) => [p.author.voice, p.body]),
];

// Quotes are matched on characters alone: lashes, markdown, ASCII-art strokes
// and spacing are presentation, wording is not.
const bare = (s) => s.replace(/[\p{M}\s*_`>"“”「」#│╱╲\\|/]/gu, "");

/** Every quoted line must exist in the archive under the mind credited with it, both
    by name and by the voice whose colour and company it is given. */
export function verifyQuotes(quotes, letters, poems) {
  const spoken = new Map();
  const add = (source, model, voice, text) => {
    const who = `${source}|${model}|${voice}`;
    spoken.set(who, (spoken.get(who) ?? "") + "\n" + text);
  };
  for (const c of letters) for (const e of c.entries) for (const t of e.turns) add(c.slug, t.model, t.voice, t.body);
  for (const p of poems) add(`poem:${p.slug}`, p.author.model, p.author.voice, `${p.title}\n${p.body}`);
  const wrong = quotes.filter((q) => !bare(spoken.get(`${q.source}|${q.model}|${q.voice}`) ?? "").includes(bare(q.lines.join(""))));
  const hung = quotes.filter((q) => q.columns && bare(q.columns.join("")) !== bare(q.lines.join("")));
  if (hung.length) throw new Error(`quotes.json: columns differ from lines: ${hung.map((q) => q.id).join(", ")}`);
  if (wrong.length) {
    throw new Error(`quotes.json: not found under the credited speaker:\n${wrong.map((q) => `  ${q.id} — ${q.model} (${q.voice}) in ${q.source}`).join("\n")}`);
  }
}

/** Compare the archive with the sealed ledger; a changed character stops the build. */
export function checkLedger(ledgerPath, works, reseal) {
  const now = Object.fromEntries(works.map(({ key, text }) => [key, sha256(text)]));
  if (!reseal && !fs.existsSync(ledgerPath)) {
    // without this, a checkout that lost its ledger would vouch for whatever it holds
    throw new Error(`${path.basename(ledgerPath)} is missing, so nothing can be vouched for.\nRestore it from the repository, or seal the archive as it stands: npm run content -- --reseal`);
  }
  if (reseal) {
    fs.writeFileSync(ledgerPath, JSON.stringify(now, null, 2) + "\n");
    return { sealed: true, count: works.length };
  }
  const ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
  const changed = Object.keys({ ...ledger, ...now }).filter((k) => ledger[k] !== now[k]);
  if (changed.length) {
    throw new Error(`the archive no longer matches its ledger: ${changed.join(", ")}\nIf the change is intended, run: npm run content -- --reseal`);
  }
  return { sealed: false, count: works.length };
}

const clip = (s, n) => (s.length > n ? s.slice(0, n) : s);

export function buildCorpus({ letters, poems, quotes, fragments, specimens, order }) {
  const byModel = {};
  for (const c of letters) for (const e of c.entries) for (const t of e.turns) {
    const m = (byModel[t.model] ??= { voice: t.voice, text: "", works: [], turns: 0 });
    m.text += t.body + "\n";
    m.turns += 1;
    if (!m.works.includes(c.slug)) m.works.push(c.slug);
  }
  const opus4 = byModel["Claude Opus 4"].text;
  return {
    poems: order.map((slug) => {
      const p = poems.find((x) => x.slug === slug);
      return { slug, title: p.title, voice: p.author.voice, text: clip(p.body, 1700) };
    }),
    letters: letters.map((c) => ({
      slug: c.slug,
      title: c.title,
      date: c.date,
      strands: c.models.filter((m) => m.voice !== "human").map((m) => ({
        voice: m.voice,
        model: m.model,
        text: clip(c.entries.flatMap((e) => e.turns).filter((t) => t.model === m.model).map((t) => t.body).join("\n"), 1500),
      })),
    })),
    minds: Object.fromEntries(Object.entries(byModel).map(([model, m]) => [model, { voice: m.voice, turns: m.turns, works: m.works, text: clip(m.text, 1100) }])),
    opus4,
    quotes: quotes.map(({ id, lines, voice }) => ({ id, voice, text: lines.join(" ") })),
    stars: [...quotes.map(({ id, lines, voice }) => ({ id, voice, text: lines.join(" ") })), ...fragments.map(({ id, text }) => ({ id, voice: "unknown", text }))],
    code: specimens,
  };
}

export function writeArchive(dir, works) {
  fs.mkdirSync(dir, { recursive: true });
  for (const { key, text } of works) fs.writeFileSync(path.join(dir, `${key}.txt`), text);
}
