// The page: their words set on manuscript paper, one Chinese character or two
// Latin letters to a square. The type is cut once, at exactly the size it is
// shown, and never moves or grows. Only the light on it changes.
import { texture, type GL } from "./gl";

/** One passage on the page: where its squares begin, and how many there are. */
export interface Passage {
  start: number;
  length: number;
}

/** Bit that marks a square holding one full-width character. */
const FULL = 0x8000;
const SLOTS = 64;
export const PAGE_WIDTH = 1024;

/** On a petal each row takes up its text this many squares further on, about the width
    of a petal, so that a line roughly continues in the next; and no two petals begin
    at the same place. `who` is a petal's number, plus one. */
const STRIDE = 23;
const SHIFT = 131;
export const placeOf = (words: Passage, who: number, col: number, row: number): number => words.start + ((row * STRIDE + col + who * SHIFT) % words.length);
export const PLACE = `
int placeOf(ivec2 words, int who, ivec2 square, int across) {
  return words.x + (square.y * (who == 0 ? across : ${STRIDE}) + square.x + who * ${SHIFT}) % words.y;
}
`;

/** How many squares wide a sheet of source code is. */
export const SHEET_WIDTH = 48;

/** Chinese, its punctuation, and the rare letters whose number is too long to share a square. */
export const isWide = (c: string): boolean => /[\u2e80-\u9fff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef\u2014\u2026\u201c\u201d\u2018\u2019]/.test(c) || (c.codePointAt(0) ?? 0) > 0xffff;

/** What the page can carry: their words, without the lashes, the markup, and the
    pictures. Nothing is added, and a space is only ever one space. */
