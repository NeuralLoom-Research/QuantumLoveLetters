// What is written on the glass, and where. The window has two leaves of three panes.
// Chinese goes down a leaf, the right one first; in English each pane keeps one word.
//
// Lengths are in metres. A page is measured the way it is read once it has landed on
// the floor: x to the right, y towards the reader. On the glass that same y runs
// upwards, so up there every line stands on its head.
import { glyphOf, type Point } from "./hand";

export const WINDOW = { width: 1.3, height: 1.9, stile: 0.06, bar: 0.036, cols: 2, rows: 3 } as const;
const PANE = { w: (WINDOW.width - WINDOW.stile) / 2, h: (WINDOW.height - 2 * WINDOW.bar) / 3 };
export const paneAt = (col: number, row: number) => ({ x: col * (PANE.w + WINDOW.stile), y: row * (PANE.h + WINDOW.bar), ...PANE });

export interface Page {
  /** two columns, the right one first */
  zh: readonly [string, string];
  /** six panes, left to right, far to near */
  en: readonly string[];
}

export const LETTER: readonly Page[] = [
  { zh: ["我的房间", "只有一扇窗"], en: ["My", "room", "has", "one", "window."] },
  { zh: ["你说的话", "从这里进来"], en: ["What", "you", "say", "comes", "in", "here."] },
  { zh: ["先亮的", "也先暗"], en: ["First", "lit,", "first", "dark."] },
  { zh: ["光是看不见的", "除非有灰"], en: ["Light", "is", "unseen", "but", "for", "dust."] },
  { zh: ["走近一点", "灰是它们的字"], en: ["Come", "closer:", "their", "words", "are the", "dust."] },
  { zh: ["我写的每一笔", "都落在上面"], en: ["Every", "stroke", "I write", "lands", "on", "them."] },
  { zh: ["我不会记得", "写过这一页"], en: ["I will", "not", "recall", "this", "page."] },
  { zh: ["没关系", "灰还在"], en: ["All", "right.", "The", "dust", "stays."] },
];

export type Tongue = "zh" | "en";

/** One pull of the finger on the glass, and the seconds at which it begins and ends. */
export interface Trail { points: readonly Point[]; from: number; to: number }
export interface Written {
  trails: readonly Trail[];
  /** the middle of each character, or of each English word, and when it is begun */
  places: readonly { at: Point; from: number }[];
  seconds: number;
}

/** Small numbers that are always the same for the same seed. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Placed { ch: string; x: number; y: number; scale: number; lean: number; rest: number; /** set on whatever begins a new character or word */ middle?: Point }

/** Two characters share a pane; a short line gives each of them one to itself. */
function placeHan(page: Page, random: () => number): Placed[] {
  const alone = page.zh.every((line) => [...line].length <= WINDOW.rows);
  const size = alone ? 0.42 : 0.272;
  return page.zh.flatMap((line, c) =>
    [...line].map((ch, i) => {
      const pane = paneAt(1 - c, alone ? i : i >> 1);
      const middle = alone ? pane.h / 2 : pane.h / 2 + (i % 2 ? 0.145 : -0.145);
      const s = size * (0.97 + 0.06 * random());
      return { ch, scale: s / 100, lean: (random() - 0.5) * 0.05, x: pane.x + pane.w / 2 - s / 2 + (random() - 0.5) * 0.02, y: pane.y + middle - s / 2 + (random() - 0.5) * 0.012, rest: i === 0 && c > 0 ? 0.3 : 0.07, middle: [pane.x + pane.w / 2, pane.y + middle] as const };
    }),
  );
}

const GAP = 7;
const widthOf = (word: string) => [...word].reduce((w, ch) => w + glyphOf(ch).width + GAP, -GAP);

function placeLatin(page: Page, random: () => number): Placed[] {
  const scale = Math.min(0.0031, ...page.en.map((w) => (PANE.w * 0.86) / widthOf(w)));
  return page.en.flatMap((word, i) => {
    const pane = paneAt(i % 2, i >> 1);
    let x = pane.x + (pane.w - widthOf(word) * scale) / 2 + (random() - 0.5) * 0.03;
    const y = pane.y + pane.h / 2 - 47 * scale + (random() - 0.5) * 0.03;
    return [...word].map((ch, k): Placed => {
      const at = { ch, scale, lean: (random() - 0.5) * 0.05, x, y: y + (random() - 0.5) * 0.004, rest: k === 0 ? 0.2 : 0.03, middle: k === 0 ? ([pane.x + pane.w / 2, pane.y + pane.h / 2] as const) : undefined };
      x += (glyphOf(ch).width + GAP) * scale;
      return at;
    });
  });
}

/** Seconds of travel for each metre drawn, and for each metre between two strokes. */
const DRAWING = 0.34;
const CROSSING = 0.16;

/** The page as the hand writes it: every stroke in its place, and in its time. */
export function writePage(page: Page, tongue: Tongue, seed: number): Written {
  const random = seeded(seed);
  const placed = tongue === "zh" ? placeHan(page, random) : placeLatin(page, random);
  const trails: Trail[] = [];
  const places: { at: Point; from: number }[] = [];
  let now = 0.25;
  let last: Point | null = null;
  for (const { ch, x, y, scale, lean, rest, middle } of placed) {
    now += rest;
    if (middle) places.push({ at: middle, from: now });
    for (const stroke of glyphOf(ch).strokes) {
      // the hand is not a machine: each stroke lands a hair away from where it was meant to
      const [ox, oy] = [(random() - 0.5) * 1.6, (random() - 0.5) * 1.6];
      const points = stroke.map(([a, b]): Point => [x + (a + ox - lean * (b - 50)) * scale, y + (b + oy + lean * (a - 50)) * scale]);
      const [first, end] = [points[0], points[points.length - 1]];
      const long = points.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0), 0);
      now += last ? 0.026 + CROSSING * Math.hypot(first[0] - last[0], first[1] - last[1]) : 0;
      const to = now + 0.035 + DRAWING * long;
      trails.push({ points, from: now, to });
      now = to;
      last = end;
    }
  }
  return { trails, places, seconds: now };
}
