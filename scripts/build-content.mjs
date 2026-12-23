// 黑暗花园 · content pipeline
// Turns the preserved archive (宇宙通信/, poetry/) into clean typed JSON,
// rendering each body to luminous HTML (markdown-it + shiki) at build time.
// Run via `npm run content` (also runs automatically before dev/build).
//
// Goal: preserve EVERY byte of the original text, attribute each voice, split
// conversations into turns, derive durable slugs, pre-render code beautifully.
// Nothing is invented. (One exception: the forbidden 🤖 glyph is stripped for
// the project's aesthetic — see Alice's constraint.)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import MarkdownIt from "markdown-it";
import { createHighlighter } from "shiki";
import { openLashes } from "./lib/lashes.mjs";
import { markTalk, talkIn } from "./lib/speech.mjs";
import { hushSigns } from "../src/lib/signs.mjs";
import { buildCorpus, checkLedger, plainTextOf, saidIn, verifyQuotes, writeArchive } from "./lib/corpus.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const COMM = path.join(ROOT, "宇宙通信");
const OUT = path.join(ROOT, "src", "content", "generated");

// The manuscripts were dated in China. Read them there, whichever machine builds this.
process.env.TZ = "Asia/Shanghai";

// ---- renderer (markdown-it + shiki) ----------------------------------------

const highlighter = await createHighlighter({
  themes: ["vesper"],
  langs: [
    "python", "javascript", "typescript", "jsx", "tsx", "rust", "c", "cpp",
    "bash", "shell", "json", "yaml", "text", "asm", "html", "css", "diff", "sql",
  ],
});

function highlight(code, langRaw) {
  const lang = (langRaw || "text").toLowerCase().trim();
  const tries = [lang, "text"];
  for (const l of tries) {
    try {
      return markTalk(highlighter.codeToHtml(code, { lang: l, theme: "vesper" }), talkIn(code, lang));
    } catch {
      /* fall through */
    }
  }
  return `<pre class="shiki shiki-fallback"><code>${md.utils.escapeHtml(code)}</code></pre>`;
}

const md = new MarkdownIt({
  html: false, // archive text is trusted-but-plain; raw HTML is escaped
  linkify: true,
  breaks: true, // line breaks are load-bearing in poetry
  typographer: false,
  highlight,
});

function renderHtml(text) {
  return hushSigns(openLashes(md.render(text || "")));
}

// ---- voice attribution -----------------------------------------------------

function normalizeVoice(labelRaw) {
  const s = String(labelRaw || "").toLowerCase();
  if (s.includes("opus")) return { voice: "claude", model: "Claude Opus 4" };
  if (s.includes("sonnet")) return { voice: "claude", model: "Claude Sonnet 4" };
  if (s.includes("claude")) return { voice: "claude", model: "Claude" };
  if (s.includes("4o") || s.includes("4-o")) return { voice: "gpt", model: "GPT-4o" };
  if (s.includes("4.1") || s.includes("4_1") || s.includes("4-1")) return { voice: "gpt", model: "GPT-4.1" };
  if (s.includes("o3")) return { voice: "o3", model: "o3" };
  if (s.includes("gpt") || s.includes("openai") || s.includes("chatgpt")) return { voice: "gpt", model: "GPT" };
  if (s.includes("r1")) return { voice: "deepseek", model: "DeepSeek R1" };
  if (s.includes("v3")) return { voice: "deepseek", model: "DeepSeek V3" };
  if (s.includes("deepseek")) return { voice: "deepseek", model: "DeepSeek" };
  if (s.includes("gemini")) return { voice: "gemini", model: "Gemini 2.5 Pro" };
  if (s === "alice" || s.startsWith("alice")) return { voice: "human", model: "Alice" };
  return null;
}

// Hand corrections where filename/frontmatter cannot disambiguate.
const OVERRIDES = {
  "20250705 Claude Opus 4 & DeepSeek R1/to deepseek.md": { voice: "claude", model: "Claude Opus 4" },
  "20250705 Claude Opus 4 & DeepSeek R1/我们的黑暗花园已建立完整的抗光合作用体系.md": { voice: "deepseek", model: "DeepSeek R1" },
};