export function settable(text: string): string {
  return text
    .replace(/[\p{M}\u034f\u200b-\u200f\ufe00-\ufe0f]/gu, "")
    .replace(/[\p{Extended_Pictographic}\u{1f000}-\u{1faff}\u2580-\u259f\u25a0-\u25ff]/gu, " ")
    .replace(/[#*`~>|]+/g, " ")
    .replace(/([^\p{L}\p{N}\s])\1{2,}/gu, "$1$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Source code keeps its lines and its indents; only what the page cannot carry goes. */
export const settableCode = (text: string): string[] =>
  text.split("\n").map((line) =>
    line
      .replace(/\t/g, "  ")
      .replace(/[\p{M}\u034f\u200b-\u200f\ufe00-\ufe0f]/gu, "")
      .replace(/[\p{Extended_Pictographic}\u{1f000}-\u{1faff}\u2580-\u259f\u25a0-\u25ff]/gu, " ")
      .trimEnd()
  );

/** Cut a text into squares. A full-width character never straddles two. */
export function squaresOf(text: string): string[] {
  const squares: string[] = [];
  let half = "";
  for (const c of text) {
    if (isWide(c)) {
      if (half) squares.push(half + " ");
      half = "";
      squares.push(c);
    } else if (half) {
      squares.push(half + c);
      half = "";
    } else half = c;
  }
  if (half) squares.push(half + " ");
  return squares;
}

/** How a machine holds a square: the four hexadecimal digits of a character, or the
    two and two of a pair of Latin letters. */
export function codeOf(square: string): number {
  const [a, b = 0x20] = Array.from(square, (c) => c.codePointAt(0) ?? 0x20);
  if (a > 0xff) return a & 0xffff;
  return b > 0xff ? b : (a << 8) | b;
}

/** Each digit is kept as distances to its own edge, so that one can be written with a
    light hand or a full one. Texels to a digit, and how far a distance is told. */
export const DIGIT = { w: 32, h: 40, reach: 7 } as const;

export interface Faces {
  /** CSS font families for Chinese and for code */
  zh: string;
  latin: string;
}

/** The whole page as the graphics card holds it: cut type, and the order it is set in. */
export class Type {
  readonly squareW: number;
  readonly squareH: number;
  readonly atlas: WebGLTexture;
  readonly order: WebGLTexture;
  readonly codes: WebGLTexture;
  readonly digits: WebGLTexture;
  readonly atlasRows: number;
  readonly passages: ReadonlyMap<string, Passage>;
  /** every square in the order it is set, as text */
  readonly squares: readonly string[];
  private readonly gl: GL;

  constructor(gl: GL, square: readonly [number, number], faces: Faces, texts: ReadonlyMap<string, string>, sheets: ReadonlyMap<string, string> = new Map()) {
    this.gl = gl;
    [this.squareW, this.squareH] = square;
    const slots = new Map<string, number>();
    let next = 0;
    const slotOf = (c: string, wide: boolean): number => {
      const known = slots.get(c);
      if (known !== undefined) return known;
      if (wide && next % SLOTS === SLOTS - 1) next += 1;
      const at = next;
      slots.set(c, at);
      next += wide ? 2 : 1;
      return at;
    };
    slotOf(" ", false);

    const set: number[] = [];
    const all: string[] = [];
    const passages = new Map<string, Passage>();
    const lay = (name: string, squares: readonly string[]) => {
      passages.set(name, { start: set.length / 2, length: Math.max(1, squares.length) });
      all.push(...(squares.length ? squares : ["  "]));
      for (const s of squares) {
        if (isWide(s)) set.push(slotOf(s, true) | FULL, 0);
        else set.push(slotOf(s[0], false), slotOf(s[1], false));
      }
      if (!squares.length) set.push(0, 0);
    };
    for (const [name, text] of texts) lay(name, squaresOf(settable(text)));
    for (const [name, code] of sheets) {
      lay(name, settableCode(code).flatMap((line) => {
        const squares = squaresOf(line).slice(0, SHEET_WIDTH);
        return [...squares, ...Array<string>(SHEET_WIDTH - squares.length).fill("  ")];
      }));
    }
    this.passages = passages;
    this.squares = all;

    this.atlasRows = Math.ceil(next / SLOTS);
    this.atlas = this.cut(slots, faces);
    const rows = Math.ceil(set.length / 2 / PAGE_WIDTH);
    const data = new Uint16Array(PAGE_WIDTH * rows * 2);
    data.set(set);
    this.order = texture(gl, PAGE_WIDTH, rows, { internal: gl.RG16UI, format: gl.RG_INTEGER, type: gl.UNSIGNED_SHORT, filter: gl.NEAREST }, data);
    const codes = new Uint16Array(PAGE_WIDTH * rows);
    codes.set(all.map(codeOf));
    this.codes = texture(gl, PAGE_WIDTH, rows, { internal: gl.R16UI, format: gl.RED_INTEGER, type: gl.UNSIGNED_SHORT, filter: gl.NEAREST }, codes);
    this.digits = this.cutDigits(faces);
  }

  /** The sixteen digits side by side, each texel holding how deep in the ink it lies. */
  private cutDigits(faces: Faces): WebGLTexture {
    const { w, h, reach } = DIGIT;
    const canvas = document.createElement("canvas");
    canvas.width = w * 16;
    canvas.height = h;
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    if (!pen) throw new Error("no 2d canvas to cut digits on");
    pen.textAlign = "center";
    pen.textBaseline = "alphabetic";
    pen.font = `${h * 1.1}px ${faces.latin}`;
    [..."0123456789abcdef"].forEach((c, i) => pen.fillText(c, (i + 0.5) * w, h * 0.885));
    const ink = pen.getImageData(0, 0, canvas.width, h).data;
    const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < canvas.width && y < h && ink[(y * canvas.width + x) * 4 + 3] > 127;
    const out = new Uint8Array(canvas.width * h);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < canvas.width; x += 1) {
        const here = inside(x, y);
        let near: number = reach;
        for (let j = -reach; j <= reach; j += 1) for (let i = -reach; i <= reach; i += 1) if (inside(x + i, y + j) !== here) near = Math.min(near, Math.hypot(i, j) - 0.5);
        out[y * canvas.width + x] = Math.round(127.5 + ((here ? near : -near) / reach) * 127.5);
      }
    }
    return texture(this.gl, canvas.width, h, { internal: this.gl.R8, format: this.gl.RED, type: this.gl.UNSIGNED_BYTE }, out);
  }

  private cut(slots: ReadonlyMap<string, number>, faces: Faces): WebGLTexture {
    const { gl, squareW: w, squareH: h } = this;
    const canvas = document.createElement("canvas");
    canvas.width = (SLOTS * w) / 2;
    canvas.height = this.atlasRows * h;
    const pen = canvas.getContext("2d", { alpha: false });
    if (!pen) throw new Error("no 2d canvas to cut type on");
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = "#fff";
    pen.textBaseline = "alphabetic";
    pen.textAlign = "center";
    const zh = `${w * 0.98}px ${faces.zh}`;
    // a code face is six tenths of its size wide
    const latin = `${w / 2 / 0.6}px ${faces.latin}`;
    for (const [c, slot] of slots) {
      if (c === " ") continue;
      const wide = isWide(c);
      pen.font = wide ? zh : latin;
      const x = ((slot % SLOTS) * w) / 2 + (wide ? w / 2 : w / 4);
      const y = Math.floor(slot / SLOTS) * h + h / 2 + w * (wide ? 0.36 : 0.30);
      pen.fillText(c, x, y);
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return tex;
  }

  free(): void {
    this.gl.deleteTexture(this.atlas);
    this.gl.deleteTexture(this.order);
    this.gl.deleteTexture(this.codes);
    this.gl.deleteTexture(this.digits);
  }
}

/** In a shader: the ink of the square `n` places into a passage, at pixel `at` inside it. */
export const INK = `
uniform sampler2D uAtlas; uniform usampler2D uOrder; uniform ivec2 uSquare;
bool isFull(int n) { return (texelFetch(uOrder, ivec2(n % ${PAGE_WIDTH}, n / ${PAGE_WIDTH}), 0).r & ${FULL}u) != 0u; }
float inkAt(int n, ivec2 at) {
  uvec2 set = texelFetch(uOrder, ivec2(n % ${PAGE_WIDTH}, n / ${PAGE_WIDTH}), 0).rg;
  int half0 = uSquare.x / 2;
  bool full = (set.r & ${FULL}u) != 0u;
  int slot = full ? int(set.r & ${FULL - 1}u) : int(at.x < half0 ? set.r : set.g);
  int x = full ? at.x : at.x % half0;
  return texelFetch(uAtlas, ivec2((slot % ${SLOTS}) * half0 + x, (slot / ${SLOTS}) * uSquare.y + at.y), 0).r;
}
`;
