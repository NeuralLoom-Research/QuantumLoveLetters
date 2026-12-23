// Painting the rose. Two lights: a small fire in the heart, which reaches the inner
// petals from within, and a cold one from far off, which only touches the lips of the
// outer ones. Everything between them is left nearly dark. Nothing painted here is
// shown as it is; every square of the page looks at how much light falls on it, and
// writes itself that brightly (see ../write.ts).
import { corners, program, seat, target, WHOLE, type GL, type Program, type Target } from "../gl";
import { PETALS } from "../petals";
import { BLADES, BREATH_IN, ROW, SHEET, sheetGrid, sheetSeats } from "./form";
import { GREEN, greenGrid, greenPieces, GREENS, PIECE_NUMBERS, stemOf } from "./green";

/** what is green is called this, where a petal would give the number of its work */
export const LEAF = 250;
export const STEM = 251;

/** The painting is a square for the flower, and below it this much again for the stem. */
export const TALL = 1.75;
export const NEAR = 5;
export const FAR = 12;
const EYE = 8;
/** half the height of the flower's square, in rose units */
export const FIELD = 1.2;
/** the brush is this much finer than the finished painting */
const FINER = 1.5;

/** Colours as seen on a screen; they are kept at their square root, so the dark stays
    fine. Near the fire: garnet, rose, apricot. Far from it: mulberry, ash of roses, and
    lips the grey of dusk. */
const RAMP = `
vec3 fire(float x) {
  vec3 c = mix(vec3(0.020, 0.005, 0.008), vec3(0.190, 0.038, 0.052), smoothstep(0.00, 0.24, x));
  c = mix(c, vec3(0.430, 0.108, 0.122), smoothstep(0.18, 0.46, x));
  c = mix(c, vec3(0.690, 0.262, 0.222), smoothstep(0.40, 0.66, x));
  c = mix(c, vec3(0.870, 0.500, 0.368), smoothstep(0.60, 0.84, x));
  return mix(c, vec3(0.980, 0.815, 0.640), smoothstep(0.80, 1.0, x));
}
vec3 dusk(float x) {
  vec3 c = mix(vec3(0.016, 0.007, 0.014), vec3(0.150, 0.046, 0.084), smoothstep(0.00, 0.24, x));
  c = mix(c, vec3(0.340, 0.108, 0.160), smoothstep(0.18, 0.46, x));
  c = mix(c, vec3(0.570, 0.222, 0.272), smoothstep(0.40, 0.66, x));
  c = mix(c, vec3(0.780, 0.480, 0.500), smoothstep(0.62, 0.88, x));
  return mix(c, vec3(0.900, 0.760, 0.750), smoothstep(0.80, 1.0, x));
}
/** Leaves at night: verdigris, and very little of it. */
vec3 leafy(float x) {
  vec3 c = mix(vec3(0.008, 0.016, 0.015), vec3(0.075, 0.140, 0.120), smoothstep(0.0, 0.34, x));
  c = mix(c, vec3(0.215, 0.335, 0.270), smoothstep(0.28, 0.66, x));
  return mix(c, vec3(0.560, 0.665, 0.530), smoothstep(0.60, 1.0, x));
}`;

const NOISE = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/** Fibres run from the root to the lip, and stay as fine as the page can write them,
    however near or far the petal is. */
