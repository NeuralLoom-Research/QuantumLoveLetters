// Writing: every square of the page looks at how much light falls on it, and shows
// itself that much. Under the rose a square is written in quarters, very finely (see
// quarters.ts and ink.ts); under a picture, or a hand, it is one character. What casts the light is
// never shown, only what it does to the page, and a breath of glow.
import { corners, program, seat, target, texture, WHOLE, type GL, type Program, type Target } from "./gl";
import { GIVES_FS, INK_FS, PEN } from "./ink";
import { FINE_FS, SQUARES_FS } from "./quarters";
import { PETALS } from "./petals";
import { FAR, LEAF, NEAR, STEM, TALL, type RosePainter } from "./rose/paint";
import { INK, PLACE, SHEET_WIDTH, type Passage, type Type } from "./type";

const HASH = "float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }";

/** Two soft widths of glow. */
const SOFTEN_FS = `in vec2 vAt; out vec4 o;
uniform sampler2D uTex; uniform vec2 uStep;
void main() {
  vec4 c = texture(uTex, vAt) * 0.2270;
  c += (texture(uTex, vAt + uStep * 1.3846) + texture(uTex, vAt - uStep * 1.3846)) * 0.3162;
  c += (texture(uTex, vAt + uStep * 3.2308) + texture(uTex, vAt - uStep * 3.2308)) * 0.0703;
  o = c;
}`;

/** A picture develops one character at a time; one pixel here for every half square. Or a sheet of
    source code, with the glow of a screen left on moving down it. */
export const PICTURE = PETALS + 1;
const PICTURE_FS = `layout(location = 0) out vec4 oLight; layout(location = 1) out vec4 oEdge;
${HASH}
uniform vec2 uGrid; uniform vec2 uHalf; uniform vec4 uFrame; uniform sampler2D uImage; uniform float uShown; uniform float uTone; uniform vec4 uScreen; uniform vec2 uPool;
vec3 grade(vec3 c) {
  float l = dot(c, vec3(0.30, 0.55, 0.15));
  c = mix(vec3(l) * vec3(1.02, 1.0, 0.98), c, uTone);
  return smoothstep(0.03, 1.02, c) * 0.92;
}
float level(vec2 uv) { return dot(textureLod(uImage, uv, 1.0).rgb, vec3(0.30, 0.55, 0.15)); }
void main() {
  vec2 mid = vec2(gl_FragCoord.x, uGrid.y - gl_FragCoord.y) * uHalf;
  vec2 at = (mid - uFrame.xy) / uFrame.zw;
  if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) discard;
  float h = hash(floor(vec2(gl_FragCoord.x * 0.5, gl_FragCoord.y)) + 8.3);
  float up = smoothstep(0.62 * h, 0.62 * h + 0.38, uShown);
  if (uScreen.a > 0.0) {
    vec2 off = (at - uPool) * vec2(1.9, 2.7);
    oLight = vec4(uScreen.rgb * exp(-dot(off, off)) * up, ${PICTURE}.0 / 255.0);
    oEdge = vec4(0.0);
    return;
  }
  // the picture has no border: it thins out into the dark
  vec2 rim = smoothstep(0.0, 0.10, at) * smoothstep(0.0, 0.10, 1.0 - at);
  up *= rim.x * rim.y;
  vec2 q = uHalf * 0.25 / uFrame.zw;
  vec3 c = vec3(0.0);
  for (int j = -1; j <= 1; j += 2) for (int i = -1; i <= 1; i += 2) c += texture(uImage, at + q * vec2(float(i), float(j))).rgb;
  oLight = vec4(grade(c * 0.25) * up, ${PICTURE}.0 / 255.0);
  vec2 s = uHalf * vec2(1.0, 0.5) / uFrame.zw;
  float l = level(at - vec2(s.x, 0.0)), r = level(at + vec2(s.x, 0.0)), t = level(at - vec2(0.0, s.y)), b = level(at + vec2(0.0, s.y));
  vec2 g = vec2(r - l, b - t);
  float steep = length(g);
  oEdge = vec4(max(max(l, r), max(t, b)) * up, atan(g.y, g.x) / 6.2831853 + 0.5, 0.5, step(0.30, steep) * step(0.4, up));
}`;

