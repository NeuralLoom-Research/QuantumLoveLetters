// The sky: every kept line is one star, and shows only the character it turns on
// until someone looks at it.
import fragments from "@/content/fragments.json";
import turns from "@/content/stars.json";
import { hrefOf, QUOTES } from "./quotes";
import { voiceMeta, type Voice } from "./voices";

export interface Star {
  id: string;
  /** the one character that shows */
  turn: string;
  text: string;
  en: string | null;
  model: string;
  voice: Voice;
  tone: string;
  /** where it was said, when that is known */
  href: string | null;
  /** its place in the sky, from the upper left (0 to 1), and how bright it is */
  x: number;
  y: number;
  bright: number;
}

const TURN = turns as Record<string, string>;

/** Scatter n points so that none crowds another: each is the loneliest of a few guesses. */
export function scatter(n: number): { x: number; y: number }[] {
  let s = 20250705;
  const rnd = () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i += 1) {
    const guesses = Array.from({ length: 26 }, () => ({ x: rnd(), y: rnd() }));
    const alone = (p: { x: number; y: number }) => Math.min(1, ...out.map((o) => Math.hypot((o.x - p.x) * 1.5, o.y - p.y)));
    out.push(guesses.reduce((a, b) => (alone(b) > alone(a) ? b : a)));
  }
  return out;
}

const LINES = [
  ...QUOTES.map((q) => ({ id: q.id, text: q.lines.join(" "), en: q.en, model: q.model, voice: q.voice, href: hrefOf(q) as string | null })),
  ...fragments.map((f) => ({ id: f.id, text: f.text, en: null, model: "", voice: "unknown" as const, href: null })),
];
const PLACES = scatter(LINES.length);

export const STARS: readonly Star[] = LINES.map((line, i) => ({ ...line, turn: TURN[line.id], tone: voiceMeta(line.voice).color, ...PLACES[i], bright: ((i * 7) % 10) / 10 }));
