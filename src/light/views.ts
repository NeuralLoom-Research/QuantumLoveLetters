// How the one rose stands in each room: which way it leans, where the lamp is,
// how much of its light is wanted.
export interface View {
  open: number;
  /** how far the heart has fallen open */
  loose: number;
  tilt: number;
  spin: number;
  roll: number;
  key: readonly [number, number, number];
  fill: number;
  ember: number;
  power: number;
}

const GATE: View = { open: 1, loose: 0.15, tilt: 0.72, spin: 0.4, roll: 0, key: [-0.4, 0.85, 0.7], fill: 0.16, ember: 0.42, power: 1 };

export const VIEWS = {
  gate: GATE,
  /** the lamp a little lower, so that the outer petals, the poems, have the light */
  poems: { ...GATE, tilt: 0.82, key: [-0.55, 0.75, 0.62] },
  /** from above, into the heart, where the letters are */
  letters: { ...GATE, loose: 1, tilt: 1.12, spin: 1.3, key: [-0.42, 0.75, 0.9], fill: 0.2, ember: 0.62 },
  /** while someone is reading a poem: turned down, its own petal left in the light */
  reading: { ...GATE, tilt: 0.86, spin: 0.9, key: [-0.75, 0.6, 0.25], fill: 0.17, ember: 0.46, power: 0.86 },
  /** while someone is reading a letter: the same, looking into the heart */
  listening: { ...GATE, loose: 1, tilt: 1.1, spin: 1.3, key: [-0.42, 0.75, 0.9], fill: 0.1, ember: 0.5, power: 0.84 },
  /** nothing has opened here */
  shut: { ...GATE, open: 0.1, tilt: 0.42, ember: 0.5, power: 0.8 },
} as const satisfies Record<string, View>;

export type ViewId = keyof typeof VIEWS;
export const isView = (id: string | undefined): id is ViewId => id !== undefined && id in VIEWS;

/** Where a petal that is being attended to is brought: to the right, where the lamp falls. */
export const FACING = 0.18;

const TURN = Math.PI * 2;
/** The nearest way round to an angle, from where the flower stands now. */
export const nearestTurn = (from: number, to: number): number => from + ((((to - from) % TURN) + TURN * 1.5) % TURN) - Math.PI;

/** How far down the page the stem may be seen: it is lost in the dark before it meets
    any text that stands in its way. Boxes are left, top, width, height; texts are left,
    top, right, bottom. */
export function floorUnder(flower: readonly number[], texts: readonly (readonly number[])[], lowest: number): number {
  const [x, y] = [flower[0] + flower[2] / 2, flower[1] + flower[3] / 2];
  return Math.min(lowest, ...texts.filter(([left, top, right]) => left < x && x < right && top > y).map(([, top]) => top));
}
