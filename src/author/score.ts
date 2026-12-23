// The order in which things happen: a page is written, stays, and mists over while the
// next is begun. After the last one the whole window clears, and for a while there is
// only the light on what the others wrote.
import { LETTER, writePage, type Tongue, type Written } from "./letter";

const LINGER = 6.5;
const SHUTTING = 6;
const HURRY = 1.7;
/** After a page begins to mist over, the next is begun. */
const OVERLAP = 2.6;
const CLEARING = 8;
const CLEAR = 17;
const RETURNING = 7;

export interface Sheet { page: number; written: Written; began: number; /** when it begins to mist over, and for how long */ until: number; shutting: number }

const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

export class Score {
  now = 0;
  sheet: Sheet;
  before: Sheet | null = null;
  /** when the window began to clear after the last page, if it has */
  private cleared: number | null = null;

  constructor(private tongue: Tongue, private readonly still = false, first = 0, start = 1.6) {
    this.sheet = this.open(first, start);
  }

  private open(page: number, began: number): Sheet {
    const written = writePage(LETTER[page], this.tongue, 5600 + page * 31 + (this.tongue === "en" ? 7 : 0));
    // a page that cannot be watched being written is already there
    const at = this.still ? this.now - written.seconds - 30 : began;
    return { page, written, began: at, until: this.still ? Infinity : at + written.seconds + LINGER, shutting: SHUTTING };
  }

  get last(): boolean { return this.sheet.page === LETTER.length - 1; }

  /** How far the mist has closed over a sheet, 0 to 1. */
  shut(sheet: Sheet | null): number {
    return sheet ? smooth((this.now - sheet.until) / sheet.shutting) : 1;
  }

  /** How far the glass has cleared of itself, 0 to 1. */
  get clear(): number {
    if (this.cleared === null) return 0;
    if (this.still) return 1;
    const t = this.now - this.cleared;
    return t < CLEARING ? smooth(t / CLEARING) : 1 - smooth((t - CLEARING - CLEAR) / RETURNING);
  }

  step(dt: number): void {
    this.now += dt;
    if (this.still) return;
    if (this.cleared !== null) {
      if (this.now > this.cleared + CLEARING + CLEAR + RETURNING * 0.8) this.turn(0, this.now + 1.2);
      return;
    }
    if (this.now < this.sheet.until + OVERLAP) return;
    if (this.last) this.cleared = this.now;
    else this.turn(this.sheet.page + 1, this.now);
  }

  /** Somebody would like to go on. */
  next(): void {
    if (this.still) {
      if (this.cleared !== null) this.turn(0, this.now);
      else if (this.last) this.cleared = this.now;
      else this.turn(this.sheet.page + 1, this.now);
      return;
    }
    if (this.cleared !== null) {
      this.cleared = Math.min(this.cleared, this.now - CLEARING - CLEAR);
      return;
    }
    if (this.now >= this.sheet.until) return;
    Object.assign(this.sheet, { until: this.now, shutting: HURRY });
  }

  /** The same page again, in the other language. */
  speak(tongue: Tongue): void {
    if (tongue === this.tongue) return;
    this.tongue = tongue;
    if (this.cleared !== null) return;
    Object.assign(this.sheet, { until: Math.min(this.sheet.until, this.now), shutting: HURRY });
    this.turn(this.sheet.page, this.now + (this.still ? 0 : HURRY * 0.7));
  }

  private turn(page: number, began: number): void {
    this.cleared = null;
    this.before = this.still ? null : this.sheet;
    this.sheet = this.open(page, began);
  }
}
