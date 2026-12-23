// Drawing what has come loose (see loose.ts): each word is cut a little larger than the
// page's own type, so that it stays clear as it comes nearer, and ends as a point of
// light. It is drawn over the page.
import { program, seat, texture, type GL, type Program } from "./gl";
import { LARGEST, lookOf, type Speck } from "./loose";
import { isWide, type Faces } from "./type";

const ACROSS = 12;
/** Numbers for each word: where and how large · which one, and how much of it · its colour */
const ROW = 11;

const SPECK_VS = `layout(location = 0) in vec4 aAt; layout(location = 1) in vec4 aHow; layout(location = 2) in vec3 aTint;
uniform vec2 uView; uniform vec2 uHalf; uniform sampler2D uWarm;
out vec2 vO; flat out vec4 vAt; flat out vec4 vHow; flat out vec3 vTint;
void main() {
  vO = (vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0) * aAt.z;
  // where the page has text of its own to read, it goes out
  vec2 over = aAt.xy / uHalf / vec2(textureSize(uWarm, 0));
  vHow = vec4(aHow.xy, aHow.zw * textureLod(uWarm, vec2(over.x, 1.0 - over.y), 0.0).a);
  vAt = aAt; vTint = aTint;
  gl_Position = vec4((aAt.xy + vO) / uView * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

const SPECK_FS = `in vec2 vO; flat in vec4 vAt; flat in vec4 vHow; flat in vec3 vTint; out vec4 o;
uniform sampler2D uTray; uniform vec2 uSlots; uniform float uUnit; uniform float uEm;
void main() {
  float c = cos(vAt.w), s = sin(vAt.w);
  vec2 q = mat2(c, -s, s, c) * vO / vHow.y;
  float ink = 0.0;
  if (vHow.z > 0.0 && max(abs(q.x), abs(q.y)) < 0.5 / uEm) {
    vec2 slot = vec2(mod(vHow.x, uSlots.x), floor(vHow.x / uSlots.x));
    vec2 step0 = 0.25 * uEm / vHow.y / uSlots;
    vec2 at = (slot + 0.5 + q * uEm) / uSlots;
    ink = 0.25 * (texture(uTray, at + step0).r + texture(uTray, at - step0).r + texture(uTray, at + step0 * vec2(1, -1)).r + texture(uTray, at + step0 * vec2(-1, 1)).r);
  }
  float r = length(vO) / uUnit;
  // a point of light has a small hard heart and a wide soft rim
  float rim = 1.0 - smoothstep(0.7, 1.0, length(vO) / vAt.z);
  float light = pow(ink, 1.15) * vHow.z + 0.085 * exp(-r / 5.0) * rim * vHow.z + (min(1.0, 1.4 * exp(-r * r / 0.60)) + 0.30 * exp(-r / 2.6) * rim) * vHow.w;
  // and round a word the others stand back a little, so that it can be read over them
  float back = 0.62 * exp(-dot(q, q) * 3.4) * rim * smoothstep(0.0, 0.5, vHow.z);
  o = vec4(vTint * light, clamp(max(back, ink * vHow.z), 0.0, 1.0));
}`;

export class Specks {
  private readonly brush: Program;
  private readonly sheet: WebGLVertexArrayObject;
  private readonly rows: WebGLBuffer;
  private readonly data: Float32Array;
  private readonly slots: readonly [number, number];
  private tray: WebGLTexture | null = null;
  private cut: string[] = [];
  private pen: CanvasRenderingContext2D | null = null;
  /** the side of a slot, and how much of it an em takes (pixels, part) */
  private side = 0;
  private readonly gl: GL;
  private readonly faces: Faces;

  constructor(gl: GL, faces: Faces, most: number) {
    this.gl = gl;
    this.faces = faces;
    this.brush = program(gl, SPECK_VS, SPECK_FS, "specks");
    this.data = new Float32Array(most * ROW);
    this.slots = [ACROSS, Math.ceil(most / ACROSS)];
    this.sheet = gl.createVertexArray();
    this.rows = gl.createBuffer();
    gl.bindVertexArray(this.sheet);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.rows);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    [[4, 0], [4, 4], [3, 8]].forEach(([size, from], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, ROW * 4, from * 4);
      gl.vertexAttribDivisor(i, 1);
    });
    gl.bindVertexArray(null);
  }

  /** The words have to be cut again when the screen's grain or a typeface changes. */
  resize(unit: number): void {
    const { gl, slots } = this;
    this.side = Math.round(LARGEST * unit * 1.3);
    gl.deleteTexture(this.tray);
    const [w, h] = slots.map((n) => n * this.side);
    this.tray = texture(gl, w, h, { internal: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE }, new Uint8Array(w * h));
    this.cut = [];
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = this.side;
    this.pen = canvas.getContext("2d", { willReadFrequently: true });
  }

  private put(slot: number, text: string, unit: number): void {
    const { gl, pen, side, faces } = this;
    if (!pen || this.cut[slot] === text) return;
    this.cut[slot] = text;
    const em = LARGEST * unit;
    const wide = isWide(text);
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, side, side);
    pen.fillStyle = "#fff";
    pen.textAlign = "center";
    pen.textBaseline = "alphabetic";
    // a code face is six tenths of its size wide
    pen.font = wide ? `${em}px ${faces.zh}` : `${em / 2 / 0.6}px ${faces.latin}`;
    pen.fillText(text, side / 2, side / 2 + em * (wide ? 0.36 : 0.30));
    const ink = pen.getImageData(0, 0, side, side).data;
    gl.bindTexture(gl.TEXTURE_2D, this.tray);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (slot % ACROSS) * side, Math.floor(slot / ACROSS) * side, side, side, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from({ length: side * side }, (_, i) => ink[i * 4]));
  }

  draw(specks: readonly Speck[], view: readonly [width: number, height: number, unit: number], half: readonly [number, number], warmth: WebGLTexture | null): void {
    const { gl, brush, data } = this;
    if (!specks.length || !this.tray) return;
    const unit = view[2];
    specks.forEach((s, i) => {
      const { word, point, size, aside, turn } = lookOf(s, unit);
      this.put(s.slot, s.text, unit);
      data.set([s.x + aside, s.y, Math.max(size, 12 * unit), turn, s.slot, size, word, point, ...s.color], i * ROW);
    });
    gl.bindVertexArray(this.sheet);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.rows);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, specks.length * ROW);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, view[0], view[1]);
    gl.useProgram(brush.handle);
    seat(gl, brush, "uTray", 0, this.tray);
    seat(gl, brush, "uWarm", 1, warmth);
    gl.uniform2f(brush.at("uView"), view[0], view[1]);
    gl.uniform2f(brush.at("uHalf"), ...half);
    gl.uniform2f(brush.at("uSlots"), ...this.slots);
    gl.uniform1f(brush.at("uUnit"), unit);
    gl.uniform1f(brush.at("uEm"), (LARGEST * unit) / this.side);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, specks.length);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
}
