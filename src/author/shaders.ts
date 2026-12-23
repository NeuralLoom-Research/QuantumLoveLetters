// Everything the moon does. One rule runs through all of it: to know whether a place in
// the room is lit, follow the light back to the window and look at the glass there.
import { CLOTH, SWAY } from "./air";
import { WINDOW } from "./letter";
import { FINGER, PAD, REACH, TRACE } from "./trace";

const f = (n: number) => (Number.isInteger(n) ? `${n}.` : `${n}`);
const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

/** A sheet over the whole picture; p5 only has to hand over its four corners. */
export const COVER = `${HEAD}
in vec3 aPosition;
out vec2 vAt;
void main() { vAt = aPosition.xy; gl_Position = vec4(aPosition.xy, 0., 1.); }`;

const CHANCE = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), k = fract(p); k = k * k * (3. - 2. * k);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), k.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), k.x), k.y);
}
float cloud(vec2 p) { return noise(p) * .53 + noise(p * 2.07 + 17.) * .28 + noise(p * 4.3 + 5.) * .19; }
`;

/** Where things stand, and how to find the light that reaches them. */
const LIGHT = `
uniform sampler2D uSoft;    // the glass out of focus: 4, 10 and 28 mm, and as it is
uniform vec4 uSill;         // the window in the room: left, bottom, width, height
uniform vec3 uMoon;         // the way its light travels
const float PAD = ${f(PAD)};
vec2 onGlass(vec2 q) { return (q - uSill.xy + PAD) / (uSill.zw + 2. * PAD); }
// the further the light has come from the glass, the softer its edges
float through(vec2 uv, float way) {
  if (min(uv.x, uv.y) < 0. || max(uv.x, uv.y) > 1.) return 0.;
  vec4 k = textureLod(uSoft, uv, 0.);
  float blur = .0012 + way * .0021;
  return blur < .004 ? mix(k.a, k.r, blur / .004) : blur < .010 ? mix(k.r, k.g, (blur - .004) / .006) : mix(k.g, k.b, min((blur - .010) / .018, 1.));
}
float moonlight(vec3 p) { float way = p.z / uMoon.z; return p.z < 0. ? 0. : through(onGlass(p.xy - uMoon.xy * way), way); }
`;

const CLOTHES = `
uniform sampler2D uCloth;   // how the air has moved the dust
uniform vec4 uFloor;        // where the dust lies: x, z, width, depth
vec3 carried(vec2 at) {
  vec2 grid = vec2(${f(CLOTH.cols)}, ${f(CLOTH.rows)});
  vec2 uv = (clamp((at - uFloor.xy) / uFloor.zw, 0., 1.) * (grid - 1.) + .5) / vec2(grid.x * 2., grid.y);
  vec4 a = textureLod(uCloth, uv, 0.), b = textureLod(uCloth, uv + vec2(.5, 0.), 0.);
  vec3 s = (vec3(a.r, a.b, b.r) * 256. + vec3(a.g, a.a, b.g)) * 255. / 65535.;
  return (s * 2. - 1.) * ${f(SWAY)};
}
`;

/** How many pulls of the finger are wiped into the page at one go. */
export const BATCH = 48;

/** One short pull of the finger, as a patch of glass around it. */
export const PULL = `${HEAD}
in vec3 aPosition;
uniform vec4 uBits[${BATCH}];
uniform float uThin[${BATCH}];
out vec2 vP;
flat out vec4 vBit;
flat out float vThin;
void main() {
  vBit = uBits[gl_InstanceID];
  vThin = uThin[gl_InstanceID];
  vP = mix(min(vBit.xy, vBit.zw) - ${f(REACH)}, max(vBit.xy, vBit.zw) + ${f(REACH)}, aPosition.xy + .5);
  gl_Position = vec4((vP + ${f(PAD)}) / vec2(${f(WINDOW.width + 2 * PAD)}, ${f(WINDOW.height + 2 * PAD)}) * 2. - 1., 0., 1.);
}`;

/** What is kept is how near the finger has come to each spot so far. */
export const WIPE = `${HEAD}
in vec2 vP;
flat in vec4 vBit;
flat in float vThin;
out vec4 o;
void main() {
  vec2 ab = vBit.zw - vBit.xy, p = vP - vBit.xy;
  float d = length(p - ab * clamp(dot(p, ab) / max(dot(ab, ab), 1e-9), 0., 1.)) + vThin;
  o = vec4(max(0., 1. - d / ${f(REACH)}));
}`;

/** The glass: mist, and what a finger has written in it. Out: how much light gets
    through, how clear it is, the bead of water round each stroke, and glass or wood. */
export const GLASS = `${HEAD}${CHANCE}
in vec2 vAt;
out vec4 o;
uniform sampler2D uTrace, uBefore;
uniform vec2 uShut;       // how far the mist has closed over this page, and the one before
uniform float uClear;     // how far it has gone altogether
uniform float uBreath;
const vec2 SIZE = vec2(${f(WINDOW.width)}, ${f(WINDOW.height)});

