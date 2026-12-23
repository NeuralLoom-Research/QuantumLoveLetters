// The rose's form: where each petal sits, and how one petal is shaped.
//
// A petal is a sheet (t runs from its root to its lip, u from side to side). It
// leaves the axis at an angle, cups inward, and lets its lip and its two sides roll
// back; that is what gives a rose its points. The heart is a spiral: there every
// petal tucks one side under the next. Everything a petal is comes from how far out
// it sits, read off a few curves; and then no two are quite alike.
import { BLADES, workOn } from "../petals";

export { BLADES };

/** Numbers per sheet: five rows of four (see SHEET), and one more for who writes on it. */
export const ROW = 21;

const T_STEPS = 36;
const U_STEPS = 44;

type Knot = readonly [at: number, value: number];

/** A value that depends on how far out the petal sits: a smooth curve through a few knots. */
export const curve = (...knots: readonly Knot[]) => {
  const slopes = knots.map((_, i) => {
    const [a, b] = [knots[Math.max(0, i - 1)], knots[Math.min(knots.length - 1, i + 1)]];
    return (b[1] - a[1]) / (b[0] - a[0]);
  });
  return (q: number): number => {
    const i = Math.max(1, knots.findIndex(([at]) => q <= at));
    const [[a, x], [b, y]] = [knots[i - 1], knots[i]];
    const w = b - a;
    const k = Math.min(1, Math.max(0, (q - a) / w));
    const [k2, k3] = [k * k, k * k * k];
    return x * (2 * k3 - 3 * k2 + 1) + slopes[i - 1] * w * (k3 - 2 * k2 + k) + y * (3 * k2 - 2 * k3) + slopes[i] * w * (k3 - k2);
  };
};

/** The rose, as nine curves from its heart (0) to its widest petal (1). */
export const FORM = {
  length: curve([0, 0.75], [0.2, 0.76], [0.45, 0.79], [0.7, 0.87], [0.88, 0.94], [1, 0.97]),
  /** how much of the circle a petal covers (half of it, radians) */
  reach: curve([0, 2.1], [0.2, 1.5], [0.45, 1.06], [0.7, 0.84], [1, 0.72]),
  rootRadius: curve([0, 0.012], [0.3, 0.05], [1, 0.12]),
  rootHeight: curve([0, 0.03], [1, -0.05]),
  /** the angle it leaves the axis at, how much it cups inward, how far its lip rolls back, and from where */
  leaves: curve([0, 0.05], [0.2, 0.3], [0.45, 0.62], [0.7, 0.92], [0.88, 1.18], [1, 1.42]),
  cups: curve([0, -0.1], [0.2, -0.52], [0.45, -0.92], [0.7, -1.1], [0.88, -1.02], [1, -0.72]),
  rolls: curve([0, 0.5], [0.2, 1.1], [0.45, 2.0], [0.7, 2.6], [0.88, 2.7], [1, 2.4]),
  lipFrom: curve([0, 0.7], [0.45, 0.62], [0.8, 0.52], [1, 0.44]),
  /** how much one side tucks under the other */
  tucks: curve([0, 0.42], [0.2, 0.26], [0.45, 0.12], [1, 0.05]),
} as const;

/** A small seeded random, so that the rose is the same rose every time. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

function petalSeat(k: number, rnd: () => number): number[] {
  const q = k / (BLADES - 1);
  const r = () => rnd() - 0.5;
  const flat = curve([0, 0], [0.4, 0], [0.7, 0.35], [1, 0.8])(q);
  return [
    // where round the axis · how far out · length · how much of the circle it covers
    k * GOLDEN + r() * 0.24, q, FORM.length(q) * (1 + r() * 0.08), FORM.reach(q) * (1 + r() * 0.12),
    // root radius · angle · cup · lip
    FORM.rootRadius(q), FORM.leaves(q), FORM.cups(q), FORM.rolls(q) * (1 + r() * 0.2),
    // how flat it lies across · side tucked under · sides rolled back · phase
    flat, FORM.tucks(q), curve([0, 0], [0.35, 0.02], [0.7, 0.1], [1, 0.16])(q) * (1 + r() * 0.5), rnd() * 6.283,
    // root height · depth of colour · where the lip begins to turn · how dusty its red is
    FORM.rootHeight(q), 1 + r() * 0.2, FORM.lipFrom(q), rnd(),
    // ripple of the lip · twist · point (or notch) in the middle of the lip · leaning to one side
    curve([0, 0.004], [0.4, 0.012], [1, 0.03])(q) * (0.7 + 0.6 * rnd()), r() * 0.24 * q, 0.012 + 0.045 * r(), r() * 0.2,
    workOn(k),
  ];
}

/** Every sheet of the flower, in the order it is drawn. */
export function sheetSeats(): Float32Array {
  const rnd = seeded(20250705);
  const out = new Float32Array(BLADES * ROW);
  for (let k = 0; k < BLADES; k += 1) out.set(petalSeat(k, rnd), k * ROW);
  return out;
}

/** Which way a work's widest petal faces, round the flower's axis (radians). */
export function bearingOf(work: number): number {
  const seats = sheetSeats();
  const blades = Array.from({ length: BLADES }, (_, k) => k).filter((k) => workOn(k) === work);
  return seats[Math.max(...blades) * ROW];
}