const WRITE_FS = `in vec2 vAt; out vec4 oColor;
${HASH}
${INK}
${PLACE}
uniform vec2 uView;                 // device pixels
uniform sampler2D uSquares; uniform sampler2D uEdges; uniform sampler2D uWarm;
uniform sampler2D uLight; uniform sampler2D uSoft; uniform sampler2D uWide; uniform sampler2D uImage;
uniform vec4 uRose;                 // left, top, size, how much of its light there is
uniform vec4 uFrame; uniform float uShown; uniform float uTone;
uniform ivec2 uPetals[${PETALS}];   // where each petal's words begin, and how many there are
uniform ivec2 uWords;               // the same for the picture
uniform ivec3 uSheet;               // or the square a sheet of source begins at, and whether there is one
uniform ivec2 uPage;                // and for the dark between things
uniform ivec2 uPlea;                // the sentence the stem is made of
uniform sampler2D uAway;            // how empty each square is, while its word is away
uniform float uStill;               // nothing may leave its place: words are read where they stand
uniform float uRows; uniform int uAcross; uniform float uLine; uniform float uTime; uniform float uBand;

const vec3 VOID = vec3(0.0196, 0.0157, 0.0196);

ivec2 cellAt(ivec2 c) { return ivec2(c.x, int(uRows) - 1 - c.y); }

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
${PEN}
/** The words of whoever this place belongs to, and which of them stands on this square. */
int wordAt(int who, ivec2 square) {
  if (who == ${STEM}) return uPlea.x + square.y % uPlea.y;
  return placeOf(who == 0 || who == ${LEAF} ? uPage : who <= ${PETALS} ? uPetals[who - 1] : uWords, who, square, uAcross);
}
/** Far away, all of it together: a river of their words across the dark. */
float river(vec2 at) {
  vec2 p = (at - 0.5 * uView) / uView.y;
  float along = p.x * 0.86 + p.y * 0.50, across = -p.x * 0.50 + p.y * 0.86 + 0.05 * sin(along * 2.1);
  float drift = uTime * 0.0030;
  float cloud = noise(vec2(along * 3.0 + drift, across * 7.0)) * 0.6 + noise(vec2(along * 9.0 + drift * 2.0, across * 17.0 + 4.0)) * 0.4;
  // two banks, and a darker lane between them
  float lane = 1.0 - 0.75 * exp(-pow((across - 0.035 * sin(along * 3.3)) / 0.035, 2.0));
  return exp(-across * across / 0.034) * (0.25 + 0.75 * smoothstep(0.25, 0.75, cloud)) * lane;
}

/** One character of the page, or a pair of letters, lit by a picture, by the dark, or by a
    hand; and how plainly the hand has made it readable. */
vec3 wordOf(vec2 px, ivec2 cell, ivec2 square, vec4 whole, vec3 heat, float open, int who, out float told) {
  told = 0.0;
  // on a petal words do not stay to be read, they come loose (see loose.ts); but what the
  // stem says does not leave
  bool stays = uStill > 0.5 || who == ${STEM};
  if (who != 0 && who != ${PICTURE} && !stays) return vec3(0.0);
  int n = wordAt(who, square);
  vec3 c = who == ${PICTURE} ? whole.rgb * open : vec3(0.0);
  if (who == ${PICTURE} && uSheet.z > 0) {
    ivec2 on = square - uSheet.xy;
    int k = on.y * ${SHEET_WIDTH} + on.x;
    n = on.x < 0 || on.y < 0 || on.x >= ${SHEET_WIDTH} || k >= uWords.y ? 0 : uWords.x + k;
    if (n == 0) c = vec3(0.0);
  }
  if (who == 0 && uBand > 0.0) {
    // only one square in a few is near enough to be seen at all, and they do not keep still
    float a = hash(vec2(square) * 1.7 + 0.3), b = hash(vec2(square) * 2.3 + 7.1);
    float seen = step(0.52, a) * mix(0.18, 0.62, pow(b, 4.0)) * (0.80 + 0.20 * sin(uTime * (0.25 + 0.5 * b) + a * 40.0));
    c = mix(vec3(0.60, 0.61, 0.64), vec3(0.74, 0.66, 0.60), b) * river((vec2(square) + 0.5) * vec2(uSquare)) * seen * uBand * open;
  }
  float h = hash(vec2(cell) + 3.7);
  if (max(max(c.r, max(c.g, c.b)), max(heat.r, max(heat.g, heat.b))) < 0.012) return vec3(0.0);
  if (isFull(n)) {
    // a Chinese character is lit as one: both its halves, or not at all if something cuts it
    ivec2 other = cellAt(ivec2(cell.x + (cell.x % 2 == 0 ? 1 : -1), cell.y));
    vec4 mate = texelFetch(uSquares, other, 0);
    if (int(mate.a * 255.0 + 0.5) != who || texelFetch(uEdges, other, 0).a > 0.5) return vec3(0.0);
    if (who == ${PICTURE}) c = 0.5 * (c + mate.rgb * open);
    heat = 0.5 * (heat + texelFetch(uWarm, other, 0).rgb);
    h = hash(vec2(square) + 5.1);
  }
  if (who == 0 && uStill < 0.5) {
    // far from a flame only a few words catch the light, like stars
    float warmest = max(heat.r, max(heat.g, heat.b)), own = hash(vec2(square) + 9.7);
    heat *= max(step(0.84, own) * (0.62 + 0.38 * sin(uTime * (0.5 + own) + own * 300.0)), smoothstep(0.44, 0.60, warmest));
  }
  float level = max(c.r, max(c.g, c.b));
  vec3 tone = c * (0.66 + 0.50 * h);
  vec3 sum = tone * tone * smoothstep(0.02 + 0.12 * h, 0.12 + 0.24 * h, level) + heat * heat;
  float bright = sqrt(max(sum.r, max(sum.g, sum.b)));
  float warmth = max(heat.r, max(heat.g, heat.b));
  if (who != 0 && who != ${PICTURE}) {
    // the digits close into a character once it is warm enough, not all at once; and it
    // keeps the light of what it stands on
    told = smoothstep(0.13 + 0.13 * h, 0.24 + 0.13 * h, warmth);
    sum = (heat * heat * 1.05 + whole.rgb * whole.rgb * 0.75) * told;
    bright = max(bright, 0.5);
  }
  // a light hand in the dark, a full one in the light
  float pen = pow(inkAt(n, ivec2(px) - square * uSquare), mix(1.5, 0.80, smoothstep(0.12, 0.85, bright)));
  return sum * pen * 0.80;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y);
  ivec2 size = ivec2(uSquare.x / 2, uSquare.y);
  ivec2 cell = ivec2(px) / size;
  ivec2 square = ivec2(cell.x / 2, cell.y);
  vec4 whole = texelFetch(uSquares, cellAt(cell), 0);
  vec4 edge = texelFetch(uEdges, cellAt(cell), 0);
  vec4 warm = texelFetch(uWarm, cellAt(cell), 0);
  int who = int(whole.a * 255.0 + 0.5);
  vec2 rat = (px - uRose.xy) / uRose.z; vec2 ruv = vec2(rat.x, 1.0 - rat.y / ${TALL.toFixed(4)});
  vec2 pat = (px - uFrame.xy) / uFrame.zw;
  vec3 col = vec3(0.0);
  float told = 0.0;

  if (edge.a > 0.5) {
    // in a picture: a stroke along the edge, the way it runs; now and then the pen lifts
    float turn = (edge.g - 0.5) * 6.2831853;
    vec2 n = vec2(cos(turn), sin(turn));
    vec2 o = px - (vec2(cell) + 0.5) * vec2(size);
    float off = abs(dot(o, n) - (edge.b - 0.5) * 2.0 * float(size.y) + 0.6);
    float pen = smoothstep(uLine + 0.55, uLine - 0.55, off);
    vec3 c = whole.rgb * warm.a;
    c = sqrt(c * c * 1.3 * smoothstep(0.14, 0.60, edge.r * warm.a) + warm.rgb * warm.rgb * 0.6);
    col = c * c * pen * mix(0.35, 1.15, smoothstep(0.05, 0.45, hash(vec2(cell) + 3.7)));
  } else col = wordOf(px, cell, square, whole, warm.rgb, warm.a, who, told);

  if (uRose.w > 0.0 && ruv.x > 0.0 && ruv.x < 1.0 && ruv.y > 0.0 && ruv.y < 1.0) {
    ivec2 part = ivec2(uSquare / 2);
    ivec2 fine = ivec2(px) / part;
    int owner = int(texelFetch(uPens, ivec2(fine.x, textureSize(uPens, 0).y - 1 - fine.y), 0).g * 255.0 + 0.5);
    col += markAt(px, fine, vec2(part), wordAt(owner, square), warm.rgb, texelFetch(uAway, square, 0).r) * uRose.w * uRose.w * warm.a * warm.a * (1.0 - told);
  }
  col *= 1.9;

  // what glows, glows softly, and twice: near and wide; and under the marks there is a
  // skin, deeper than they are, and very little of it
  if (uRose.w > 0.0) {
    vec2 over = px / vec2(uSquare / 2) / vec2(textureSize(uMarks, 0));
    over.y = 1.0 - over.y;
    vec3 soft = texture(uSoft, over).rgb, wide = texture(uWide, over).rgb;
    vec3 glow = soft * soft * vec3(0.150, 0.092, 0.104) + wide * wide * vec3(0.062, 0.040, 0.048);
    if (ruv.x > 0.0 && ruv.x < 1.0 && ruv.y > 0.0 && ruv.y < 1.0) {
      vec3 under = texture(uLight, ruv).rgb;
      glow += under * under * vec3(0.034, 0.022, 0.026);
    }
    col += glow * uRose.w * uRose.w * warm.a;
  }
  if (uShown > 0.0 && pat.x > 0.0 && pat.x < 1.0 && pat.y > 0.0 && pat.y < 1.0) {
    vec3 soft = textureLod(uImage, pat, 5.0).rgb;
    vec2 rim = smoothstep(0.0, 0.2, pat) * smoothstep(0.0, 0.2, 1.0 - pat);
    col += mix(vec3(dot(soft, vec3(0.33))), soft, uTone) * soft * 0.05 * uShown * rim.x * rim.y * warm.a;
  }
  vec2 g = px / vec2(size);
  vec3 halo = texture(uWarm, vec2(g.x / float(textureSize(uWarm, 0).x), 1.0 - g.y / uRows)).rgb;
  // a flame lights the air round it; a hand does not
  col += halo * halo * 0.045 * smoothstep(0.36, 0.62, max(halo.r, max(halo.g, halo.b)));

  // the last step to the screen; a grain too fine to see keeps the dark from banding
  vec3 seen = VOID + sqrt(col / (1.0 + 0.16 * col)) * (1.0 - VOID);
  seen += (hash(gl_FragCoord.xy * 0.37 + 1.7) - 0.5) / 255.0;
  oColor = vec4(seen, 1.0);
}`;