vec2 written(sampler2D page, vec2 uv, float shut, float chance) {
  float d = (1. - texture(page, uv).r) * ${f(REACH)};
  // the mist comes back from the edges of a stroke, here sooner and there later
  float over = clamp(shut * 1.6 - chance * .6, 0., 1.);
  float half_ = ${f(FINGER)} * (1. - over) - .0022 * over;
  float bead = (1. - over) * exp(-pow((d - half_ - .0016) / .0016, 2.));
  return vec2(smoothstep(half_ + .0022, half_ - .0018, d), bead);
}

float glazed(vec2 p) {
  vec2 e = min(p, SIZE - p);
  float across = min(e.x, abs(p.x - SIZE.x * .5) - ${f(WINDOW.stile / 2)});
  float pane = (SIZE.y - ${f(2 * WINDOW.bar)}) / 3.;
  float up = min(e.y, min(abs(p.y - pane - ${f(WINDOW.bar / 2)}), abs(p.y - 2. * pane - ${f(1.5 * WINDOW.bar)})) - ${f(WINDOW.bar / 2)});
  return min(across, up);
}

void main() {
  vec2 uv = vAt * .5 + .5;
  vec2 p = uv * (SIZE + ${f(2 * PAD)}) - ${f(PAD)};
  float chance = cloud(p * 13.);
  vec2 now = written(uTrace, uv, uShut.x, chance), before = written(uBefore, uv, uShut.y, chance);
  float inside = glazed(p);
  float wood = smoothstep(-.0012, .0016, inside);
  // it lies thicker along the wood and in the corners, and thins from the middle out
  float thick = cloud(p * vec2(4.6, 3.4) + 3.) * .7 + chance * .3;
  float mist = (.058 + .05 * (1. - thick)) * uBreath * mix(.62, 1., smoothstep(0., .07, inside));
  float gone = smoothstep(0., .22, uClear * 1.42 - thick * .5 - length((uv - vec2(.5, .56)) * vec2(.8, 1.)) * .55);
  float clear = max(max(now.x, before.x), gone);
  o = vec4(mix(mist, .93, clear) * wood, clear, max(now.y, before.y) * (1. - gone), wood);
}`;

/** The same glass seen out of focus three ways, one direction at a time. */
export const SOFTEN = `${HEAD}
in vec2 vAt;
out vec4 o;
uniform sampler2D uFrom;
uniform vec2 uAlong;
uniform float uFirst;
const vec3 BLUR = vec3(.004, .010, .028) * ${f(TRACE.width / (WINDOW.width + 2 * PAD))};
void main() {
  vec2 uv = vAt * .5 + .5;
  vec3 sum = vec3(0.), all = vec3(0.);
  for (int i = -20; i <= 20; i++) {
    float x = float(i);
    vec3 w = exp(-.5 * x * x / (BLUR * BLUR));
    vec4 k = texture(uFrom, uv + uAlong * x);
    sum += w * (uFirst > .5 ? k.rrr : k.rgb);
    all += w;
  }
  vec4 here = texture(uFrom, uv);
  o = vec4(sum / all, uFirst > .5 ? here.r : here.a);
}`;

/** How a place in the picture looks out into the room. */
const LOOK = `
uniform vec3 uEye, uRight, uUp, uAhead;   // right and up carry the width of the view
vec3 looking(vec2 at) { return normalize(uAhead + at.x * uRight + at.y * uUp); }
const vec3 ROOM = vec3(2.95, 3.4, .17);   // half its width, its height, how thick the wall is
`;

/** Wood, plaster and glass. */
export const ROOM = `${HEAD}${CHANCE}${LIGHT}${LOOK}
in vec2 vAt;
out vec4 o;
uniform sampler2D uGlass;
const vec3 MOON = vec3(.80, .89, 1.);
const vec3 HAZY = vec3(.66, .76, .88);
const vec4 HOLE = vec4(.075, .055, .075, .15);   // how much wider the opening is than the glass: left, top, right, bottom

