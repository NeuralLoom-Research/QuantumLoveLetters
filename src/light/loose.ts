// What comes loose. A word does not always stay on its petal: where a hand is held
// near, and now and then of its own accord, four digits close into the character they
// stand for, and it lifts, and drifts among others like it, smaller and fainter, until
// it is only a point of light. For a while the place it left is empty.
import { holderAt, PAUSE, type Held, type Rgb } from "./murmur";
import { isWide, placeOf, type Passage } from "./type";
import type { Quiet } from "./warmth";

export interface Speck {
  readonly text: string;
  /** its place in the tray of cut words */
  readonly slot: number;
  /** where it is, and how fast it goes (device pixels, seconds) */
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly age: number;
  /** how long it stays where it was written, and how long it lasts after that */
  readonly stay: number;
  readonly life: number;
  /** like stars, many are faint and few are bright: from 0 to 1 */
  readonly magnitude: number;
  /** how many places it stands from the middle of its phrase, which opens as it rises */
  readonly lean: number;
  readonly color: Rgb;
  readonly phase: number;
}

/** What a word is let go from, and how. */
export interface Leaving {
  col: number;
  row: number;
  text: string;
  color: Rgb;
  stay: number;
  /** what the words of one phrase have in common, and which of them this is */
  magnitude?: number;
  lean?: number;
  /** a word that was never on a petal leaves no empty place */
  bare?: boolean;
}

export interface Around {
  held: Held | null;
  squares: readonly string[];
  square: readonly [width: number, height: number];
  petals: readonly Passage[];
  /** the text that waits in the dark */
  ground: Passage | null;
  /** device pixels to a CSS pixel */
  unit: number;
  hand: { x: number; y: number } | null;
  flower: { x: number; y: number; size: number } | null;
  /** where the page has text of its own to read: nothing is loosened there */
  quiet: readonly Quiet[];
}

const smooth = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** The size a word is cut at on the page, and the largest it becomes (CSS pixels). */
const HOME = 8;
export const LARGEST = 15;

/** How a speck looks at its age: how much of it is still a word and how much a point of
    light (0 to 1); in device pixels, its size, and how far it has moved from the others
    of its phrase to make room for that; and how far it is turned. */
export function lookOf(s: Speck, unit: number): { word: number; point: number; size: number; aside: number; turn: number } {
  const gone = Math.max(0, s.age - s.stay);
  const u = gone / s.life;
  const star = smooth(0.34, 0.52, u);
  const twinkle = 0.84 + 0.16 * Math.sin(s.phase + s.age * (1.1 + 0.9 * s.magnitude));
  const bright = 0.62 + 0.38 * s.magnitude;
  const full = HOME + (LARGEST - HOME) * (0.16 + 0.84 * s.magnitude);
  const grown = HOME + (full - HOME) * smooth(0, 1.8, gone);
  return {
    word: smooth(0, 0.45, s.age) * (1 - star) * bright * twinkle,
    point: star * (1 - smooth(0.66, 1, u)) * bright * (0.62 + 0.38 * Math.sin(s.phase * 3 + s.age * 2.1)),
    size: grown * (1 - 0.5 * star) * unit,
    aside: s.lean * (1.06 * grown - HOME + 9 * smooth(0.1, 1, u)) * unit * smooth(0, 1.8, gone),
    turn: 0.16 * Math.sin(s.phase + gone * 0.6) * smooth(0, 2, gone),
  };
}

/** The air over the page: slow, and the same for neighbours, so that a phrase keeps
    together for a while. It neither gathers anywhere nor thins out. CSS pixels a second. */
function air(x: number, y: number, t: number): readonly [number, number] {
  const a = Math.cos(0.011 * x + 0.007 * y + 0.21 * t);
  const b = Math.cos(-0.016 * x + 0.019 * y - 0.17 * t + 1.3);
  const c = Math.cos(0.034 * x + 0.021 * y + 0.33 * t + 4.1);
  return [2.8 * a + 4.4 * b + 2.4 * c, -(4.4 * a - 3.7 * b + 3.9 * c)];
}

/** 0x7FFF_FFFF is one word. */
const joined = (a: string, b: string): boolean => !isWide(a) && !isWide(b) && /[\p{L}\p{N}_]$/u.test(a) && /^[\p{L}\p{N}_]/u.test(b);

/** Too light to go up alone. */
const PARTICLES = new Set(
  "的 了 着 过 地 得 之 而 则 且 并 是 为 在 和 与 及 或 被 把 将 由 于 以 从 到 向 对 给 就 也 都 还 又 才 个 一 一个 这 那 这个 那个 其 所 各 每 种 些 等 时 里 中 上 下 前 后 the a an of to in on at and or is are was as it its be by for with that this from not but".split(" ")
);

const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("zh", { granularity: "word" }) : null;

/** Where the words in a run of Chinese characters begin and end. Browsers know; where one
    does not, every character is a word. */