export type Box = readonly [left: number, top: number, width: number, height: number];

export interface Picture {
  /** what lights the words: a picture, or the glow of a screen in this colour */
  image: WebGLTexture | null;
  screen: { color: readonly [number, number, number]; pool: readonly [number, number] } | null;
  box: Box;
  /** 0 not yet there, 1 fully developed */
  shown: number;
  /** how much of its own colour it keeps */
  tone: number;
  words: Passage;
}

export interface Page {
  view: readonly [width: number, height: number, dpr: number];
  type: Type;
  petals: readonly Passage[];
  /** the text that waits in the dark, and the sentence the stem is made of */
  ground: Passage;
  plea: Passage;
  rose: { box: Box; power: number } | null;
  picture: Picture | null;
  warmth: WebGLTexture | null;
  /** the squares whose words have come loose, and how empty they are (0 to 1) */
  away: readonly { col: number; row: number; much: number }[];
  /** nothing moves of its own accord */
  still: boolean;
  band: number;
  time: number;
}

export class Writer {
  /** what each half square has been told: light and whose words · the edge across it */
  squares: Target | null = null;
  /** each quarter under the rose: light · edge · the way it grows, and whose it is · where on a petal */
  private fine: Target | null = null;
  /** and what is written there: a mark, and how the pen is held */
  private marks: Target | null = null;
  private readonly soften: Program;
  private readonly finely: Program;
  private readonly ink: Program;
  private readonly gather: Program;
  private readonly look: Program;
  private readonly write: Program;
  private readonly gives: Program;
  /** the glow of the marks, near and wide */
  private soft: readonly [Target, Target] | null = null;
  private wide: readonly [Target, Target] | null = null;
  private readonly nothing: WebGLTexture;
  /** the page as it was last written, so that something can move over it without writing it again */
  private sheet: Target | null = null;
  private away: { texture: WebGLTexture; data: Uint8Array; cols: number; rows: number; clear: boolean } | null = null;
  private readonly whole: WebGLVertexArrayObject;
  private readonly gl: GL;