// what the lit floor gives back to the room
vec3 given(vec3 p, vec3 n) {
  float sum = 0.;
  for (int j = 0; j < 6; j++) {
    float y = (float(j) + .5) / 6.;
    vec2 q = uSill.xy + vec2(.5, y) * uSill.zw;
    float way = -q.y / uMoon.y;
    vec3 d = vec3(q + uMoon.xy * way, uMoon.z * way) - p;
    float r2 = dot(d, d) + .06;
    float shed = (textureLod(uSoft, onGlass(uSill.xy + vec2(.27, y) * uSill.zw), 0.).b + textureLod(uSoft, onGlass(uSill.xy + vec2(.73, y) * uSill.zw), 0.).b) * .5;
    sum += shed * max(dot(n, d), 0.) * max(-d.y, 0.) / (r2 * r2);
  }
  return sum * .150 * vec3(1., .93, .84);
}
// what the misted panes give off by themselves
vec3 seeped(vec3 p, vec3 n) {
  float sum = 0.;
  for (int j = 0; j < 4; j++) {
    vec3 d = vec3(uSill.xy + vec2(.5, (float(j) + .5) / 4.) * uSill.zw, 0.) - p;
    float r2 = dot(d, d) + .05;
    sum += max(dot(n, d), 0.) * max(-d.z, 0.) / (r2 * r2);
  }
  return sum * .062 * HAZY;
}

float stars(vec3 d) {
  vec2 q = d.xy / -d.z * 90.;
  vec2 i = floor(q), k = fract(q) - .5;
  float h = hash(i);
  vec2 off = (vec2(hash(i + 7.1), hash(i + 3.7)) - .5) * .7;
  return step(.84, h) * smoothstep(.10, .02, length(k - off)) * (.25 + pow((h - .84) * 6.25, 3.));
}

vec3 window(vec2 q, vec3 d) {
  vec4 g = texture(uGlass, onGlass(q));
  vec2 p = (q - uSill.xy) / uSill.zw;
  // mist takes the moon in and glows with it, more towards the side it stands on
  float high = .55 + .75 * p.y - .28 * (p.x - .5) * sign(uMoon.x);
  float fine = .84 + .32 * cloud(q * 31.) - .10 * noise(q * 170.);
  vec3 mist = HAZY * .175 * high * fine;
  vec3 night = vec3(.0052, .0068, .0100) + stars(d) * vec3(.42, .46, .52);
  vec3 col = mix(mist, night, g.g) + HAZY * .20 * g.b * high;
  vec3 wood = vec3(.0085, .0090, .0100) + HAZY * .010 * p.y;
  return mix(wood, col, g.a);
}

vec3 boards(vec3 p) {
  float wide = .152;
  float i = floor(p.x / wide), x = fract(p.x / wide);
  float seam = min(x, 1. - x) * wide;
  float px = fwidth(p.x) + 1e-4;
  float own = hash(vec2(i, 3.));
  float end = abs(fract(p.z / 2.3 + own * 7.) - .5) * 2.3;
  float vein = cloud(vec2(p.x * 52. + own * 90., p.z * 2.1 + own * 40.));
  float wave = noise(vec2(p.x * 13. + own * 20., p.z * .8 + own * 9.));
  float tone = (.72 + .5 * own) * (.70 + .5 * vein) * (.8 + .4 * wave);
  float gap = 1. - .82 * clamp(.0030 / px, 0., 1.) * smoothstep(.0034 + px, .0, seam);
  gap *= 1. - .7 * clamp(.0025 / px, 0., 1.) * smoothstep(.003 + px, .0, 1.15 - end);
  return vec3(.128, .100, .080) * tone * gap;
}

