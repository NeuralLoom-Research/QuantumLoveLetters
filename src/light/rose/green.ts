// What is green: the stem the flower stands on, the five sepals under it, one spray
// of leaves and a few thorns. The stem hangs from the flower's base in the room's own
// space, so when the flower leans, the stem only bends to follow.
type Vec3 = readonly [number, number, number];
type Mat = Float32Array;

const T_STEPS = 40;
const U_STEPS = 12;

/** Kinds of green sheet. */
const STEM = 0;
const SEPAL = 1;
const LEAF = 2;
const THORN = 3;

/** Numbers per piece: where along the stem (or round the flower) · how it turns ·
    length · half width; then what kind it is · how far it leans out · how much it
    folds along its middle · its phase. */
const PIECE = 8;

const PIECES: readonly (readonly number[])[] = [
  [0, 0, 1, 1, STEM, 0, 0, 0],
  ...Array.from({ length: 5 }, (_, i) => [i, i * 1.2566 + 0.35, 0.46 + 0.05 * Math.sin(i * 2.4), 0.062, SEPAL, 1.9 + 0.24 * Math.sin(i * 1.7), 0.5, i * 1.3]),
  // one spray: a stalk, two pairs of leaflets and one at the end
  [0.355, 2.72, 0.5, 0.010, STEM + 0.5, 0.35, 0, 0],
  [0.355, 2.72, 0.40, 0.125, LEAF, 1.0, 0.34, 0.4],
  [0.355, 2.72, 0.31, 0.098, LEAF, 0.62, 0.30, 2.1],
  [0.355, 2.72, 0.33, 0.102, LEAF, -0.62, 0.32, 3.7],
  [0.44, 0.4, 0.062, 0.017, THORN, 0, 0, 0],
  [0.60, 3.7, 0.055, 0.016, THORN, 0, 0, 0],
  [0.74, 0.1, 0.050, 0.015, THORN, 0, 0, 0],
];

export const GREENS = PIECES.length;
export const greenPieces = (): Float32Array => new Float32Array(PIECES.flat());
export const PIECE_NUMBERS = PIECE;