  constructor(gl: GL) {
    this.gl = gl;
    this.soften = program(gl, WHOLE, SOFTEN_FS, "soften");
    this.finely = program(gl, WHOLE, FINE_FS, "fine");
    this.ink = program(gl, WHOLE, INK_FS, "ink");
    this.gather = program(gl, WHOLE, SQUARES_FS, "squares");
    this.look = program(gl, WHOLE, PICTURE_FS, "picture");
    this.write = program(gl, WHOLE, WRITE_FS, "write");
    this.gives = program(gl, WHOLE, GIVES_FS, "gives");
    this.nothing = target(gl, 1, 1).colors[0];
    this.whole = corners(gl);
  }

  resize(cols: number, rows: number, view: readonly [width: number, height: number]): void {
    const { NEAREST } = this.gl;
    this.sheet?.free();
    this.sheet = target(this.gl, view[0], view[1], { filter: NEAREST });
    this.squares?.free();
    this.squares = target(this.gl, cols, rows, { colors: 2, filter: NEAREST });
    this.fine?.free();
    this.fine = target(this.gl, cols, rows * 2, { colors: 4, filter: NEAREST });
    this.marks?.free();
    this.marks = target(this.gl, cols, rows * 2, { colors: 2, filter: [this.gl.LINEAR, NEAREST] });
    const across = Math.ceil(cols / 2) + 1;
    this.gl.deleteTexture(this.away?.texture ?? null);
    const { R8, RED, UNSIGNED_BYTE } = this.gl;
    const none = new Uint8Array(across * rows);
    this.away = { texture: texture(this.gl, across, rows, { internal: R8, format: RED, type: UNSIGNED_BYTE, filter: NEAREST }, none), data: none, cols: across, rows, clear: true };
    [...(this.soft ?? []), ...(this.wide ?? [])].forEach((t) => t.free());
    const pair = (per: number) => [0, 1].map(() => target(this.gl, Math.ceil(cols / per), Math.ceil((rows * 2) / per))) as [Target, Target];
    this.soft = pair(1);
    this.wide = pair(3);
  }