function wordsIn(run: readonly string[]): (readonly [from: number, to: number])[] {
  if (!segmenter) return run.map((_, i) => [i, i]);
  const at = run.flatMap((c, i) => Array<number>(c.length).fill(i));
  return [...segmenter.segment(run.join(""))].map(({ segment, index }) => [at[index], at[index + segment.length - 1]]);
}

/** The word a square belongs to; a particle gives way to the word after it. Null where there
    is nothing to be said, or where the edge of the petal cuts it. */
export function fragmentAt(held: Held, squares: readonly string[], place: (col: number, row: number) => number, col: number, row: number): { from: number; to: number } | null {
  const who = holderAt(held, col * 2, row);
  const text = (c: number) => squares[place(c, row)] ?? " ";
  const same = (c: number) => holderAt(held, c * 2, row) === who && holderAt(held, c * 2 + 1, row) === who;
  const said = text(col);
  if (!same(col) || !/[\p{L}\p{N}]/u.test(said)) return null;
  const wide = isWide(said);
  const whole = (a: number, b: number) => (Array.from({ length: b - a + 1 }, (_, i) => a + i).every(same) ? { from: a, to: b } : null);
  /** does the text go on from this square to the next, on this petal or beyond it? */
  const goesOn = (c: number) => place(c + 1, row) === place(c, row) + 1 && (wide ? [c, c + 1].every((k) => isWide(text(k)) && !PAUSE.test(text(k))) : joined(text(c), text(c + 1)));
  let [from, to] = [col, col];
  while (col - from < 9 && goesOn(from - 1)) from -= 1;
  while (to - col < 9 && goesOn(to)) to += 1;
  const run = Array.from({ length: to - from + 1 }, (_, i) => text(from + i));
  if (!wide) {
    // a bracket or a lone digit is a scrap of code, not a word
    const word = run.join("").trim().toLowerCase();
    return PARTICLES.has(word) || !/[\p{L}\p{N}]{2}/u.test(word) ? null : whole(from, to);
  }
  const words = wordsIn(run);
  const here = words.findIndex(([a, b]) => a <= col - from && col - from <= b);
  const word = words.slice(here, here + 3).find(([a, b]) => !PARTICLES.has(run.slice(a, b + 1).join("")));
  return word ? whole(from + word[0], from + word[1]) : null;
}

/** How long an empty place takes to be written again, after its word has left. */
const HEALS = 4.5;
const PEARL: Rgb = [1.0, 0.93, 0.89];

export class Loose {
  specks: readonly Speck[] = [];
  private empties: readonly { col: number; row: number; age: number; stay: number }[] = [];
  private time = 0;
  /** fragments owed to the hand, and seconds until the flower lets go of one by itself */
  private due = 0;
  private idle = 2;
  private was: { x: number; y: number } | null = null;

  constructor(
    private readonly colorAt: (place: number) => Rgb,
    private readonly most: number,
    private readonly random: () => number = Math.random
  ) {}

  /** The places whose words are away, and how empty they are (0 to 1). */
  get away(): { col: number; row: number; much: number }[] {
    return this.empties.map(({ col, row, age, stay }) => ({ col, row, much: smooth(0, 0.4, age) * (1 - smooth(stay + 1, stay + HEALS, age)) }));
  }

  /** Let go of one word. */
  free({ col, row, text, color, stay, magnitude, lean = 0, bare }: Leaving, square: readonly [number, number]): void {
    if (this.specks.length >= this.most || this.empties.some((e) => e.col === col && e.row === row)) return;
    const taken = new Set(this.specks.map((s) => s.slot));
    let slot = 0;
    while (taken.has(slot)) slot += 1;
    const { random } = this;
    this.specks = [...this.specks, { text, slot, x: (col + 0.5) * square[0], y: (row + 0.5) * square[1], vx: 0, vy: 0, age: 0, stay, life: 6 + 5.5 * random(), magnitude: magnitude ?? random() ** 2.2, lean, color, phase: random() * 6.283 }];
    if (!bare) this.empties = [...this.empties, { col, row, age: 0, stay }];
  }

  step(dt: number, around: Around): void {
    this.time += dt;
    this.drift(dt, around);
    this.empties = this.empties.map((e) => ({ ...e, age: e.age + dt })).filter((e) => e.age < e.stay + HEALS);
    if (!around.held) return;
    this.stirred(dt, around);
    this.alone(dt, around);
    this.was = around.hand;
  }

