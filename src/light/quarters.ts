// The finest writing. A square of the page is cut in four, and each quarter can hold one
// digit of the character's own number: 请 is 8bf7. From where one usually stands the
// rose is made of these, the way a machine keeps a sentence. Before anything is written,
// every quarter looks at the painting: how much light is there, does a petal end in it,
// which way does the petal grow, and whose is it? What is then written is decided in ink.ts.
import { LEAF, STEM, TALL } from "./rose/paint";

/** One pixel for every quarter square under the rose: its light · the edge that crosses
    it · which way the petal grows here, and whose it is · which petal, and where on it. */
export const FINE_FS = `layout(location = 0) out vec4 oLight; layout(location = 1) out vec4 oEdge; layout(location = 2) out vec4 oWay; layout(location = 3) out vec4 oSpot;
uniform vec2 uGrid; uniform vec2 uCell; uniform vec4 uRose; uniform vec2 uRange;
uniform sampler2D uPaint; uniform sampler2D uWho; uniform sampler2D uWay; uniform sampler2D uDepth;
float far(vec2 at) { float z = texture(uDepth, at).r; return uRange.x * uRange.y / (uRange.y - z * (uRange.y - uRange.x)); }
void main() {
  // the middle of the quarter, counted from the top
  vec2 mid = vec2(gl_FragCoord.x, uGrid.y - gl_FragCoord.y) * uCell;
  vec2 at = (mid - uRose.xy) / uRose.z;
  if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > ${TALL.toFixed(4)}) discard;
  vec2 span = uCell / uRose.z / vec2(1.0, ${TALL.toFixed(4)});
  vec2 home = vec2(at.x, 1.0 - at.y / ${TALL.toFixed(4)});
  const int N = 6;
  float d[36]; vec2 w[36]; vec3 c[36]; vec2 p[36];
  float near = 1.0e3, most = 0.0; vec2 first = vec2(0.0);
  vec3 sum = vec3(0.0); float inside = 0.0;
  for (int j = 0; j < N; j += 1) for (int i = 0; i < N; i += 1) {
    int k = j * N + i;
    p[k] = (vec2(float(i), float(j)) + 0.5) / float(N) - 0.5;
    vec2 uv = home + vec2(p[k].x, -p[k].y) * 1.15 * span;
    d[k] = far(uv);
    w[k] = texture(uWho, uv).rg;
    vec4 light = texture(uPaint, uv);
    c[k] = light.rgb;
    sum += light.rgb; inside += light.a;
    if (d[k] < near) { near = d[k]; first = w[k]; }
    most = max(most, d[k]);
  }
  if (inside < 1.5) discard;
  vec4 way = texture(uWay, home);
  oLight = vec4(sum / 36.0, inside / 36.0);
  vec4 who = texture(uWho, home);
  oWay = vec4(way.r, who.r, way.gb);
  oSpot = vec4(who.gba, 1.0);
  oEdge = vec4(0.0);

  // a petal that only slopes away changes a little everywhere; an edge changes all at once
  float jump = 0.0;
  for (int j = 0; j < N; j += 1) for (int i = 0; i < N; i += 1) {
    int k = j * N + i;
    if (i > 0) jump = max(jump, abs(d[k] - d[k - 1]));
    if (j > 0) jump = max(jump, abs(d[k] - d[k - N]));
  }
  if (jump < 0.014 || jump < 0.42 * (most - near)) return;

  // which way does the edge run, and where does it cross?
  float others = 0.0;
  for (int k = 0; k < 36; k += 1) others += step(0.002, abs(w[k].y - first.y));
  float m[36];
  float mine = 0.0, best = 0.0; vec2 front = vec2(0.0), back = vec2(0.0); vec3 lip = vec3(0.0);
  for (int k = 0; k < 36; k += 1) {
    m[k] = others > 0.5 ? step(abs(w[k].y - first.y), 0.002) : step(d[k], near + 0.55 * jump);
    mine += m[k]; front += m[k] * p[k]; back += (1.0 - m[k]) * p[k];
    float l = max(c[k].r, max(c[k].g, c[k].b)) * m[k];
    if (l > best) { best = l; lip = c[k]; }
  }
  if (mine < 2.0 || mine > 34.0) return;
  vec2 size = uCell * 1.15;
  vec2 n = normalize((back / (36.0 - mine) - front / mine) / size);
  float a = -1.0e3, b = 1.0e3;
  for (int k = 0; k < 36; k += 1) {
    float on = dot(p[k] * size, n);
    if (m[k] > 0.5) a = max(a, on); else b = min(b, on);
  }
  // where one straight stroke cannot follow it, it is better not drawn
  float follows = 1.0 - smoothstep(0.28, 0.60, (a - b) / uCell.x);
  if (follows < 0.2) return;
  // how bright · which way it faces · how far from the middle · how sharp a step it is
  oEdge = vec4(best, atan(n.y, n.x) / 6.2831853 + 0.5, clamp(0.25 * (a + b) / uCell.y + 0.5, 0.0, 1.0), follows * (0.25 + 0.75 * smoothstep(0.014, 0.07, jump)));
  oLight.rgb = lip;
  oSpot.r = first.y;
}`;

/** The whole squares only need to know whose they are, and how much light they have. */
export const SQUARES_FS = `layout(location = 0) out vec4 oLight; layout(location = 1) out vec4 oEdge;
uniform sampler2D uFineLight; uniform sampler2D uFineWay;
float whose(ivec2 at) { return texelFetch(uFineWay, clamp(at, ivec2(0), textureSize(uFineWay, 0) - 1), 0).g; }
/** how much of a whole square the stem fills */
float stemIn(int square, int y) {
  float n = 0.0;
  for (int i = 0; i < 4; i += 1) n += step(abs(whose(ivec2(square * 2 + i % 2, y + i / 2)) * 255.0 - ${STEM}.0), 0.5);
  return n;
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) * ivec2(1, 2);
  vec4 a = texelFetch(uFineLight, at, 0), b = texelFetch(uFineLight, at + ivec2(0, 1), 0);
  oEdge = vec4(0.0);
  // the stem is narrower than a character: it is given the one square it fills most
  int square = at.x / 2;
  float here = stemIn(square, at.y), left = stemIn(square - 1, at.y), right = stemIn(square + 1, at.y);
  if (here > 0.0 && here >= left && here > right) { oLight = vec4(0.5 * (a.rgb + b.rgb), ${STEM}.0 / 255.0); return; }
  if (a.a + b.a < 0.1) discard;
  float w = a.a > b.a ? whose(at) : whose(at + ivec2(0, 1));
  oLight = vec4(0.5 * (a.rgb + b.rgb), here > 0.0 ? ${LEAF}.0 / 255.0 : w);
}`;