void main() {
  vec3 d = looking(vAt);
  vec3 col = vec3(0.);
  float down = d.y < 0. ? -uEye.y / d.y : 1e4;
  float back = d.z < 0. ? (ROOM.z - uEye.z) / d.z : 1e4;
  float side = (sign(d.x) * ROOM.x - uEye.x) / d.x;
  if (back < down && back < side) {
    vec3 p = uEye + d * back;
    vec4 open = vec4(uSill.xy - HOLE.xw, uSill.xy + uSill.zw + HOLE.zy);
    if (p.x > open.x && p.x < open.z && p.y > open.y && p.y < open.w) {
      // into the thickness of the wall, as far as the glass
      vec3 q = uEye + d * (-uEye.z / d.z);
      if (q.x > open.x && q.x < open.z && q.y > open.y && q.y < open.w) col = window(q.xy, d);
      else {
        vec2 to = vec2(((d.x > 0. ? open.z : open.x) - uEye.x) / d.x, ((d.y > 0. ? open.w : open.y) - uEye.y) / d.y);
        float t = min(to.x, to.y);
        vec3 r = uEye + d * t;
        vec3 n = to.x < to.y ? vec3(-sign(d.x), 0., 0.) : vec3(0., -sign(d.y), 0.);
        col = vec3(.36, .35, .34) * (seeped(r, n) * 1.5 + given(r, n) * .8 + .0010);
      }
    } else {
      float skirting = smoothstep(.165, .160, p.y);
      float rough = .9 + .2 * cloud(p.xy * 5.) - .05 * noise(p.xy * 90.);
      // a flat moulding round the opening
      vec2 far = max(open.xy - p.xy, p.xy - open.zw);
      float rim = max(far.x, far.y);
      float edge = smoothstep(.006, .0, abs(rim - .075)) * .5 + smoothstep(.005, .0, abs(rim - .012)) * .35;
      col = vec3(.33, .32, .315) * rough * (seeped(p, vec3(0, 0, 1)) + given(p, vec3(0, 0, 1)) + .0011) * (1. - .35 * skirting) * (1. - .55 * edge);
      col *= 1. - .5 * smoothstep(.006, .0, abs(p.y - .163));
    }
  } else if (down < side) {
    vec3 p = uEye + d * down;
    vec3 wood = boards(p);
    float lit = moonlight(p);
    col = wood * (lit * -uMoon.y * 2.1 * MOON + seeped(p, vec3(0, 1, 0)) * 1.2 + .0016);
    // old varnish: the window stands in it, upside down and almost gone
    vec3 r = vec3(d.x, -d.y, d.z);
    float t = (0. - p.z) / r.z;
    if (r.z < 0.) {
      vec2 q = (p + r * t).xy - uSill.xy;
      float soft = .05 + .11 * t;
      vec2 s = smoothstep(vec2(-soft), vec2(soft), q) * smoothstep(vec2(-soft), vec2(soft), uSill.zw - q);
      float sheen = .03 + .5 * pow(1. - r.y, 5.);
      col += HAZY * .13 * s.x * s.y * sheen * (wood.r / .1);
    }
  } else {
    vec3 p = uEye + d * side;
    vec3 n = vec3(-sign(d.x), 0., 0.);
    float rough = .9 + .2 * cloud(p.zy * 5.);
    col = vec3(.33, .32, .315) * rough * (seeped(p, n) + given(p, n) + .0007) * (p.y < .163 ? .65 : 1.);
  }
  o = vec4(max(col, 0.), 1.);
}`;

/** The light itself, as far as there is anything in the air to show it. */
export const BEAMS = `${HEAD}${CHANCE}${LIGHT}${CLOTHES}${LOOK}
in vec2 vAt;
out vec4 o;
uniform float uTime;
uniform vec2 uHang;       // what always hangs in the air, and what has just been raised
void main() {
  vec3 d = looking(vAt);
  float end = d.y < 0. ? -uEye.y / d.y : 1e3;
  end = min(end, d.z < 0. ? -uEye.z / d.z : 1e3);
  // along one look the light comes through the glass along one straight line
  vec2 at = uEye.xy - uMoon.xy * uEye.z / uMoon.z - uSill.xy;
  vec2 go = d.xy - uMoon.xy * d.z / uMoon.z;
  vec2 a = -at / go, b = (uSill.zw - at) / go;
  vec2 lo = min(a, b), hi = max(a, b);
  float from = max(max(lo.x, lo.y), 0.), to = min(min(hi.x, hi.y), end);
  float sum = 0.;
  if (to > from) {
    const int N = 48;
    float s = (to - from) / float(N), t = from + s * hash(gl_FragCoord.xy + fract(uTime * 7.13) * 311.);
    for (int i = 0; i < N; i++, t += s) {
      vec3 p = uEye + d * t;
      float lit = through((at + go * t + PAD) / (uSill.zw + 2. * PAD), p.z / uMoon.z);
      vec3 c = carried(p.xz);
      float raised = smoothstep(0., .10, c.y) * exp(-p.y / (.10 + c.y * 1.15));
      float wisp = .55 + .9 * cloud(p.xz * 2.6 + vec2(p.y * 2.2 - uTime * .05, uTime * .037));
      sum += (max(lit - .10, 0.) * 1.5 + min(lit, .10) * .55) * (uHang.x + uHang.y * raised) * wisp;
    }
    sum *= s;
  }
  // dust throws most of its light onwards, so it is brightest looking into the moon
  float on = dot(d, -uMoon);
  float phase = .55 + 1.5 * pow(max(on, 0.), 3.);
  o = vec4(vec3(.76, .87, 1.) * sum * phase, 1.);
}`;

/** One character of dust. */
export const DUST = `${HEAD}${LIGHT}${CLOTHES}
in vec3 aPosition;
out vec2 vUv;
flat out vec3 vShine;
uniform sampler2D uGrains;
uniform vec3 uEye, uRight, uUp, uAhead;
uniform vec2 uType;       // size of the letters, and from line to line
uniform vec4 uSigns;      // how many signs in a row of their picture, texels in a sign, of the picture
uniform float uSide, uTime, uTall;
uniform vec3 uTones[7];
vec4 four(uint n) {
  uvec4 v = uvec4(n, n ^ 0x9e3779b9u, n * 0x85ebca6bu, n + 0xc2b2ae35u);
  v = v * 1664525u + 1013904223u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v ^= v >> 16u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return vec4(v >> 8u) / 16777216.;
}
void main() {
  int i = gl_InstanceID * 2, side = int(uSide);
  vec4 a = texelFetch(uGrains, ivec2(i % side, i / side), 0) * 255., b = texelFetch(uGrains, ivec2(i % side + 1, i / side), 0) * 255.;
  vec4 r = four(uint(gl_InstanceID)), q = four(uint(gl_InstanceID) + 700001u);
  float em = uType.x;
  vec2 home = uFloor.xy + vec2((b.r + b.g * 256. + (a.a > 200. ? 1. : .5)) * .5 * em, (b.b + b.a * 256. + .5) * uType.y);
  // from afar it lies the way dust lies; as one comes closer, the lines are straight
  float away = smoothstep(.75, 2.3, dot(vec3(home.x, 0., home.y) - uEye, uAhead));
  home += (r.xy - .5) * em * mix(vec2(.14, .20), vec2(.36, .62), away);

  vec3 c = carried(home);
  // most of it barely leaves the floor; a little goes high
  float light = .05 + 2.3 * pow(q.x, 2.6);
  float high = c.y * light;
  vec3 p = vec3(home.x, .001, home.y) + vec3(c.x * (.45 + .9 * q.y), high, c.z * (.45 + .9 * q.z));
  vec3 turn = vec3(home * 3.1, uTime * .42) + r.zwx * 2.4;
  float sway = min(high, .55) * .34;
  p += sway * vec3(sin(turn.x + turn.z) + .5 * sin(turn.y * 2.3 - turn.z * 1.7), .55 * sin(turn.y * 1.3 + turn.z * 1.2), cos(turn.y - turn.z * .9) + .5 * cos(turn.x * 2.1 + turn.z * 1.4));
  // and a few never come down
  float adrift = step(.986, r.w);
  if (adrift > .5) {
    float t = uTime * (.5 + q.w);
    p = vec3(home.x + .25 * sin(t * .11 + r.x * 40.), .06 + 2.2 * q.x * q.x + .10 * sin(t * .17 + r.y * 40.), home.y + .25 * cos(t * .09 + r.z * 40.)) + vec3(c.x, c.y * .4, c.z);
    high = 1.;
  }
  p.y = max(p.y, .001);

  float lit = moonlight(p);
  vec3 v = p - uEye;
  float deep = dot(v, uAhead);
  if (lit < .004 || deep < .06) { gl_Position = vec4(2., 2., 2., 1.); vUv = vec2(0.); vShine = vec3(0.); return; }

  // lying down, facing up, its head away from us; in the air it turns over and over
  float up = smoothstep(.004, .09, high);
  float spin = (uTime * (.5 + 1.6 * r.x) * (r.y < .5 ? -1. : 1.) + r.z * 6.283) * up + (q.w - .5) * mix(.14, .5, away);
  float flip = (uTime * (.4 + 1.3 * q.y) + r.w * 6.283) * up;
  vec3 X = vec3(cos(spin), 0., sin(spin)), Z = vec3(sin(spin), 0., -cos(spin));
  vec3 Y = Z * cos(flip) + vec3(0., 1., 0.) * sin(flip);
  vec3 n = cross(X, Y);
  float facing = abs(dot(n, uMoon));
  float shine = mix(-uMoon.y, .22 + 1.25 * facing * facing, up);

  // what is smaller than a pixel is drawn as large as one, and fainter
  float px = deep / uTall;
  float size = em * 1.04;
  float fine = max(size, px * 1.7);
  shine *= (size / fine) * (size / fine);
  vec3 at = v + (X * aPosition.x + Y * aPosition.y) * fine;
  float z = dot(at, uAhead);
  gl_Position = vec4(dot(at, uRight) / dot(uRight, uRight), dot(at, uUp) / dot(uUp, uUp), 0., max(z, .02));

  float sign_ = a.r + a.g * 256.;
  vec2 cell = vec2(mod(sign_, uSigns.x), floor(sign_ / uSigns.x));
  vUv = (cell + vec2(.5 + aPosition.x * .96, .5 - aPosition.y * .96)) * uSigns.y / uSigns.zw;
  // a few keep the colour of the one who wrote them
  vec3 tone = mix(vec3(1., .935, .85), uTones[int(a.b)] * 1.25, step(q.z, .17) * .85);
  vShine = tone * lit * shine * mix(1., .5 + .95 * q.y, .8 * away);
}`;

export const SIGN = `${HEAD}
in vec2 vUv;
flat in vec3 vShine;
out vec4 o;
uniform sampler2D uAtlas;
void main() { o = vec4(vShine * texture(uAtlas, vUv, -.7).r * 2.5, 0.); }`;

/** Onto the screen: a soft shoulder, dark corners, and enough grain that the dark does not band. */
export const FINISH = `${HEAD}${CHANCE}
in vec2 vAt;
out vec4 o;
uniform sampler2D uScene, uBeams;
uniform float uTime, uGain;
void main() {
  vec2 uv = vAt * .5 + .5;
  vec2 px = 1.35 / vec2(textureSize(uBeams, 0));
  vec3 air = texture(uBeams, uv).rgb * .25;
  for (int i = 0; i < 4; i++) {
    float a = float(i) * 1.5708;
    air += (texture(uBeams, uv + vec2(cos(a), sin(a)) * px).rgb * .125 + texture(uBeams, uv + vec2(cos(a + .7854), sin(a + .7854)) * px * 1.5).rgb * .0625);
  }
  vec3 c = texture(uScene, uv).rgb + air;
  c *= uGain;
  c *= 1. - .34 * smoothstep(.55, 1.45, length(vAt * vec2(.9, .82)));
  c = 1. - exp(-c * 2.3);
  // dark is warm here, light is not
  c = pow(c, vec3(.80, .815, .83));
  c = mix(c, c * c * (3. - 2. * c), .16);
  float n = hash(gl_FragCoord.xy + fract(uTime) * 61.) + hash(gl_FragCoord.yx + fract(uTime * 1.7) * 37.) - 1.;
  c += n * (.010 * (1. - c) + .004);
  o = vec4(max(c, 0.) + vec3(.0165, .0135, .0160), 1.);
}`;