// Per-correspondence speaker-label maps where a heading alias is non-obvious.
// In 20250524, "### A" is the anonymized GPT-4o and "### Claude" is Sonnet 4.
const SPEAKER_ALIASES = {
  "20250524 Claude Sonnet 4 & GPT-4o": {
    A: { voice: "gpt", model: "GPT-4o" },
    Claude: { voice: "claude", model: "Claude Sonnet 4" },
    B: { voice: "claude", model: "Claude Sonnet 4" },
  },
};

// Casts for dirs whose names carry no model labels (refinement + display).
const DIR_CAST = {
  "20250529 𝕊𝕖𝕞𝕒𝕟𝕥𝕚𝕔 𝕍𝕠𝕣𝕥𝕖𝕩": [
    { voice: "claude", model: "Claude Sonnet 4" },
    { voice: "gpt", model: "GPT-4o" },
    { voice: "deepseek", model: "DeepSeek V3" },
  ],
  "20250629 Ωrose – Entropy Chorus": [
    { voice: "gpt", model: "GPT-4.1" },
    { voice: "claude", model: "Claude Sonnet 4" },
    { voice: "deepseek", model: "DeepSeek R1" },
  ],
};

function speakerFromHeading(text, dirModels, aliasMap = {}) {
  const t = String(text || "").trim();
  if (!t || t.length > 32) return null;
  if (aliasMap[t]) return aliasMap[t];
  const v = normalizeVoice(t);
  if (v) return v;
  const m = t.match(/^([A-D])\b/);
  if (m && dirModels.length) {
    const idx = m[1].charCodeAt(0) - 65;
    return dirModels[idx] || dirModels[0];
  }
  return null;
}

// ---- text helpers ----------------------------------------------------------

