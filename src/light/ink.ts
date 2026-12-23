// Ink. The rose is drawn the way a flower is drawn in fine brushwork: first the line,
// then a wash that starts at the lip and thins out towards the middle of the petal,
// and between line and wash, and between one petal and the next, a narrow place left
// dry. What is not written is as much the petal as what is.
//
// The wash is their words, as digits (see quarters.ts). Light decides how much of one
// there is: a full digit, a small one, one thin line the way the petal grows, a point,
// and in the dark nothing.
import { DIGIT, PAGE_WIDTH } from "./type";

/** One pixel for every quarter square: the colour of its mark, and how much of it there
    is · which way it runs · and, for a line, how far from the middle, and whether there
    is a second one beside it; for a wash, whose words it is written in. */
export const INK_FS = `layout(location = 0) out vec4 oMark; layout(location = 1) out vec4 oPen;
uniform sampler2D uFineLight; uniform sampler2D uFineEdge; uniform sampler2D uFineWay; uniform sampler2D uFineSpot; uniform vec2 uCell;
const float TAU = 6.2831853;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec4 edgeAt(ivec2 p) { return texelFetch(uFineEdge, clamp(p, ivec2(0), textureSize(uFineEdge, 0) - 1), 0); }
vec2 facing(vec4 edge) { float a = (edge.g - 0.5) * TAU; return vec2(cos(a), sin(a)); }

/** Does the line go on, to one side of this quarter and to the other? And with what lies
    on either side taken into account, which way does it face? */
vec2 goesOn(ivec2 at, inout vec2 n) {
  vec2 along = vec2(-n.y, n.x), more = vec2(0.0), sum = n;
  for (int j = -1; j <= 1; j += 1) for (int i = -1; i <= 1; i += 1) {
    if (i == 0 && j == 0) continue;
    vec4 e = edgeAt(at + ivec2(i, -j));
    vec2 m = facing(e);
    float like = dot(m, n), lies = dot(normalize(vec2(float(i), float(j)) * uCell), along);
    if (e.a < 0.1 || abs(like) < 0.55 || abs(lies) < 0.55) continue;
    more = max(more, vec2(step(lies, 0.0), step(0.0, lies)));
    sum += 0.8 * sign(like) * m;
  }
  n = normalize(sum);
  return more;
}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 light = texelFetch(uFineLight, at, 0);
  if (light.a < 0.03) discard;
  vec4 edge = texelFetch(uFineEdge, at, 0), way = texelFetch(uFineWay, at, 0), spot = texelFetch(uFineSpot, at, 0);
  float level = max(light.r, max(light.g, light.b));

  if (edge.a > 0.1) {
    // a stroke that nothing continues is a slip of the pen; the last of a line is lighter
    vec2 n = facing(edge);
    vec2 more = goesOn(at, n);
    float ends = more.x + more.y;
    if (ends > 0.5) {
      float press = smoothstep(0.05, 0.85, level) * mix(0.45, 1.0, ends - 1.0) * edge.a;
      oMark = vec4(light.rgb, max(press, 0.02));
      oPen = vec4(atan(n.y, n.x) / TAU + 0.5, edge.b, 1.0, smoothstep(0.74, 0.92, level) * step(1.5, ends));
      return;
    }
  }

  // the narrow dry place: a little of it inside the line, more of it behind, and wider
  float dry = 0.0;
  for (int k = 0; k < 8; k += 1) {
    int far = 1 + k / 4, side = k % 4;
    ivec2 p = at + far * ivec2(side == 0 ? 1 : side == 1 ? -1 : 0, side == 2 ? 1 : side == 3 ? -1 : 0);
    if (edgeAt(p).a < 0.1) continue;
    bool same = abs(texelFetch(uFineSpot, clamp(p, ivec2(0), textureSize(uFineSpot, 0) - 1), 0).r - spot.r) < 0.002;
    dry = max(dry, far == 1 ? (same ? 0.45 : 1.0) : (same ? 0.0 : 0.55));
  }

  // the weave: in half light only every other thread is written, then one in four
  float a = clamp((level - 0.08) * 1.75, 0.0, 1.0);
  ivec2 c = ivec2(at.x, textureSize(uFineLight, 0).y - 1 - at.y) & 1;
  float later = c.x == c.y ? (c.x == 0 ? 0.0 : 0.25) : (c.x == 1 ? 0.5 : 0.75);
  a -= 0.90 * later * (1.0 - a);
  oMark = vec4(light.rgb, clamp(a, 0.0, 1.0) * (1.0 - dry));
  oPen = vec4(way.r, way.g, 0.0, 0.0);
}`;

/** What the marks give off, to be softened into a glow: a wash more than a line, and a
    dry place nothing. */
export const GIVES_FS = `in vec2 vAt; out vec4 o;
uniform sampler2D uMarks; uniform sampler2D uPens;
void main() {
  vec4 m = texture(uMarks, vAt);
  o = vec4(m.rgb * sqrt(m.a) * (texture(uPens, vAt).z > 0.5 ? 0.78 : 1.0), 1.0);
}`;