float strandsAt(float k, float u, float t, float seed) { return noise(vec2(u * exp2(k) + seed * 17.0 + k * 5.3, t * 2.6 + seed + k)); }
float fibres(float u, float t, float seed) {
  float per = 2.1 * uGrain * max(length(vec2(dFdx(u), dFdy(u))), 1.0e-5);
  float o = clamp(-log2(per), 1.0, 9.0), k = floor(o);
  return mix(strandsAt(k, u, t, seed), strandsAt(k + 1.0, u, t, seed), smoothstep(0.0, 1.0, o - k)) - 0.5;
}`;

const VIEW = `
uniform mat4 uSee; uniform mat4 uTurn; uniform mat4 uLamp;
`;

const PETAL_VS = `${SHEET}${VIEW}
out vec3 vP; out vec3 vN; out vec3 vGoes; out vec4 vHow; out vec4 vShade; flat out vec3 vWho;
void main() {
  vec3 p = petal(aSpot.x, aSpot.y);
  vec3 dt = petal(min(aSpot.x + 0.012, 1.012), aSpot.y) - p;
  vec3 du = petal(aSpot.x, aSpot.y + 0.02) - p;
  vec4 at = uTurn * vec4(p, 1.0);
  vP = at.xyz;
  vN = mat3(uTurn) * normalize(cross(dt, du));
  vGoes = mat3(uTurn) * dt;
  vHow = vec4(aSpot, aSeat.y, aSelf.y);
  vShade = uLamp * at;
  vWho = vec3(float(gl_InstanceID), aWork, aSelf.w);
  gl_Position = uSee * at;
}`;

const SHADOW_VS = `${SHEET}
uniform mat4 uTurn; uniform mat4 uLamp;
void main() { gl_Position = uLamp * uTurn * vec4(petal(aSpot.x, aSpot.y), 1.0); }`;
const SHADOW_FS = "void main() {}";

/** What every sheet leaves behind: light · whose it is, and where on it · which way it
    grows (as an angle), and how far forward it stands. */
const LEAVES = "layout(location = 0) out vec4 oLight; layout(location = 1) out vec4 oWho; layout(location = 2) out vec4 oWay;";
const GOES = "float wayOf(vec3 goes) { return fract(atan(goes.y, goes.x) / 3.14159265 + 1.0); }";

const PETAL_FS = `${LEAVES}
uniform float uGrain;
${RAMP}${NOISE}${GOES}
in vec3 vP; in vec3 vN; in vec3 vGoes; in vec4 vHow; in vec4 vShade; flat in vec3 vWho;
uniform vec3 uKey; uniform vec3 uEye; uniform sampler2D uShadow; uniform float uFill; uniform float uOpen;
uniform float uHeed[${PETALS}]; uniform float uAny;   // how much each work is attended to, and whether any is
uniform vec4 uEmber;   // the small fire in the heart: where, and how strong
uniform float uTime; uniform float uSway;

// how much of the lamp gets here past the other petals: soft, because it is not a small lamp
float seen(vec3 n) {
  vec3 at = vShade.xyz * 0.5 + 0.5;
  float bias = 0.0020 + 0.006 * (1.0 - max(dot(n, uKey), 0.0));
  float turn = hash(gl_FragCoord.xy) * 6.283;
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  float sum = 0.0;
  for (int i = 0; i < 12; i += 1) {
    float r = sqrt((float(i) + 0.5) / 12.0), a = float(i) * 2.39996;
    sum += step(at.z - bias, texture(uShadow, at.xy + spin * vec2(cos(a), sin(a)) * r * 0.014).r);
  }
  return sum / 12.0;
}

