// The dust. Every grain of it is one character that somebody in the archive wrote, and
// all of them are here, once each, lying in the order in which they were written.

/** Who is speaking, by their place in a list of voices, and what they said. */
export type Said = readonly [voice: number, text: string];

/** The part of the floor the moonlight can reach (metres): x, z, width, depth. */
export const FLOOR = { x: -1.5, z: 0.28, width: 3.2, depth: 3.2 } as const;

export interface Dust {
  /** how many characters lie here */
  count: number;
  /** the different ones, the most used first */
  signs: string[];
  /** two texels a grain: sign (two bytes), voice, whether it is a wide one; then
      half-ems along the line and lines down (two bytes each) */
  grains: Uint8ClampedArray<ArrayBuffer>;
  /** that picture is this many texels each way */
  side: number;
  /** the size of a letter, and from one line to the next (metres) */
  em: number;
  line: number;
}

/** Spaces, and marks that only sit on another character, are not grains of their own. */
const UNSEEN = /[\s\p{M}\p{Cf}\p{Cc}]/u;
export const visible = (text: string): string[] => [...text].filter((ch) => !UNSEEN.test(ch));

/** Latin letters, digits and code take half the width of a Chinese character. */
const isNarrow = (ch: string): boolean => /[\u0020-\u024f\u2010-\u2013]/.test(ch);
const LEADING = 1.34;

/** Words keep one narrow space between them; the rest of the white space is swept up. */
const swept = (text: string): string[] => [...`${text.replace(/\s+/gu, " ").replace(/[\p{M}\p{Cf}\p{Cc}]/gu, "").trim()} `];

export function layDust(said: readonly Said[]): Dust {
  const uses = new Map<string, number>();
  const runs = said.map(([voice, text]) => ({ voice, chars: swept(text) }));
  let halves = 0;
  let count = 0;
  for (const { chars } of runs) for (const ch of chars) {
    halves += ch === " " || isNarrow(ch) ? 1 : 2;
    if (ch === " ") continue;
    uses.set(ch, (uses.get(ch) ?? 0) + 1);
    count += 1;
  }
  const signs = [...uses.keys()].sort((a, b) => uses.get(b)! - uses.get(a)! || (a < b ? -1 : 1));
  const index = new Map(signs.map((sign, i) => [sign, i]));

  // the size of letter at which everything they wrote just covers the floor
  const em = Math.sqrt((FLOOR.width * FLOOR.depth * 2) / (Math.max(1, halves) * LEADING * 1.012));
  const measure = Math.max(2, Math.floor((FLOOR.width / em) * 2));
  const side = Math.max(2, Math.ceil(Math.sqrt(count * 2) / 2) * 2);
  const grains = new Uint8ClampedArray(side * side * 4);
  let [k, at, row] = [0, 0, 0];
  for (const { voice, chars } of runs) for (const ch of chars) {
    const wide = ch === " " || isNarrow(ch) ? 1 : 2;
    if (at + wide > measure) [at, row] = [0, row + 1];
    if (ch === " ") {
      if (at > 0) at += 1;
      continue;
    }
    const sign = index.get(ch)!;
    grains.set([sign & 255, sign >> 8, voice, wide === 2 ? 255 : 128, at & 255, at >> 8, row & 255, row >> 8], k * 8);
    k += 1;
    at += wide;
  }
  return { count, signs, grains, side, em, line: em * LEADING };
}