/** One sheet of (t, u); every petal is an instance of it. */
export function sheetGrid(): { spots: Float32Array; index: Uint16Array } {
  const spots: number[] = [];
  for (let i = 0; i <= T_STEPS; i += 1) {
    // finer towards the lip and the two sides, where the outline turns
    for (let j = 0; j <= U_STEPS; j += 1) spots.push(Math.pow(i / T_STEPS, 0.8), Math.sin(((j / U_STEPS) * 2 - 1) * 1.45) / Math.sin(1.45));
  }
  const index: number[] = [];
  const row = U_STEPS + 1;
  for (let i = 0; i < T_STEPS; i += 1) {
    for (let j = 0; j < U_STEPS; j += 1) {
      const a = i * row + j;
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  return { spots: new Float32Array(spots), index: new Uint16Array(index) };
}

/** One breath, in seconds; and in GLSL, how far it is drawn in at a petal (-1 to 1). */
export const BREATH = 6.4;
export const BREATH_IN = `sin(uTime * ${((Math.PI * 2) / BREATH).toFixed(4)} - 1.7 * q)`;

/** The same petal in GLSL. `uOpen` runs from a closed bud (0) to a full rose (1);
    `uLoose` lets the heart fall a little open, so that its petals can be told apart. */
export const SHEET = `
in vec2 aSpot;
in vec4 aSeat; in vec4 aBend; in vec4 aCup; in vec4 aSelf; in vec4 aFine; in float aWork;
uniform float uOpen; uniform float uLoose; uniform float uTime; uniform float uSway;

float lipAt(float t) { return smoothstep(aSelf.z, 1.05, t); }

vec3 petal(float t0, float u) {
  float q = aSeat.y, phase = aCup.w;
  // outer petals let go first
  float open = clamp(uOpen * 1.6 - (1.0 - q) * 0.6, 0.0, 1.0);
  // the outline: round shoulders, a faint point or a faint notch, and never a drawn curve
  float worn = 0.010 * sin(u * 9.0 + phase * 3.0) + 0.006 * sin(u * 17.0 + phase * 5.0);
  float round0 = 1.0 - pow(max(1.0 - pow(abs(u), 2.5), 0.0), 0.52);
  float t = t0 * (1.0 - mix(0.30, 0.44, q) * round0 + aFine.z * exp(-u * u / 0.03) + worn * min(1.0, 2.0 * q) * (1.0 - round0));
  float len = aSeat.z * mix(0.90, 1.0, open);
  // each petal moves a little on its own, and all of them with one breath, which starts
  // in the heart and reaches the widest last
  float breath = uSway * (sin(uTime * 0.36 + phase) * (0.003 + 0.010 * q) + ${BREATH_IN} * (0.006 + 0.020 * q));

  // up the middle: leave the axis, cup inward, roll back; the corners roll further than the middle
  float a0 = mix(0.03 + 0.10 * q, aBend.y, open) + breath;
  a0 += uLoose * (0.10 + (q < 0.33 ? 0.55 * q : 0.18 - 0.20 * (q - 0.33)));
  float cup = mix(-0.20 - 0.10 * q, aBend.z, open);
  float lip = (aBend.w + 0.45 * uLoose * (1.0 - q)) * open * open * (0.60 + 0.80 * u * u);
  vec2 at = vec2(mix(0.022 + 0.05 * q, aBend.x, open) + 0.018 * uLoose * min(q * 3.0, 1.0), aSelf.x);
  float a = a0;
  const int STEPS = 12;
  float h = t / float(STEPS);
  for (int i = 0; i < STEPS; i += 1) {
    float s = (float(i) + 0.5) * h;
    float l = lipAt(s);
    a = a0 + cup * s + lip * l * l;
    at += vec2(sin(a), cos(a)) * h * len;
  }

  // across: round the axis like its neighbours, or, further out, a shallower dish
  float phi = u * aSeat.w * mix(0.70, 1.0, smoothstep(0.0, 0.6, t)) + aFine.w * t * t;
  float R = at.x * (1.0 + aCup.y * u * mix(1.0, 0.6, open));
  vec3 in3 = vec3(-cos(a), sin(a), 0.0);
  vec3 ring = vec3(R * cos(phi), at.y, R * sin(phi));
  vec3 ringIn = vec3(-cos(a) * cos(phi), sin(a), -cos(a) * sin(phi));
  float rho = at.x * 1.7 + 0.12;
  float w = at.x * phi / rho;
  vec3 dish = vec3(at, 0.0) + in3 * (rho * (1.0 - cos(w)) - (R - at.x)) + vec3(0.0, 0.0, rho * sin(w));
  vec3 dishIn = in3 * cos(w) - vec3(0.0, 0.0, sin(w));
  float flatly = aCup.x * open;
  vec3 p = mix(ring, dish, flatly);

  // the sides roll back, the lip ripples, and a petal is never quite level
  float side = max(abs(u) - 0.55, 0.0) / 0.45;
  float off = -aCup.z * open * side * side * smoothstep(0.30, 0.95, t);
  off += aFine.x * open * smoothstep(0.55, 1.0, t) * (sin(u * 4.6 + phase) + 0.55 * sin(u * 10.0 - phase * 2.0));
  off += aFine.y * open * u * t * t * 0.5;
  p += mix(ringIn, dishIn, flatly) * off;

  float az = aSeat.x;
  return vec3(p.x * cos(az) - p.z * sin(az), p.y, p.x * sin(az) + p.z * cos(az));
}
`;