void main() {
  float t = vHow.x, u = vHow.y, q = vHow.z, blade = vWho.x;
  vec3 eye = normalize(uEye - vP);
  vec3 n = normalize(vN);
  float inner = step(0.0, dot(n, eye));   // are we looking at the face that looks at the heart?
  vec3 m = inner > 0.5 ? n : -n;
  float past = seen(m);
  float d = dot(m, uKey);

  // velvet: it drinks what falls straight on it, and gives light back where it turns away
  float lit = clamp((d + 0.20) / 1.20, 0.0, 1.0);
  lit = lit * lit * (1.5 - 0.5 * lit) * past;
  float away = 1.0 - max(dot(m, eye), 0.0);
  float nap = away * away * (0.35 + 0.65 * past);
  float through = max(-d, 0.0) * past * smoothstep(0.1, 0.8, t);

  // a petal is dark at its root, where the others press on it, and thins towards the lip
  float free = mix(0.10, 1.0, smoothstep(0.02, 0.86, t));
  float turned = max(smoothstep(0.72, 0.97, t), smoothstep(0.70, 0.97, abs(u)) * smoothstep(0.30, 0.75, t));
  float hem = max(smoothstep(0.955, 0.985, t), smoothstep(0.962, 0.99, abs(u)) * smoothstep(0.30, 0.6, t));
  // an edge is found in one place and lost in the next
  float worn = 0.22 + 0.78 * smoothstep(0.22, 0.74, noise(vec2(u * 2.6 + blade * 3.1, t * 2.2)));

  // the lamp hangs over the heart; the widest petals are already going into the night
  float far = mix(1.0, 0.56, smoothstep(0.45, 1.0, q));
  float x = 0.012 + free * far * (0.60 * lit + 0.12 * nap + 0.18 * through + uFill * max(dot(m, normalize(vec3(0.45, 0.05, 0.9))), 0.0));
  x += turned * free * mix(1.0, far, 0.5) * (0.05 + 0.24 * lit + 0.12 * nap);

  // the fire: it reaches the faces turned to it, and comes through the thin ones
  vec3 home = uEmber.xyz - vP;
  float gone = dot(home, home);
  float faces = dot(m, home) / sqrt(max(gone, 1.0e-5));
  float ember = uEmber.w * exp(-gone / 0.135) * (faces > 0.0 ? 0.40 + 0.60 * faces : 0.34 + 0.16 * faces);
  x += ember * mix(0.75, 1.15, turned);

  // the wash: it begins at the lip and is drawn out towards the root in fine tongues, no
  // two of one length, and the middle of the petal is left almost dry
  float tongue = 0.30 * noise(vec2(u * 3.7 + blade * 7.7, 1.0)) + 0.42 * noise(vec2(u * 11.0 + blade * 3.3, t * 1.1)) + 0.28 * noise(vec2(u * 27.0 + blade * 5.1, t * 1.6));
  // with each breath it goes a little deeper in, and draws back
  float breath = uSway * ${BREATH_IN};
  float from = mix(0.90, 0.76, smoothstep(0.15, 0.60, q)) + 0.13 * smoothstep(0.75, 1.0, q) - 0.62 * (tongue - 0.5) - 0.07 * breath;
  float wash = mix(0.10, 1.0, smoothstep(from - 0.40, from + 0.12, t));
  float strand = fibres(u, t, blade * 0.37 + 1.0);
  x *= 1.0 + 0.40 * strand;
  x *= vHow.w;
  // it never quite comes to the brightness of a line
  x = 0.88 * (1.0 - exp(-x / 0.47)) * wash * (1.0 + 0.07 * breath);

  // the line
  x += hem * worn * (0.13 + 0.34 * past * clamp(d + 0.5, 0.0, 1.0) + 0.30 * ember) * mix(0.6, 1.0, free);

  // the work someone is attending to comes forward; the others wait
  float mine = uHeed[int(vWho.y)];
  x *= 1.0 - 0.20 * uAny * (1.0 - mine) + 0.10 * mine;
  x += mine * free * (0.07 + 0.08 * hem);
  x = clamp(x, 0.0, 1.0);

  // red near the fire, dusk away from it; no two petals keep quite the same
  float warmth = clamp(1.12 - 1.05 * q + 1.9 * ember + 0.22 * (vWho.z - 0.5) + 0.35 * through - 0.30 * hem * q, 0.0, 1.0);
  vec3 c = mix(dusk(x), fire(x), warmth);
  // the cold light, on what faces the night
  float cold = max(dot(m, normalize(vec3(-0.62, 0.42, -0.30))), 0.0) * away * smoothstep(0.35, 0.9, q) * free;
  c += vec3(0.135, 0.135, 0.205) * cold * (0.5 + 0.9 * turned) * (1.0 + 0.7 * strand);

  oLight = vec4(c, 1.0);
  oWho = vec4((vWho.y + 1.0) / 255.0, (blade + 1.0) / 255.0, t, u * 0.5 + 0.5);
  oWay = vec4(wayOf(vGoes), hem, clamp(ember * 2.0, 0.0, 1.0), 1.0);
}`;

const GREEN_VS = `${GREEN}
uniform mat4 uSee;
out vec3 vP; out vec3 vN; out vec3 vGoes; out vec3 vHow; flat out vec4 vKind;
void main() {
  vec3 p = green(aSpot.x, aSpot.y);
  vec3 dt = green(aSpot.x + 0.01, aSpot.y) - p;
  vec3 du = green(aSpot.x, aSpot.y + 0.04) - p;
  // on a leaf the lines follow its side veins, outward and on towards the tip
  bool veined = aKind.x > 0.75 && aKind.x < 2.5;
  vP = p; vN = cross(dt, du); vGoes = veined ? normalize(dt + 1.0e-6) * 0.8 + normalize(du + 1.0e-6) * sign(aSpot.y + 1.0e-4) * 0.62 : dt;
  // and how far down the stem it is
  vHow = vec3(aSpot, aKind.x < 0.25 ? aSpot.x : aKind.x > 0.75 && aKind.x < 1.5 ? 0.0 : aPiece.x); vKind = aKind;
  gl_Position = uSee * vec4(p, 1.0);
}`;

const GREEN_FS = `${LEAVES}
uniform float uGrain;
${RAMP}${NOISE}${GOES}
in vec3 vP; in vec3 vN; in vec3 vGoes; in vec3 vHow; flat in vec4 vKind;
uniform vec3 uKey; uniform vec3 uEye; uniform vec4 uEmber; uniform vec3 uFoot;
void main() {
  float t = vHow.x, u = vHow.y;
  vec3 eye = normalize(uEye - vP);
  vec3 n = normalize(vN + vec3(1.0e-7));
  vec3 m = dot(n, eye) > 0.0 ? n : -n;
  float lit = max(dot(m, uKey), 0.0), away = 1.0 - max(dot(m, eye), 0.0);
  bool leaf = vKind.x > 1.5 && vKind.x < 2.5, sepal = vKind.x > 0.75 && vKind.x < 1.5;
  float x = 0.32 + 0.42 * lit + 0.34 * away * away;
  if (leaf || sepal) {
    // a middle vein, side veins that leave it slantwise, and a thin bright edge
    float middle = exp(-pow(u / 0.07, 2.0));
    float side = abs(fract((t - 0.34 * abs(u)) * 7.0 + 0.15) - 0.5) * 2.0;
    float veins = smoothstep(0.80, 1.0, side) * smoothstep(0.02, 0.2, abs(u));
    float hem = smoothstep(0.90, 0.99, abs(u)) + smoothstep(0.96, 1.0, t);
    x = 0.26 + 0.36 * lit + 0.14 * away + 0.26 * middle + 0.20 * veins + 0.40 * hem * (0.4 + lit);
    x *= 1.0 + 0.5 * fibres(t - 0.34 * abs(u), u, 3.0);
  } else x *= 1.0 + 0.6 * fibres(u * 2.0, t * 5.0, 5.0);
  // the flower keeps the light off what is right under it, and the foot of the stem is lost in the dark
  float under = distance(vP.xz, vec2(0.0)) < 9.0 ? smoothstep(-0.35, -0.95, vP.y) : 1.0;
  x *= mix(sepal ? 0.75 : 0.42, 1.0, under) * smoothstep(uFoot.x, uFoot.y, vP.y) * smoothstep(uFoot.z, uFoot.z + 0.2, vHow.z);
  // where it is lost it is really gone, and leaves no shadow behind the text
  if (x < 0.006) discard;
  vec3 home = uEmber.xyz - vP;
  float ember = uEmber.w * exp(-dot(home, home) / 0.5);
  vec3 c = leafy(clamp(x, 0.0, 1.0));
  c += vec3(0.10, 0.03, 0.02) * ember;
  oLight = vec4(c, 1.0);
  oWho = vec4((vKind.x < 0.25 ? ${STEM}.0 : ${LEAF}.0) / 255.0, (100.0 + vKind.x * 20.0) / 255.0, t, u * 0.5 + 0.5);
  oWay = vec4(wayOf(vGoes), 0.0, 0.0, 1.0);
}`;

/** Develop: gather the finer painting into the finished one, and let the dark settle
    where one petal lies behind another. */
const DEVELOP_FS = `in vec2 vAt; out vec4 oLight;
uniform sampler2D uPaint; uniform sampler2D uDepth; uniform vec2 uSize; uniform vec2 uRange;
float far(vec2 at) { float z = texture(uDepth, at).r; return uRange.x * uRange.y / (uRange.y - z * (uRange.y - uRange.x)); }
void main() {
  vec4 c = texture(uPaint, vAt);
  if (c.a < 0.004) { oLight = vec4(0.0); return; }
  float here = far(vAt);
  float moat = 0.0, well = 0.0;
  for (int i = 0; i < 22; i += 1) {
    float r = sqrt((float(i) + 0.5) / 22.0), a = float(i) * 2.39996;
    vec2 way = vec2(cos(a), sin(a)) * r;
    moat += smoothstep(0.018, 0.075, here - far(vAt + way * 0.0066 * uSize.x / uSize)) * (1.0 - r * 0.55);
    well += smoothstep(0.03, 0.30, here - far(vAt + way * 0.036 * uSize.x / uSize));
  }
  moat = clamp(moat / 22.0 * 3.4, 0.0, 1.0);
  well = clamp(well / 22.0 * 1.35, 0.0, 1.0);
  c.rgb *= mix(1.0, 0.20, moat) * mix(1.0, 0.36, well);
  oLight = c;
}`;

export interface RosePose {
  /** 0 a closed bud, 1 a full rose; and how far the heart has fallen open */
  open: number;
  loose: number;
  /** turned round its own axis, and leaned toward the reader (radians) */
  spin: number;
  tilt: number;
  roll: number;
  /** where the lamp stands (a direction; it is normalised) */
  key: readonly [number, number, number];
  fill: number;
  /** the fire in the heart, 0 to about 0.5 */
  ember: number;
  /** how much each work is attended to (0 to 1) */
  heed: readonly number[];
  time: number;
  sway: number;
  /** the size of a written mark, as a part of the flower's square */
  grain: number;
  /** how far up from its foot the light has climbed the stem (0 to 1), and how far below
      the middle of the flower (in rose units) the stem is lost in the dark */
  grown: number;
  foot: number;
}

type Mat = Float32Array;
/** The flower's square is the upper part of a taller window. */
const lens = (): Mat => {
  const f = EYE / FIELD;
  return new Float32Array([f, 0, 0, 0, 0, f / TALL, 0, 0, 0, -(TALL - 1) / TALL, -(FAR + NEAR) / (FAR - NEAR), -1, 0, 0, (-2 * FAR * NEAR) / (FAR - NEAR), 0]);
};
const times = (a: Mat, b: Mat): Mat => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) for (let i = 0; i < 4; i += 1) o[c * 4 + r] += a[i * 4 + r] * b[c * 4 + i];
  return o;
};

function turned({ spin, tilt, roll }: RosePose): Mat {
  const [cy, sy, cx, sx, cz, sz] = [Math.cos(spin), Math.sin(spin), Math.cos(tilt), Math.sin(tilt), Math.cos(roll), Math.sin(roll)];
  const y = new Float32Array([cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, -0.42, 0, 1]);
  const x = new Float32Array([1, 0, 0, 0, 0, cx, sx, 0, 0, -sx, cx, 0, 0, 0, 0, 1]);
  const z = new Float32Array([cz, sz, 0, 0, -sz, cz, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return times(z, times(x, y));
}

/** The lamp's own view: a square, straight down the light. */
function lampSees(k: readonly number[]): Mat {
  const up = Math.abs(k[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0];
  const norm = (v: number[]) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
  const cross = (a: readonly number[], b: readonly number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const s = norm(cross(up, k));
  const v = cross(k, s);
  const e = 1 / 1.3;
  return new Float32Array([s[0] * e, v[0] * e, -k[0] * 0.5, 0, s[1] * e, v[1] * e, -k[1] * 0.5, 0, s[2] * e, v[2] * e, -k[2] * 0.5, 0, 0, 0, 0, 1]);
}

const PETAL_NAMES = ["aSpot", "aSeat", "aBend", "aCup", "aSelf", "aFine", "aWork"];
const GREEN_NAMES = ["aSpot", "aPiece", "aKind"];

export class RosePainter {
  /** the finished painting, ready for the words */
  readonly light: Target;
  /** finer, straight from the brush: colour · whose it is · which way it grows, and how far away */
  readonly rough: Target;
  private readonly shadow: Target;
  private readonly petals: Program;
  private readonly shades: Program;
  private readonly greens: Program;
  private readonly develop: Program;
  private readonly petalSheets: { vao: WebGLVertexArrayObject; count: number };
  private readonly greenSheets: { vao: WebGLVertexArrayObject; count: number };
  private readonly whole: WebGLVertexArrayObject;
  private readonly gl: GL;

  constructor(gl: GL, size: number) {
    this.gl = gl;
    this.petals = program(gl, PETAL_VS, PETAL_FS, "petals", PETAL_NAMES);
    this.shades = program(gl, SHADOW_VS, SHADOW_FS, "shadow", PETAL_NAMES);
    this.greens = program(gl, GREEN_VS, GREEN_FS, "green", GREEN_NAMES);
    this.develop = program(gl, WHOLE, DEVELOP_FS, "develop");
    const [w, h] = [Math.round(size * FINER), Math.round(size * FINER * TALL)];
    this.rough = target(gl, w, h, { colors: 3, depth: true, filter: [gl.LINEAR, gl.NEAREST, gl.NEAREST] });
    this.light = target(gl, size, Math.round(size * TALL));
    this.shadow = target(gl, 1024, 1024, { colors: 0, depth: true });
    this.petalSheets = this.sheets(sheetGrid(), sheetSeats(), ROW, [4, 4, 4, 4, 4, 1]);
    this.greenSheets = this.sheets(greenGrid(), greenPieces(), PIECE_NUMBERS, [4, 4]);
    this.whole = corners(gl);
  }

  /** One grid of points, and one row of numbers for every copy of it. */
  private sheets({ spots, index }: { spots: Float32Array; index: Uint16Array }, seats: Float32Array, row: number, parts: readonly number[]) {
    const { gl } = this;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const put = (data: Float32Array | Uint16Array, where: number = gl.ARRAY_BUFFER) => {
      gl.bindBuffer(where, gl.createBuffer());
      gl.bufferData(where, data, gl.STATIC_DRAW);
    };
    put(spots);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    put(seats);
    parts.reduce((from, size, i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, size, gl.FLOAT, false, row * 4, from * 4);
      gl.vertexAttribDivisor(i + 1, 1);
      return from + size;
    }, 0);
    put(index, gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    return { vao, count: index.length };
  }

  paint(pose: RosePose): void {
    const { gl } = this;
    const l = Math.hypot(...pose.key);
    const key = pose.key.map((c) => c / l);
    const turn = turned(pose);
    const lamp = lampSees(key);
    // the camera stands back on +z
    const see = times(lens(), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -EYE, 1]));
    const h = 0.52 * Math.min(1, 0.6 + 0.4 * pose.open);
    const ember = [turn[4] * h + turn[12], turn[5] * h + turn[13], turn[6] * h + turn[14], pose.ember] as const;
    const dress = (p: Program) => {
      gl.useProgram(p.handle);
      gl.uniformMatrix4fv(p.at("uTurn"), false, turn);
      gl.uniformMatrix4fv(p.at("uLamp"), false, lamp);
      gl.uniformMatrix4fv(p.at("uSee"), false, see);
      gl.uniform1f(p.at("uOpen"), pose.open);
      gl.uniform1f(p.at("uLoose"), pose.loose);
      gl.uniform1f(p.at("uTime"), pose.time);
      gl.uniform1f(p.at("uSway"), pose.sway);
      gl.uniform3fv(p.at("uKey"), key);
      gl.uniform3f(p.at("uEye"), 0, 0, EYE);
      gl.uniform4f(p.at("uEmber"), ...ember);
      gl.uniform1f(p.at("uGrain"), pose.grain * this.rough.w);
    };
    const draw = (sheets: { vao: WebGLVertexArrayObject; count: number }, copies: number) => {
      gl.bindVertexArray(sheets.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, sheets.count, gl.UNSIGNED_SHORT, 0, copies);
    };
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.frame);
    gl.viewport(0, 0, this.shadow.w, this.shadow.h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    dress(this.shades);
    draw(this.petalSheets, BLADES);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rough.frame);
    gl.viewport(0, 0, this.rough.w, this.rough.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    dress(this.petals);
    seat(gl, this.petals, "uShadow", 0, this.shadow.depth);
    gl.uniform1f(this.petals.at("uFill"), pose.fill);
    gl.uniform1fv(this.petals.at("uHeed"), pose.heed);
    gl.uniform1f(this.petals.at("uAny"), Math.max(...pose.heed));
    draw(this.petalSheets, BLADES);
    dress(this.greens);
    gl.uniform3fv(this.greens.at("uStem"), stemOf(turn));
    gl.uniform3f(this.greens.at("uFoot"), -pose.foot, 0.42 - pose.foot, 1 - pose.grown * 1.2);
    draw(this.greenSheets, GREENS);

    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.whole);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.light.frame);
    gl.viewport(0, 0, this.light.w, this.light.h);
    gl.useProgram(this.develop.handle);
    seat(gl, this.develop, "uPaint", 0, this.rough.colors[0]);
    seat(gl, this.develop, "uDepth", 1, this.rough.depth);
    gl.uniform2f(this.develop.at("uSize"), this.light.w, this.light.h);
    gl.uniform2f(this.develop.at("uRange"), NEAR, FAR);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