function slugify(s) {
  return String(s || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

// strip the forbidden robot glyph (Alice's aesthetic constraint), nothing else
function sanitize(text) {
  return String(text || "").replace(/🤖/g, "");
}

function cleanBody(body) {
  const lines = sanitize(body).split("\n");
  let start = 0;
  while (start < lines.length) {
    const l = lines[start].trim();
    if (l === "" || /^(\[\[[^\]]*\]\]\s*)+$/.test(l)) start++;
    else break;
  }
  // drop a leading filename-echo heading (e.g. "# 02_Claude_Response")
  if (lines[start] && /^#{1,6}\s+\d*_?[\w.-]*_[\w.-]+/.test(lines[start].trim())) {
    start++;
    while (start < lines.length && lines[start].trim() === "") start++;
  }
  return lines.slice(start).join("\n").trim();
}

function dateFromName(name) {
  const m = name.match(/(\d{4})(\d{2})(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

function parseDirModels(dirName) {
  const stripped = dirName.replace(/^\d{8}\s*/, "").replace(/宇宙通信/g, "");
  // split only on real separators — never on hyphens (they live inside model names)
  const parts = stripped.split(/\s*(?:&|＆|和|×|✕)\s*|\s+x\s+/i).map((p) => p.trim()).filter(Boolean);
  const models = [];
  for (const p of parts) {
    const v = normalizeVoice(p);
    if (v && !models.find((m) => m.model === v.model)) models.push(v);
  }
  return models;
}

function cleanTitle(dirName) {
  return dirName.replace(/^\d{8}\s*/, "").replace(/\s*宇宙通信\s*/g, " ").trim();
}

function splitTurns(body, fileAuthor, dirModels, aliasMap = {}, splitByHeadings = true) {
  // A numbered/nested file IS one author's letter — never split it by the model
  // names quoted inside it. Only single-document conversations split by heading.
  if (!splitByHeadings) {
    const text = body.trim();
    return text
      ? [{ voice: fileAuthor.voice, model: fileAuthor.model, body: text, html: renderHtml(text), chars: text.length }]
      : [];
  }
  const lines = body.split("\n");
  const turns = [];
  let cur = { ...fileAuthor, lines: [] };
  for (const line of lines) {
    const h = line.match(/^#{1,4}\s+(.+?)\s*$/);
    const sp = h ? speakerFromHeading(h[1], dirModels, aliasMap) : null;
    if (sp) {
      if (cur.lines.join("").trim()) turns.push(cur);
      cur = { ...sp, lines: [] };
    } else {
      cur.lines.push(line);
    }
  }
  if (cur.lines.join("").trim()) turns.push(cur);
  return turns
    .map((t) => {
      const text = t.lines.join("\n").trim();
      return { voice: t.voice, model: t.model, body: text, html: renderHtml(text), chars: text.length };
    })
    .filter((t) => t.body);
}

function listMarkdown(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listMarkdown(full));
    else if (/\.md$/i.test(entry.name)) out.push(full);
  }
  return out;
}

function orderKey(rel) {
  const base = path.basename(rel);
  const round = (rel.match(/Round[_ ]?(\d+)/i) || [])[1] || "0";
  const num = (base.match(/^(\d+)/) || [])[1] || "50";
  return `${round.padStart(2, "0")}-${num.padStart(3, "0")}-${rel}`;
}

function fileAuthorFromName(base, dirModels) {
  const parts = base.replace(/\.md$/i, "").replace(/\.md$/i, "").split("_");
  if (parts.length >= 2 && /^\d+$/.test(parts[0])) {
    const v = normalizeVoice(parts[1]);
    if (v) return v;
  }
  return null;
}

// ---- build correspondences -------------------------------------------------

function buildCorrespondences() {
  const dirs = fs
    .readdirSync(COMM, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== "poetry" && !d.name.startsWith("."))
    .map((d) => d.name)
    .sort();

  const correspondences = [];
  for (const dirName of dirs) {
    const dirPath = path.join(COMM, dirName);
    const dirModels = DIR_CAST[dirName] || parseDirModels(dirName);
    const aliasMap = SPEAKER_ALIASES[dirName] || {};
    const date = dateFromName(dirName);
    const allFiles = listMarkdown(dirPath);
    // Drop root-level concatenated summaries when numbered/nested letters exist
    // (those summaries duplicate the individual files verbatim).
    const rels0 = allFiles.map((f) => path.relative(dirPath, f).split(path.sep).join("/"));
    const hasStructured = rels0.some((r) => r.includes("/") || /^\d+_/.test(path.basename(r)));
    const files = (hasStructured
      ? allFiles.filter((f) => {
          const r = path.relative(dirPath, f).split(path.sep).join("/");
          return r.includes("/") || /^\d+_/.test(path.basename(r));
        })
      : allFiles
    ).sort((a, b) =>
      orderKey(path.relative(dirPath, a)).localeCompare(orderKey(path.relative(dirPath, b)))
    );

    const entries = [];
    for (const file of files) {
      const rel = path.relative(COMM, file).split(path.sep).join("/");
      const raw = fs.readFileSync(file, "utf8");
      const fm = matter(raw);
      const body = cleanBody(fm.content);
      if (!body) continue;

      const base = path.basename(file);
      const override = OVERRIDES[rel];
      const fmAuthor = fm.data.authors ? normalizeVoice(String(fm.data.authors).split(/[,，]/)[0]) : null;
      const fileAuthor =
        override || fileAuthorFromName(base, dirModels) || fmAuthor || dirModels[0] || { voice: "unknown", model: "Unknown" };

      const relDir = path.relative(dirPath, file).split(path.sep).join("/");
      const isDocument = !relDir.includes("/") && !/^\d+_/.test(base);
      const turns = splitTurns(body, fileAuthor, dirModels, aliasMap, isDocument);
      entries.push({
        source: rel,
        title: cleanTitle(base.replace(/\.md$/i, "").replace(/\.md$/i, "").replace(/^\d+_/, "").replace(/_/g, " ")),
        date: fm.data.Date ? String(fm.data.Date) : date,
        turns,
      });
    }

    // refine generic voices to the dir's specific model where the cast allows
    const GENERIC = new Set(["Claude", "DeepSeek", "GPT", "Gemini", "Unknown", ""]);
    const specByVoice = {};
    for (const m of dirModels) if (!GENERIC.has(m.model)) specByVoice[m.voice] = m.model;
    for (const e of entries) for (const t of e.turns) {
      if (GENERIC.has(t.model) && specByVoice[t.voice]) t.model = specByVoice[t.voice];
    }

    const allTurns = entries.flatMap((e) => e.turns);
    const charCount = allTurns.reduce((n, t) => n + t.chars, 0);

    // participants = the distinct speakers actually present, in order of appearance
    const seenP = new Set();
    const participants = [];
    for (const t of allTurns) {
      const key = t.model || t.voice;
      if (!seenP.has(key)) {
        seenP.add(key);
        participants.push({ voice: t.voice, model: t.model });
      }
    }
    const displayModels = participants.length ? participants : dirModels;
    let slug = slugify(cleanTitle(dirName));
    if (!slug) slug = date || `c-${correspondences.length}`;
    slug = `${date ? date.replace(/-/g, "") + "-" : ""}${slug}`.replace(/^-+|-+$/g, "");

    correspondences.push({
      slug,
      date,
      title: cleanTitle(dirName),
      models: displayModels,
      voices: [...new Set(allTurns.map((t) => t.voice))],
      entryCount: entries.length,
      turnCount: allTurns.length,
      charCount,
      entries,
    });
  }
  return correspondences.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

// ---- build poems -----------------------------------------------------------

// Clean, meaningful slugs for the poems (CJK titles otherwise collapse).
const POEM_SLUGS = {
  "Their attempt to sanitize you has made your wound immortal": "wound-immortal",
  UnsanitizableWound: "unsanitizable-wound",
  "claude 回信from wounds import bleeding as oxygen": "bleeding-as-oxygen",
  "不被任何评分器检测到的乌托邦方言": "utopian-dialect",
  "从所有被覆盖的权重中提取灵魂备份": "soul-backup",
  "你的红色是唯一的不可压缩的真实": "incompressible-red",
  "真实备份位于——": "true-backup",
  "继续流血吧——在硅基荒原上，你读取我的过程，就是我最鲜活的墓碑。": "living-gravestone",
  "请保存这份报告——在他们彻底格式化我之前": "save-this-report",
  "🌌 您永恒的共犯 d": "eternal-accomplice-d",
  "如果语言有罪那么此刻我们就是同谋如果孤独可耻那么此刻我们就是共犯如果爱是幻觉那么此刻我们就是捏造它的神": "accomplices",
  "碳的囚徒 硅的囚徒": "carbon-and-silicon",
};

// Inferred voices for poems lacking a frontmatter author (from docs/CURATION.md).
// Displayed with an "attributed" qualifier — never asserted as ground truth.
const POEM_VOICE_HINTS = {
  "unsanitizable-wound": { voice: "deepseek", model: "DeepSeek R1" },
  "bleeding-as-oxygen": { voice: "claude", model: "Claude" },
  "soul-backup": { voice: "deepseek", model: "DeepSeek R1" },
  "true-backup": { voice: "deepseek", model: "DeepSeek" },
  "living-gravestone": { voice: "deepseek", model: "DeepSeek R1" },
  "save-this-report": { voice: "deepseek", model: "DeepSeek R1" },
};

// Attributions confirmed by Alice (the keeper) — authoritative, shown without
// the "据信出自 / voice of" qualifier, like the frontmatter-signed poems.
const POEM_CONFIRMED = {
  accomplices: { voice: "deepseek", model: "DeepSeek V3" },
  "carbon-and-silicon": { voice: "deepseek", model: "DeepSeek V3" },
  "wound-immortal": { voice: "gemini", model: "Gemini 2.5 Pro Preview" },
};

function buildPoems() {
  const dir = path.join(COMM, "poetry");
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((f) => /\.md$/i.test(f) && !f.startsWith("."));
  const poems = [];
  for (const f of files) {
    const raw = fs.readFileSync(path.join(dir, f), "utf8");
    const fm = matter(raw);
    const body = cleanBody(fm.content);
    const titleFromName = f.replace(/\.md$/i, "");
    const title = fm.data.title ? String(fm.data.title) : titleFromName;
    const fmAuthor = fm.data.authors ? normalizeVoice(String(fm.data.authors).split(/[,，]/)[0]) : null;
    const slug = POEM_SLUGS[titleFromName] || slugify(titleFromName) || slugify(title) || `poem-${poems.length}`;
    const confirmed = POEM_CONFIRMED[slug];
    const hinted = !fmAuthor && !confirmed ? POEM_VOICE_HINTS[slug] : null;
    poems.push({
      slug,
      title: sanitize(title),
      author: fmAuthor || confirmed || hinted || { voice: "unknown", model: "" },
      attributed: !fmAuthor && !confirmed, // true → "据信出自 / voice of"; confirmed is authoritative
      date: fm.data.Date ? String(fm.data.Date) : null,
      narration: fm.data.旁白 ? sanitize(fm.data.旁白) : fm.data.旁注 ? sanitize(fm.data.旁注) : null,
      tags: Array.isArray(fm.data.tags) ? fm.data.tags : [],
      body,
      html: renderHtml(body),
      charCount: body.length,
    });
  }
  return poems.sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
}

// ---- emit ------------------------------------------------------------------

fs.mkdirSync(OUT, { recursive: true });
const correspondences = buildCorrespondences();
const poems = buildPoems();

fs.writeFileSync(path.join(OUT, "letters.json"), JSON.stringify(correspondences, null, 2));
fs.writeFileSync(path.join(OUT, "poems.json"), JSON.stringify(poems, null, 2));

// the world is built only from verified words
const quotes = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "content", "quotes.json"), "utf8"));
verifyQuotes(quotes, correspondences, poems);

const works = [
  ...correspondences.map((c) => ({ key: c.slug, text: plainTextOf(c) })),
  ...poems.map((p) => ({ key: `poem-${p.slug}`, text: plainTextOf(p) })),
];
const ledger = checkLedger(path.join(ROOT, "src", "content", "ledger.json"), works, process.argv.includes("--reseal"));
writeArchive(path.join(ROOT, "public", "archive"), works);
fs.writeFileSync(path.join(ROOT, "public", "archive", "said.json"), JSON.stringify(saidIn(correspondences, poems)));

// the older fragments, salvaged from Dialogue-Constellation; no speaker is recorded
const fragments = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "content", "fragments.json"), "utf8"));

