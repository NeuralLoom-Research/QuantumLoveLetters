// The author's room, as far as it is not a picture: the time in it, the air, the moon,
// and whoever has come in. sketch.ts draws it.
import { Air } from "./air";
import type { Tongue } from "./letter";
import { Score } from "./score";
import { floorAt, inLight, landing, leanFor, LOW, moonOf, viewFrom, type Vec, type View } from "./view";

type Place = readonly [x: number, y: number];

const ease = (from: number, to: number, dt: number, seconds: number) => from + (to - from) * (1 - Math.exp(-dt / seconds));

/** Seconds without the hand moving after which the moon goes back to its own course. */
const FORGET = 9;
/** Dust is not stirred by anything slower than this, nor more by anything faster (m/s). */
const [SLOW, FAST] = [0.06, 3.2];
/** How wide the eye is open in the dark. */
const OPEN = 1.12;

export class Room {
  readonly air = new Air();
  readonly score: Score;
  clock = 0;
  /** 0 at the back of the room, 1 on one's knees */
  near = 0;
  /** how far the eye has got used to the dark, 0 to 1, and how wide it is open now */
  dawn: number;
  iris = OPEN;
  moon: Vec = moonOf(0.2, LOW);
  view: View;
  private nearing = 0;
  private focus: Vec | null = null;
  private hand: Place | null = null;
  private was: Place | null = null;
  private moved = -Infinity;
  private readonly aim = { x: 0, y: 0 };
  private bend = 0;

  constructor(tongue: Tongue, readonly still = false, first = 0) {
    this.score = new Score(tongue, still, first);
    this.dawn = still ? 1 : 0;
    this.view = viewFrom(1.6, 0, landing(this.moon), [0, 0]);
    // somebody has just opened the door: the air is not at rest yet
    if (!still) for (const [x, z] of [[0.1, 2.5], [-0.2, 0.9]]) this.air.breathe(x, z, 1.5, 1);
  }

  step(dt: number, aspect: number): void {
    this.clock += dt;
    this.dawn = Math.min(1, this.dawn + dt / 3.4);
    this.score.step(dt);
    this.look(dt, aspect);
    if (this.still) return;
    this.stir(dt);
    this.air.step(dt);
  }

  /** The hand is over this point of the picture (-1..1 each way). */
  point(x: number, y: number): void {
    this.hand = [x, y];
    this.moved = this.clock;
  }

  leave(): void {
    this.hand = this.was = null;
  }

  /** A breath on the glass: the page mists over, the next is begun, the dust goes up. */
  press(): void {
    const [x, , z] = (this.hand && floorAt(this.view, ...this.hand)) ?? landing(this.moon);
    if (!this.still) this.air.breathe(x, z, 1.05 - 0.55 * this.near, 0.55 - 0.32 * this.near);
    this.score.next();
  }

  /** Go down towards the floor, or get up again. */
  nearer(by: number): void {
    const before = this.nearing;
    this.nearing = Math.min(1, Math.max(0, before + by));
    if (before < 0.06 && this.nearing >= 0.06) this.focus = this.nearest(this.hand && floorAt(this.view, ...this.hand));
    if (this.nearing < 0.02) this.focus = null;
  }

  /** On the way down, or down already: there is nothing to look at but the floor. */
  get low(): boolean {
    return this.nearing > 0.18;
  }

  /** Lead the moon a little to the left or to the right. */
  lean(by: number): void {
    this.bend = Math.min(1, Math.max(-1, this.bend + by));
  }

  /** True while nothing moves that would be missed at half the pictures. */
  get calm(): boolean {
    return this.air.aloft < 1e-3 && this.clock - this.moved > 4 && Math.abs(this.near - this.nearing) < 1e-3 && this.dawn === 1;
  }

  /** One kneels before whatever has been written nearest to where the hand points, or
      before the first of it; when nothing is written, wherever there is light. */
  private nearest(to: Vec | null): Vec {
    const { score, moon } = this;
    const { written, began } = score.sheet;
    const lit = score.clear > 0.5 ? [] : written.places.filter((p) => began + p.from < score.now).map((p) => landing(moon, p.at));
    if (!lit.length) return inLight(moon, to ?? landing(moon));
    const far = (p: Vec) => (to ? Math.hypot(p[0] - to[0], p[2] - to[2]) : 0);
    return lit.reduce((a, b) => (far(b) < far(a) ? b : a));
  }

  private look(dt: number, aspect: number): void {
    const { aim, score, still } = this;
    const [x, y] = this.hand && this.clock - this.moved < FORGET && !still ? this.hand : [0, 0];
    aim.x = ease(aim.x, Math.min(1, Math.max(-1, x + this.bend)), dt, still ? 1e-3 : 1.5);
    aim.y = ease(aim.y, y, dt, 1.5);
    this.near = still ? this.nearing : ease(this.near, this.nearing, dt, 0.55);
    this.iris = ease(this.iris, OPEN - 0.5 * score.clear * (1 - 0.35 * this.near) - 0.16 * this.near, dt, still ? 1e-3 : 1.6);
    const up = 1 - this.near;
    const drift = (rate: number, far: number, from = 0) => (still ? 0 : Math.sin(this.clock * rate + from) * far);
    this.moon = moonOf(leanFor(aspect) + drift(0.021, 0.05) + aim.x * 0.17 * up, LOW + aim.y * 0.08 * up + drift(0.017, 0.012, 1));
    this.view = viewFrom(aspect, this.near, this.focus ?? landing(this.moon), [aim.x, aim.y]);
  }

  /** The hand drags the air along with it. Kneeling down does not. */
  private stir(dt: number): void {
    const { hand, was, near } = this;
    this.was = hand;
    if (!hand || !was || (hand[0] === was[0] && hand[1] === was[1])) return;
    const [from, to] = [floorAt(this.view, ...was), floorAt(this.view, ...hand)];
    if (!from || !to) return;
    const [vx, vz] = [(to[0] - from[0]) / dt, (to[2] - from[2]) / dt];
    const speed = Math.hypot(vx, vz);
    if (speed < SLOW) return;
    const pull = Math.min(1, FAST / speed) * dt * 7;
    this.air.stir(to[0], to[2], vx * pull, vz * pull, Math.min(speed, FAST) * dt * (4.2 - 2.4 * near), 0.24 - 0.13 * near);
  }
}
