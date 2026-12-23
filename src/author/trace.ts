// The trace a finger leaves on misted glass. The page is cut into short pulls, in the
// order the hand makes them; as each one comes due it is wiped into a picture that only
// ever grows clearer. Water gathers at the ends of some strokes and runs down.
import type { Point } from "./hand";
import { seeded, WINDOW, type Trail, type Written } from "./letter";

/** The picture covers the window and a little dark around it, so that edges can be soft. */
export const PAD = 0.12;
export const TRACE = { width: 480, height: 666 } as const;
/** The furthest a spot can be from a stroke and still know about it (metres). */
export const REACH = 0.034;
/** Half the width of a fingertip on glass, and of a run of water. */
export const FINGER = 0.0098;
const WATER = 0.0031;

/** A short straight pull: from, to (metres on the page), the second it is made, and how
    much narrower than a finger it is. */
export interface Bit { a: Point; b: Point; at: number; thin: number }

/** Water runs from the lowest end of a stroke, which on the page is its far end. */
function runsOf(written: Written, seed: number): Trail[] {
  const random = seeded(seed ^ 0x5eed);
  return written.trails.filter(() => random() < 0.075).map(({ points, to }) => {
    const low = points.reduce((p, q) => (q[1] < p[1] ? q : p));
    const long = Math.min(low[1] + 0.02, 0.05 + 0.16 * random() * random());
    const steps = 16;
    let x = low[0];
    const path = Array.from({ length: steps + 1 }, (_, i): Point => [(x += i ? (random() - 0.5) * 0.0024 : 0), low[1] - (long * i) / steps]);
    const from = to + 0.8 + 3 * random();
    return { points: path, from, to: from + 2.5 + 26 * long };
  });
}

const cut = (thin: number) => ({ points, from, to }: Trail): Bit[] => {
  const n = Math.max(1, points.length - 1);
  return Array.from({ length: n }, (_, i) => ({ a: points[i], b: points[Math.min(i + 1, points.length - 1)], at: from + ((to - from) * i) / n, thin }));
};

/** Everything that will ever be wiped clear on this page, in the order it happens. */
export function bitsOf(written: Written, seed: number): Bit[] {
  const water = runsOf(written, seed).filter((r) => r.points[0][1] < WINDOW.height);
  return [...written.trails.flatMap(cut(0)), ...water.flatMap(cut(FINGER - WATER))].sort((p, q) => p.at - q.at);
}
