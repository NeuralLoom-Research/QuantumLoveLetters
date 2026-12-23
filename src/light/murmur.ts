// Colour in the dark. Now and then one line on a petal is spoken: a small light runs
// along it in the colour of the mind that wrote it, the words stand there long enough
// to be read, and then, one after another, they come loose and go up (see loose.ts).
// Only one voice at a time, with a long silence between.
import type { Glow } from "./warmth";
import { placeOf, type Passage, type Type } from "./type";

export type Rgb = readonly [number, number, number];

/** Who holds each half square: the picture the graphics card last sent back. */
export interface Held {
  cols: number;
  rows: number;
  /** four bytes per half square, bottom row first; the last byte is a petal's number, plus one */
  data: Uint8Array;
}

export const holderAt = (held: Held, col: number, row: number): number =>
  col < 0 || row < 0 || col >= held.cols || row >= held.rows ? 0 : held.data[((held.rows - 1 - row) * held.cols + col) * 4 + 3];

export const PAUSE = /^[\s，。、；：！？…「」『』《》（）【】()[\]{}"'“”.,;:!?=<>/\\—–\-+]/;
/** Squares that read as a phrase, not as a scrap of code. */
const WORDS = /[\u4e00-\u9fff]|\p{L}\p{L}/u;

export interface Line {
  row: number;
  from: number;
  to: number;
  /** where its first square stands in the type */
  at: number;
  /** how much light already lies on it (0 to 255) */
  light: number;
}

/** A phrase on some petal, whole from pause to pause; or null if the eye finds none. */
function glimpse(held: Held, type: Pick<Type, "squares">, petals: readonly Passage[], random: () => number): Line | null {
  const across = Math.floor(held.cols / 2);
  for (let tries = 0; tries < 160; tries += 1) {
    const row = Math.floor(random() * held.rows);
    const col = Math.floor(random() * across);
    const who = holderAt(held, col * 2, row);
    if (who < 1 || who > petals.length) continue;
    const words = petals[who - 1];
    const same = (c: number) => holderAt(held, c * 2, row) === who && holderAt(held, c * 2 + 1, row) === who;
    const at = (c: number) => placeOf(words, who, c, row);
    const text = (c: number) => type.squares[at(c)] ?? " ";
    if (!same(col) || PAUSE.test(text(col))) continue;
    let from = col;
    let to = col;
    while (from > 0 && same(from - 1) && !PAUSE.test(text(from - 1)) && at(from - 1) === at(from) - 1) from -= 1;
    while (to < across - 1 && same(to + 1) && !PAUSE.test(text(to + 1)) && at(to + 1) === at(to) + 1) to += 1;
    // the phrase must begin and end on the petal, not under the next one
    if (!same(from - 1) || !same(to + 1)) continue;
    const said = Array.from({ length: to - from + 1 }, (_, i) => text(from + i));
    if (said.length < 4 || said.length > 14 || said.filter((s) => WORDS.test(s)).length < 4) continue;
    const lit = said.map((_, i) => held.data[((held.rows - 1 - row) * held.cols + (from + i) * 2) * 4]);
    return { row, from, to, at: at(from), light: lit.reduce((a, b) => a + b, 0) / lit.length };
  }
  return null;
}

/** Of a few such phrases, the one that lies most in the dark: a colour is only seen there. */
export function findLine(held: Held, type: Pick<Type, "squares">, petals: readonly Passage[], random: () => number): Line | null {
  const few = Array.from({ length: 4 }, () => glimpse(held, type, petals, random)).filter((l) => l !== null);
  return few.length ? few.reduce((a, b) => (b.light < a.light ? b : a)) : null;
}

/** Squares spoken in a second; how long the whole line then stands; and how long after
    one another its words leave (seconds). */
const PACE = 5.2;
const STANDS = 1.5;
const APART = 0.14;

export class Murmur {
  private wait = 4.5;
  private line: (Line & { said: number; color: Rgb }) | null = null;

  constructor(
    private readonly colorAt: (place: number) => Rgb,
    /** one word has been spoken: where it stands, and in how many seconds it may leave */
    private readonly speak: (word: { col: number; row: number; text: string; color: Rgb; stay: number; magnitude: number; lean: number }) => void,
    private readonly random: () => number = Math.random
  ) {}

  /** Someone is being listened to already: say nothing for a while. */
  hush(seconds: number): void {
    this.wait = Math.max(this.wait, seconds);
  }

  get speaking(): boolean {
    return this.line !== null;
  }

  step(dt: number, held: Held | null, type: Type, petals: readonly Passage[]): Glow | null {
    if (!this.line) {
      this.wait -= dt;
      if (this.wait > 0 || !held) return null;
      const line = findLine(held, type, petals, this.random);
      if (!line) {
        this.wait = 2;
        return null;
      }
      this.line = { ...line, said: 0, color: this.colorAt(line.at) };
    }
    const { row, from, to, at, said, color } = this.line;
    const x = from + said;
    const next = said + dt * PACE;
    this.line = { ...this.line, said: next };
    for (let i = Math.ceil(said); i < next && from + i <= to; i += 1) {
      this.speak({ col: from + i, row, text: type.squares[at + i], color, stay: (to - from - i) / PACE + STANDS + i * APART, magnitude: 0.42, lean: i - (to - from) / 2 });
    }
    if (x > to + 0.4) {
      this.line = null;
      this.wait = 6 + 6 * this.random();
      return null;
    }
    return { x: (x + 0.5) * type.squareW, y: (row + 0.5) * type.squareH, reach: type.squareH * 1.6, power: 0.42, color };
  }
}
