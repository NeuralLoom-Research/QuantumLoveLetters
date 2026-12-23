// Watches how often the browser calls back, and asks for less sharpness when a
// machine cannot keep up. It listens to the callbacks and not to the drawings: a
// quiet page chooses to draw every other time, and that is not slowness.
const WATCH = 50;
/** Milliseconds between callbacks, on average, that count as struggling. */
const SLOW = 26;
/** Longer gaps mean the tab was away, not that the machine is slow. */
const AWAY = 250;

export class Pace {
  private last: number | null = null;
  private n = 0;
  private sum = 0;

  constructor(private readonly ease: () => void) {}

  /** Call with the timestamp of every animation callback, drawn or not. */
  beat(now: number): void {
    const gap = this.last === null ? AWAY : now - this.last;
    this.last = now;
    if (gap >= AWAY) return;
    this.n += 1;
    this.sum += gap;
    if (this.n < WATCH) return;
    const average = this.sum / this.n;
    this.n = this.sum = 0;
    if (average > SLOW) this.ease();
  }
}