export function greenGrid(): { spots: Float32Array; index: Uint16Array } {
  const spots: number[] = [];
  for (let i = 0; i <= T_STEPS; i += 1) for (let j = 0; j <= U_STEPS; j += 1) spots.push(i / T_STEPS, (j / U_STEPS) * 2 - 1);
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

/** The stem's four control points in the room: it leaves the flower along the
    flower's own axis, and then lets its weight straighten it. */
export function stemOf(turn: Mat): Float32Array {
  const from: Vec3 = [turn[12] - turn[4] * 0.02, turn[13] - turn[5] * 0.02, turn[14] - turn[6] * 0.02];
  const axis: Vec3 = [turn[4], turn[5], turn[6]];
  const p1: Vec3 = [from[0] - axis[0] * 0.55, from[1] - axis[1] * 0.55, from[2] - axis[2] * 0.40];
  const p2: Vec3 = [from[0] + 0.10, from[1] - 1.75, from[2] - 0.42];
  const p3: Vec3 = [from[0] - 0.05, from[1] - 3.1, from[2] - 0.40];
  return new Float32Array([...from, ...p1, ...p2, ...p3]);
}

export const GREEN = `
in vec2 aSpot; in vec4 aPiece; in vec4 aKind;
uniform vec3 uStem[4]; uniform mat4 uTurn; uniform float uTime; uniform float uSway; uniform float uOpen;

vec3 stemAt(float t) {
  float k = 1.0 - t;
  return uStem[0] * k * k * k + uStem[1] * 3.0 * k * k * t + uStem[2] * 3.0 * k * t * t + uStem[3] * t * t * t;
}
vec3 stemGoes(float t) { return normalize(stemAt(min(t + 0.01, 1.0)) - stemAt(max(t - 0.01, 0.0))); }
/** thicker just under the flower, where the hip is, and again at its foot */
float stemWide(float t) { return 0.0165 + 0.036 * exp(-pow(t / 0.030, 2.0)) + 0.006 * t; }

vec3 tube(float t, float u) {
  vec3 along = stemGoes(t);
  vec3 a = normalize(cross(along, vec3(0.0, 0.0, 1.0))), b = cross(along, a);
  float r = 3.14159265 * u;
  return stemAt(t) + (a * cos(r) + b * sin(r)) * stemWide(t);
}

/** A narrow leaf, long at the tip, let go from under the flower. */
vec3 sepal(float t, float u) {
  float a0 = mix(0.5, aKind.y, uOpen), bend = 1.1 * uOpen;
  float a = a0 + bend * t;
  vec2 at = vec2(0.05, -0.03) + aPiece.z * vec2(cos(a0) - cos(a), sin(a) - sin(a0)) / bend;
  float wide = aPiece.w * pow(max(sin(3.14159265 * pow(t, 0.62)), 0.0), 0.9) * (1.0 - 0.45 * t);
  vec3 p = vec3(at.x, at.y, u * wide);
  p += vec3(-cos(a), sin(a), 0.0) * aKind.z * wide * u * u;
  float az = aPiece.y;
  p = vec3(p.x * cos(az) - p.z * sin(az), p.y, p.x * sin(az) + p.z * cos(az));
  return (uTurn * vec4(p, 1.0)).xyz;
}

/** The stalk of the spray, and which way it goes. */
vec3 stalkAt(float s) {
  vec3 from = stemAt(aPiece.x);
  vec3 out0 = vec3(cos(aPiece.y), 0.0, sin(aPiece.y));
  float sway = uSway * 0.012 * sin(uTime * 0.41 + 1.0);
  return from + out0 * (0.56 * s) + vec3(0.0, 0.20 * s - 0.26 * s * s + sway * s, 0.0);
}

/** A leaflet: widest below its middle, a long point, small teeth, folded a little. */
vec3 leaflet(float t, float u) {
  bool last = abs(aKind.y) > 0.9;
  vec3 from = stalkAt(last ? 0.98 : aKind.y > 0.0 ? 0.62 : 0.56);
  vec3 out0 = normalize(stalkAt(1.0) - stalkAt(0.8));
  vec3 flat0 = normalize(cross(out0, vec3(0.0, 1.0, 0.0)));
  float turn = last ? 0.0 : aKind.y * 1.75;
  vec3 dir = normalize(out0 * cos(turn) + flat0 * sin(turn) + vec3(0.0, -0.10, 0.0));
  vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(side, dir);
  float body = pow(max(sin(3.14159265 * pow(t, 0.70)), 0.0), 0.85) * (1.0 - 0.18 * t);
  float teeth = 1.0 - 0.09 * smoothstep(0.04, 0.2, t) * smoothstep(1.0, 0.85, t) * (1.0 - abs(fract(t * 13.0) * 2.0 - 1.0));
  float wide = aPiece.w * body * mix(1.0, teeth, smoothstep(0.7, 1.0, abs(u)));
  vec3 p = from + dir * aPiece.z * (0.06 + 0.94 * t) + side * u * wide;
  p += up * (aKind.z * abs(u) * wide - 0.24 * aPiece.z * t * t + 0.010 * sin(t * 9.0 + aKind.w + u * 2.0) * abs(u));
  return p;
}

vec3 stalk(float t, float u) {
  vec3 along = normalize(stalkAt(min(t + 0.02, 1.0)) - stalkAt(max(t - 0.02, 0.0)));
  vec3 a = normalize(cross(along, vec3(0.0, 0.0, 1.0))), b = cross(along, a);
  float r = 3.14159265 * u;
  return stalkAt(t) + (a * cos(r) + b * sin(r)) * aPiece.w * mix(1.2, 0.7, t);
}

/** Broad at the foot, hooked down, very small. */
vec3 thorn(float t, float u) {
  vec3 from = stemAt(aPiece.x), along = stemGoes(aPiece.x);
  vec3 a = normalize(cross(along, vec3(0.0, 0.0, 1.0))), b = cross(along, a);
  vec3 out0 = a * cos(aPiece.y) + b * sin(aPiece.y);
  float r = 3.14159265 * u;
  float w = aPiece.w * pow(1.0 - t, 1.3);
  return from + out0 * (stemWide(aPiece.x) * 0.8 + aPiece.z * t) + along * (0.45 * aPiece.z * t * t + w * 1.7 * cos(r)) + cross(out0, along) * w * sin(r);
}

vec3 green(float t, float u) {
  if (aKind.x < 0.25) return tube(t, u);
  if (aKind.x < 0.75) return stalk(t, u);
  if (aKind.x < 1.5) return sepal(t, u);
  if (aKind.x < 2.5) return leaflet(t, u);
  return thorn(t, u);
}
`;