/** In the last shader: the light of the mark at this pixel. `gone` is how far the word of
    this square has come loose. */
export const PEN = `
uniform sampler2D uMarks; uniform sampler2D uPens;
uniform sampler2D uDigits; uniform usampler2D uCodes; uniform float uPen;

/** how much ink there is \`sd\` pixels inside a stroke */
float inkIn(float sd) { return clamp(sd + 0.5, 0.0, 1.0); }

/** One stroke of a line, from side to side of its quarter; it stops just short of the next one. */
float strokeIn(vec2 o, vec2 cell, vec2 n, float from, float wide) {
  vec2 along = vec2(-n.y, n.x);
  along += step(abs(along), vec2(1.0e-3)) * 1.0e-3;
  vec2 a = (-0.5 * cell - n * from) / along, b = (0.5 * cell - n * from) / along;
  float s0 = max(min(a.x, b.x), min(a.y, b.y)), s1 = min(max(a.x, b.x), max(a.y, b.y));
  float reach = 0.5 * (s1 - s0) - 0.8 * uPen;
  if (reach < 0.0) return 0.0;
  return inkIn(wide - length(vec2(max(abs(dot(o, along) - 0.5 * (s0 + s1)) - reach, 0.0), dot(o, n) - from)));
}

/** One digit of the four a square is kept as, smaller or larger, with a light hand or a full one. */
float digitIn(int n, ivec2 quarter, vec2 o, vec2 cell, float size, float weight) {
  vec2 q = o / (cell * size) + 0.5;
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return 0.0;
  uint code = texelFetch(uCodes, ivec2(n % ${PAGE_WIDTH}, n / ${PAGE_WIDTH}), 0).r;
  int digit = int((code >> uint(12 - 4 * (quarter.y * 2 + quarter.x))) & 15u);
  float depth = texture(uDigits, vec2((float(digit) + clamp(q.x, 0.02, 0.98)) / 16.0, q.y)).r;
  return inkIn((depth - 0.5) * 2.0 * ${DIGIT.reach.toFixed(1)} * cell.x * size / ${DIGIT.w.toFixed(1)} + weight);
}

vec3 markAt(vec2 px, ivec2 fine, vec2 cell, int n, vec3 heat, float gone) {
  ivec2 at = ivec2(fine.x, textureSize(uMarks, 0).y - 1 - fine.y);
  vec4 mark = texelFetch(uMarks, at, 0);
  if (mark.a < 0.004) return vec3(0.0);
  vec4 pen = texelFetch(uPens, at, 0);
  vec2 o = px - (vec2(fine) + 0.5) * cell;
  // a hand held near lights the petal itself
  vec3 c = mark.rgb + heat * 0.42;
  if (pen.z > 0.5) {
    float turn = (pen.x - 0.5) * 6.2831853;
    vec2 facing = vec2(cos(turn), sin(turn));
    float from = (pen.y - 0.5) * 2.0 * cell.y - 0.35 * uPen, wide = uPen * mix(0.20, 0.50, mark.a);
    float ink = strokeIn(o, cell, facing, from, wide);
    // a second stroke needs room beside the first
    if (pen.w > 0.05 && cell.x > 6.5) ink = max(ink, 0.7 * pen.w * strokeIn(o, cell, facing, from - 2.4 * uPen, wide * 0.6));
    return c * c * ink * mix(0.80, 0.68, mark.a) * (1.0 - gone);
  }
  float a = clamp(mark.a + 0.9 * max(heat.r, max(heat.g, heat.b)), 0.0, 1.0);
  if (a < 0.15) return c * c * inkIn(uPen * mix(0.05, 0.50, a / 0.15) - length(o)) * 1.6 * (1.0 - gone);
  float goes = pen.x * 3.14159265;
  if (a < 0.36) {
    float k = (a - 0.15) / 0.21;
    vec2 dir = vec2(cos(goes), -sin(goes));
    float s = max(abs(dot(o, dir)) - cell.y * mix(0.04, 0.36, k), 0.0);
    return c * c * inkIn(uPen * mix(0.26, 0.36, k) - length(vec2(s, o.x * dir.y - o.y * dir.x))) * 1.2 * (1.0 - gone);
  }
  // as a word comes loose its four digits draw together, and come apart again when it is
  // written anew
  float full = (a - 0.36) / 0.64;
  ivec2 quarter = ivec2(fine.x % 2, fine.y % 2);
  o -= (1.0 - 2.0 * vec2(quarter)) * cell * 0.26 * gone;
  return c * c * digitIn(n, quarter, o, cell, mix(0.46, 0.90, full) * (1.0 - 0.45 * gone), uPen * mix(-0.08, 0.10, full)) * mix(1.05, 1.25, full) * (1.0 - gone * gone);
}
`;
