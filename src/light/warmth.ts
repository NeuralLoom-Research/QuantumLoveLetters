// Warmth: what a small light leaves behind. The visitor's hand, a voice, a spark
// and a lit lamp all warm the characters they pass over, and the characters cool
// slowly. One value for every half square of the page.
import { corners, program, seat, target, WHOLE, type GL, type Program, type Target } from "./gl";

/** A small light over the page, in device pixels. */
export interface Glow {
  x: number;
  y: number;
  /** how far it reaches, and how bright its middle is (0 to 1) */
  reach: number;
  power: number;
  color: readonly [number, number, number];
}

/** Where the page has text of its own to read, and the light should leave it alone. */
export type Quiet = readonly [left: number, top: number, right: number, bottom: number];

const GLOWS = 12;
const QUIETS = 20;

const COOL_FS = `in vec2 vAt; out vec4 o;
uniform sampler2D uWas; uniform vec2 uGrid; uniform vec2 uHalf; uniform float uKeep; uniform float uFall;
uniform vec4 uGlow[${GLOWS}]; uniform vec3 uTint[${GLOWS}]; uniform int uGlows;
uniform vec4 uQuiet[${QUIETS}]; uniform int uQuiets; uniform float uSoft; uniform float uNow;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 cell = vec2(gl_FragCoord.x, uGrid.y - gl_FragCoord.y);
  vec2 at = cell * uHalf;
  float h = hash(floor(vec2(cell.x * 0.5, cell.y)) + 1.9);
  // some characters hold their warmth longer than others
  vec3 v = max(texelFetch(uWas, ivec2(gl_FragCoord.xy), 0).rgb * pow(uKeep, 0.7 + 0.8 * h) - uFall, 0.0);
  for (int i = 0; i < uGlows; i += 1) {
    vec2 off = (at - uGlow[i].xy) / uGlow[i].z;
    float near = exp(-dot(off, off) * 2.0);
    float lit = near * mix(1.0, 0.45 + 0.75 * h, step(uHalf.y * 2.0, uGlow[i].z));
    v = max(v, uTint[i] * uGlow[i].w * smoothstep(0.02, 0.95, lit));
  }
  float open = 1.0;
  for (int i = 0; i < uQuiets; i += 1) {
    vec2 out0 = max(max(uQuiet[i].xy - at, at - uQuiet[i].zw), 0.0);
    open = min(open, smoothstep(0.0, uSoft, length(out0)));
  }
  // eight bits would stop cooling just short of dark; rounding by chance does not
  v = floor(v * open * 255.0 + hash(gl_FragCoord.xy + uNow)) / 255.0;
  o = vec4(v, open);
}`;

export class Warmth {
  private readonly cool: Program;
  private readonly whole: WebGLVertexArrayObject;
  private readonly gl: GL;
  private now: Target | null = null;
  private was: Target | null = null;
  private steps = 0;

  constructor(gl: GL) {
    this.gl = gl;
    this.cool = program(gl, WHOLE, COOL_FS, "warmth");
    this.whole = corners(gl);
  }

  /** The page as it is warmed at this moment: colour, and in alpha how free a place is of other text. */
  get texture(): WebGLTexture | null {
    return this.now?.colors[0] ?? null;
  }

  /** Forget everything, for a page of another size. */
  resize(cols: number, rows: number): void {
    this.now?.free();
    this.was?.free();
    this.now = target(this.gl, cols, rows);
    this.was = target(this.gl, cols, rows);
  }

  step(dt: number, half: readonly [number, number], glows: readonly Glow[], quiet: readonly Quiet[], soft: number, hold = 2.1): void {
    if (!this.now || !this.was) return;
    [this.now, this.was] = [this.was, this.now];
    const { gl, cool } = this;
    const lights = glows.slice(0, GLOWS);
    const rests = quiet.slice(0, QUIETS);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.now.frame);
    gl.viewport(0, 0, this.now.w, this.now.h);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.whole);
    gl.useProgram(cool.handle);
    seat(gl, cool, "uWas", 0, this.was.colors[0]);
    gl.uniform2f(cool.at("uGrid"), this.now.w, this.now.h);
    gl.uniform2f(cool.at("uHalf"), half[0], half[1]);
    gl.uniform1f(cool.at("uKeep"), Math.exp(-dt / hold));
    gl.uniform1f(cool.at("uFall"), dt * 0.05);
    gl.uniform1i(cool.at("uGlows"), lights.length);
    if (lights.length) {
      gl.uniform4fv(cool.at("uGlow"), lights.flatMap((g) => [g.x, g.y, g.reach, g.power]));
      gl.uniform3fv(cool.at("uTint"), lights.flatMap((g) => [...g.color]));
    }
    gl.uniform1i(cool.at("uQuiets"), rests.length);
    if (rests.length) gl.uniform4fv(cool.at("uQuiet"), rests.flat());
    gl.uniform1f(cool.at("uSoft"), soft);
    this.steps = (this.steps + 1) % 997;
    gl.uniform1f(cool.at("uNow"), this.steps * 0.61803);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