  /** Everything that is loose moves with the air, and the hand moves the air. */
  private drift(dt: number, { unit, hand }: Around): void {
    const { was } = this;
    const wind = hand && was && dt > 0 ? [hand.x - was.x, hand.y - was.y].map((d) => Math.max(-900, Math.min(900, d / dt / unit)) * unit) : [0, 0];
    this.specks = this.specks.flatMap((s) => {
      const age = s.age + dt;
      const gone = age - s.stay;
      if (gone > s.life) return [];
      if (gone <= 0) return [{ ...s, age }];
      const [ax, ay] = air(s.x / unit, s.y / unit, this.time);
      const lift = smooth(0, 1.4, gone);
      const near = hand ? Math.exp(-((s.x - hand.x) ** 2 + (s.y - hand.y) ** 2) / (2 * (74 * unit) ** 2)) : 0;
      const slow = 1 - Math.exp(-1.7 * dt);
      const pushed = 0.30 * near * lift * (1 - Math.exp(-5 * dt));
      const vx = s.vx + (ax * unit * lift - s.vx) * slow + wind[0] * pushed;
      // the less there is left of it, the lighter it is
      const vy = s.vy + ((ay - 12 - 14 * smooth(0.2, 0.7, gone / s.life)) * unit * lift - s.vy) * slow + wind[1] * pushed;
      return [{ ...s, age, vx, vy, x: s.x + vx * dt, y: s.y + vy * dt }];
    });
  }

  /** A hand held near loosens a few; one that moves, more. */
  private stirred(dt: number, around: Around): void {
    const { hand, unit } = around;
    if (!hand) {
      this.due = 0;
      return;
    }
    const moved = this.was ? Math.hypot(hand.x - this.was.x, hand.y - this.was.y) / unit : 0;
    this.due = Math.min(4, this.due + (this.was ? 3.4 * dt + 0.030 * moved : 3));
    while (this.due >= 1) {
      this.due -= 1;
      for (let tries = 0; tries < 3; tries += 1) {
        const far = 40 * unit * Math.sqrt(-2 * Math.log(1 - 0.96 * this.random()));
        const way = this.random() * 6.283;
        if (this.pick(around, hand.x + far * Math.cos(way), hand.y + far * 0.8 * Math.sin(way), 0.15 + 0.35 * this.random())) break;
      }
    }
  }

  /** Left to itself the flower lets go of one now and then, from where it is brightest. */
  private alone(dt: number, around: Around): void {
    const { flower, held, square } = around;
    this.idle -= dt;
    if (this.idle > 0 || !flower || !held) return;
    this.idle = 2.6 + 4 * this.random();
    const tries = Array.from({ length: 14 }, () => {
      const [x, y] = [flower.x + this.random() * flower.size, flower.y + this.random() * 0.62 * flower.size];
      const [col, row] = [Math.floor(x / square[0]), Math.floor(y / square[1])];
      return { x, y, light: holderAt(held, col * 2, row) ? held.data[((held.rows - 1 - row) * held.cols + col * 2) * 4] : 0 };
    });
    const { x, y, light } = tries.reduce((a, b) => (b.light > a.light ? b : a));
    if (light > 0) this.pick(around, x, y, 0.8);
  }

  /** Loosen the word at this point of the page. False where there is none worth it. */
  private pick(around: Around, x: number, y: number, stay: number): boolean {
    const { held, squares, square, petals, ground, quiet } = around;
    if (!held || quiet.some(([left, top, right, bottom]) => x > left && x < right && y > top && y < bottom)) return true;
    const [col, row] = [Math.floor(x / square[0]), Math.floor(y / square[1])];
    const who = holderAt(held, col * 2, row);
    const dark = who === 0;
    // in the dark between things they are further away, and fewer
    if (who > petals.length || (dark && (!ground || this.random() > 0.35))) return true;
    const words = dark ? (ground as Passage) : petals[who - 1];
    const across = Math.ceil(held.cols / 2) + 1;
    const place = (c: number, r: number) => (dark ? words.start + ((r * across + c) % words.length) : placeOf(words, who, c, r));
    const piece = fragmentAt(held, squares, place, col, row);
    if (!piece) return false;
    // now and then one keeps the colour of the mind that wrote it
    const color = !dark && this.random() < 0.16 ? this.colorAt(place(col, row)) : this.petalColor(held, col, row, dark);
    const magnitude = this.random() ** 2.2;
    for (let c = piece.from; c <= piece.to; c += 1) {
      this.free({ col: c, row, text: squares[place(c, row)], color, stay: stay + 0.12 * (c - piece.from), magnitude, lean: c - (piece.from + piece.to) / 2, bare: dark }, square);
    }
    return true;
  }

  /** It takes with it some of the light of the petal it was on. */
  private petalColor(held: Held, col: number, row: number, dark: boolean): Rgb {
    if (dark) return PEARL.map((v) => v * 0.6) as unknown as Rgb;
    const at = ((held.rows - 1 - row) * held.cols + col * 2) * 4;
    const own = [held.data[at], held.data[at + 1], held.data[at + 2]];
    const top = Math.max(...own, 1);
    return PEARL.map((v, i) => v + (own[i] / top - v) * 0.26) as unknown as Rgb;
  }
}