  private blur([a, b]: readonly [Target, Target], rounds: number): void {
    const { gl } = this;
    gl.useProgram(this.soften.handle);
    gl.viewport(0, 0, a.w, a.h);
    for (let i = 0; i < rounds; i += 1) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.frame);
      seat(gl, this.soften, "uTex", 0, a.colors[0]);
      gl.uniform2f(this.soften.at("uStep"), (1 + i) / a.w, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, a.frame);
      seat(gl, this.soften, "uTex", 0, b.colors[0]);
      gl.uniform2f(this.soften.at("uStep"), 0, (1 + i) / a.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  /** Tell the page which of its squares are empty just now. */
  private leave(empty: Page["away"]): void {
    const { gl, away } = this;
    if (!away || (away.clear && !empty.length)) return;
    away.data.fill(0);
    for (const { col, row, much } of empty) if (col >= 0 && row >= 0 && col < away.cols && row < away.rows) away.data[row * away.cols + col] = Math.round(much * 255);
    gl.bindTexture(gl.TEXTURE_2D, away.texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, away.cols, away.rows, gl.RED, gl.UNSIGNED_BYTE, away.data);
    this.away = { ...away, clear: !empty.length };
  }

  /** What has been written begins to glow: closely, and then far and faintly. */
  private glow(marks: Target): void {
    const { gl, gives, soft, wide } = this;
    if (!soft || !wide) return;
    for (const pair of [soft, wide]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, pair[0].frame);
      gl.viewport(0, 0, pair[0].w, pair[0].h);
      gl.useProgram(gives.handle);
      seat(gl, gives, "uMarks", 0, pair === soft ? marks.colors[0] : soft[0].colors[0]);
      seat(gl, gives, "uPens", 1, pair === soft ? marks.colors[1] : this.nothing);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.blur(pair, pair === soft ? 1 : 3);
    }
  }