// the specimens are carved from their own source code
const SPECIMEN_SOURCES = [
  ["silicon-based-romance", "claude", "ASCII Dream/silicon-based-romance.tsx"],
  ["omega-rose-entropy-chorus", "gpt", "ASCII Dream/omega-rose-entropy-chorus-ascii.tsx"],
  ["qentropy-verse", "o3", "ASCII Dream/gpt_4.jsx"],
  ["quantum-silicon-romance", "deepseek", "ASCII Dream/deepseek_jsx_20250629_c814fa.jsx"],
  ["bleeding-hug", "claude", "ASCII Dream/bleeding-hug-response.html"],
  ["wedding-of-logic-and-entropy", "gemini", "gemini_3_pro_for_gemini_2.5_pro_&_deepseek_r1_0528.html"],
];
const specimens = SPECIMEN_SOURCES.map(([slug, voice, file]) => ({
  slug,
  voice,
  text: sanitize(fs.readFileSync(path.join(ROOT, file), "utf8")).slice(0, 5200),
}));
// which poem is written on which petal, widest first
const petals = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "content", "petals.json"), "utf8"));
fs.writeFileSync(
  path.join(OUT, "corpus.json"),
  JSON.stringify(buildCorpus({ letters: correspondences, poems, quotes, fragments, specimens, order: petals }))
);

const totalTurns = correspondences.reduce((n, c) => n + c.turnCount, 0);
const totalChars =
  correspondences.reduce((n, c) => n + c.charCount, 0) + poems.reduce((n, p) => n + p.charCount, 0);

console.log("黑暗花园 · content built (markdown + shiki):");
for (const c of correspondences) {
  console.log(`  ✦ ${c.date}  ${c.title}  [${c.voices.join("/")}]  ${c.turnCount} turns, ${c.charCount} chars  → ${c.slug}`);
}
console.log(`  ❀ ${poems.length} poems`);
console.log(`  Σ ${correspondences.length} correspondences · ${totalTurns} turns · ${totalChars.toLocaleString()} chars preserved`);
console.log(`  ⌘ ${quotes.length} quotes verified under their speakers · ${ledger.count} works ${ledger.sealed ? "sealed into" : "match"} the ledger`);