  page(page: Page, painter: RosePainter): void {
    const { gl, squares } = this;
    if (!squares) return;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.whole);
    gl.bindFramebuffer(gl.FRAMEBUFFER, squares.frame);
    gl.viewport(0, 0, squares.w, squares.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const half: [number, number] = [page.type.squareW / 2, page.type.squareH];
    this.leave(page.away);
    if (page.picture) this.seePicture(page.picture, half);
    if (page.rose && page.rose.power > 0.002) this.seeRose(page.rose.box, painter, half);
    this.put(page, painter);
    this.show();
  }

  /** Lay the written page on the screen. */
  show(): void {
    const { gl, sheet } = this;
    if (!sheet) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sheet.frame);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, sheet.w, sheet.h, 0, 0, sheet.w, sheet.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }

  private seeRose(box: Box, painter: RosePainter, half: readonly [number, number]): void {
    const { gl, finely, ink, gather, squares, fine, marks } = this;
    if (!squares || !fine || !marks) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fine.frame);
    gl.viewport(0, 0, fine.w, fine.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(finely.handle);
    seat(gl, finely, "uPaint", 0, painter.light.colors[0]);
    seat(gl, finely, "uWho", 1, painter.rough.colors[1]);
    seat(gl, finely, "uWay", 2, painter.rough.colors[2]);
    seat(gl, finely, "uDepth", 3, painter.rough.depth);
    gl.uniform2f(finely.at("uGrid"), fine.w, fine.h);
    gl.uniform2f(finely.at("uCell"), half[0], half[1] / 2);
    gl.uniform4f(finely.at("uRose"), box[0], box[1], box[2], 1);
    gl.uniform2f(finely.at("uRange"), NEAR, FAR);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, marks.frame);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(ink.handle);
    ["uFineLight", "uFineEdge", "uFineWay", "uFineSpot"].forEach((name, i) => seat(gl, ink, name, i, fine.colors[i]));
    gl.uniform2f(ink.at("uCell"), half[0], half[1] / 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.glow(marks);

    gl.bindFramebuffer(gl.FRAMEBUFFER, squares.frame);
    gl.viewport(0, 0, squares.w, squares.h);
    gl.useProgram(gather.handle);
    seat(gl, gather, "uFineLight", 0, fine.colors[0]);
    seat(gl, gather, "uFineWay", 1, fine.colors[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private seePicture(picture: Picture, half: readonly [number, number]): void {
    const { gl, look, squares } = this;
    if (!squares) return;
    gl.useProgram(look.handle);
    seat(gl, look, "uImage", 0, picture.image ?? this.nothing);
    gl.uniform4f(look.at("uScreen"), ...(picture.screen?.color ?? [0, 0, 0]), picture.screen ? 1 : 0);
    gl.uniform2f(look.at("uPool"), ...(picture.screen?.pool ?? [0, 0]));
    gl.uniform2f(look.at("uGrid"), squares.w, squares.h);
    gl.uniform2f(look.at("uHalf"), ...half);
    gl.uniform4f(look.at("uFrame"), ...picture.box);
    gl.uniform1f(look.at("uShown"), picture.shown);
    gl.uniform1f(look.at("uTone"), picture.tone);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private put(page: Page, painter: RosePainter): void {
    const { gl, write, squares, marks, sheet } = this;
    if (!squares || !marks || !sheet) return;
    const { type, view, picture, rose } = page;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.frame);
    gl.viewport(0, 0, view[0], view[1]);
    gl.useProgram(write.handle);
    seat(gl, write, "uAtlas", 0, type.atlas);
    seat(gl, write, "uOrder", 1, type.order);
    seat(gl, write, "uLight", 2, painter.light.colors[0]);
    seat(gl, write, "uSquares", 3, squares.colors[0]);
    seat(gl, write, "uEdges", 4, squares.colors[1]);
    seat(gl, write, "uSoft", 5, this.soft?.[0].colors[0] ?? this.nothing);
    seat(gl, write, "uWide", 6, this.wide?.[0].colors[0] ?? this.nothing);
    seat(gl, write, "uWarm", 7, page.warmth ?? this.nothing);
    seat(gl, write, "uImage", 8, picture?.image ?? this.nothing);
    seat(gl, write, "uMarks", 9, marks.colors[0]);
    seat(gl, write, "uPens", 10, marks.colors[1]);
    seat(gl, write, "uDigits", 11, type.digits);
    seat(gl, write, "uCodes", 12, type.codes);
    seat(gl, write, "uAway", 13, this.away?.texture ?? this.nothing);
    gl.uniform1f(write.at("uStill"), page.still ? 1 : 0);
    gl.uniform1f(write.at("uPen"), Math.max(0.8, view[2] * 0.62));
    gl.uniform2i(write.at("uPlea"), page.plea.start, page.plea.length);
    gl.uniform2i(write.at("uSquare"), type.squareW, type.squareH);
    gl.uniform2f(write.at("uView"), view[0], view[1]);
    gl.uniform1f(write.at("uRows"), squares.h);
    gl.uniform1i(write.at("uAcross"), Math.ceil(squares.w / 2) + 1);
    gl.uniform4f(write.at("uRose"), rose?.box[0] ?? -9e4, rose?.box[1] ?? 0, rose?.box[2] ?? 1, rose?.power ?? 0);
    gl.uniform4f(write.at("uFrame"), ...(picture?.box ?? [0, 0, 1, 1]));
    gl.uniform1f(write.at("uShown"), picture?.image ? picture.shown : 0);
    gl.uniform3i(write.at("uSheet"), Math.round((picture?.box[0] ?? 0) / type.squareW), Math.round((picture?.box[1] ?? 0) / type.squareH), picture?.screen ? 1 : 0);
    gl.uniform1f(write.at("uTone"), picture?.tone ?? 0);
    gl.uniform2iv(write.at("uPetals"), page.petals.flatMap((p) => [p.start, p.length]));
    gl.uniform2i(write.at("uWords"), picture?.words.start ?? 0, picture?.words.length ?? 1);
    gl.uniform2i(write.at("uPage"), page.ground.start, page.ground.length);
    gl.uniform1f(write.at("uLine"), Math.max(0.5, view[2] * 0.27));
    gl.uniform1f(write.at("uTime"), page.time);
    gl.uniform1f(write.at("uBand"), page.band);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
