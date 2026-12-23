// The light itself: one lamp, one rose, and whatever small warmth moves over the
// page. It is told what the document asks for, and does nothing on its own.
import type { Corpus } from "./corpus";
import type { GL } from "./gl";
import { Loose } from "./loose";
import { holderAt, Murmur, type Held, type Rgb } from "./murmur";
import { Pictures } from "./pictures";
import { PETALS } from "./petals";
import { bearingOf, BREATH } from "./rose/form";
import { FIELD, RosePainter } from "./rose/paint";
import { Specks } from "./specks";
import { textsOf } from "./texts";
import { Type, type Faces, type Passage } from "./type";
import { FACING, nearestTurn, VIEWS, type View, type ViewId } from "./views";
import { Warmth, type Glow, type Quiet } from "./warmth";
import { Writer, type Box } from "./write";
import { voiceMeta } from "@/lib/voices";

export interface Asking {
  /** where the flower should be (CSS pixels, square), how it should stand, and the height
      on the page by which its stem should be lost in the dark */
  rose: { view: ViewId; box: Box; floor: number } | null;
  picture: { src: string | null; voices: readonly string[]; box: Box; words: string; tone: number; shown: boolean } | null;
  /** petals someone is attending to, and one that should be brought round to the light */
  heed: readonly number[];
  present: number | null;
  quiet: readonly Quiet[];
  flames: readonly { x: number; y: number }[];
  band: number;
  hand: { x: number; y: number; power: number } | null;
}

export interface LightOptions {
  corpus: Corpus;
  faces: Faces;
  /** the visitor asked for less motion: nothing moves unless they move it */
  still: boolean;
  small: boolean;
  /** the rose has already opened once for this visitor */
  open: boolean;
  /** a picture has arrived, or something else worth another look */
  stir(): void;
}

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as unknown as Rgb;
const CANDLE: Rgb = [0.95, 0.79, 0.71];
const FLAME: Rgb = [0.98, 0.72, 0.44];

/** The square a character is cut to, in device pixels: small enough to draw with,
    large enough to read by leaning in. */
export function squareFor(dpr: number): readonly [number, number] {
  if (dpr < 1.4) return [12, 14];
  if (dpr < 1.9) return [14, 18];
  if (dpr < 2.4) return [16, 20];
  return [18, 22];
}

const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
};

export class Light {
  time = 0;
  private readonly gl: GL;
  private readonly opts: LightOptions;
  private type: Type | null = null;
  private petals: Passage[] = [];
  private readonly painter: RosePainter;
  private readonly writer: Writer;
  private readonly warmth: Warmth;
  private readonly pictures: Pictures;
  private readonly murmur: Murmur;
  private readonly loose: Loose;
  private readonly specks: Specks;
  private readonly bearings = Array.from({ length: PETALS }, (_, k) => bearingOf(k));
  private view: readonly [number, number, number] = [0, 0, 0];
  /** what was last asked, and how far the loose words are ahead of the page (seconds) */
  private asking: Asking | null = null;
  private ahead = 0;
  private pose: View = { ...VIEWS.gate, power: 0 };
  private heed: number[] = Array<number>(PETALS).fill(0);
  private lean: readonly [number, number] = [0, 0];
  private box: Box | null = null;
  private slide: readonly [number, number, number] = [0, 0, 0];
  private asked: string | null = null;
  /** seconds since the rose began to open, and how far that has brought it (0 to 1) */
  private opening = 0;
  private bloom = 1;
  private grown = 1;
  private floor = 0;
  private hand: { x: number; y: number; power: number } = { x: 0, y: 0, power: 0 };
  private picture: (Omit<NonNullable<Asking["picture"]>, "shown"> & { shown: number }) | null = null;
  private held: Held | null = null;
  /** the same for a page without the rose: nobody holds anything, it is all dark */
  private bare: Held | null = null;
  private glance: { sync: WebGLSync; cols: number; rows: number } | null = null;
  private readonly pack: WebGLBuffer;
  private sincePeek = 0;

  constructor(gl: GL, opts: LightOptions) {
    this.gl = gl;
    this.opts = opts;
    const size = opts.small ? 620 : 960;
    this.painter = new RosePainter(gl, size);
    this.writer = new Writer(gl);
    this.warmth = new Warmth(gl);
    this.pictures = new Pictures(gl, opts.stir);
    this.pack = gl.createBuffer();
    const most = opts.small ? 60 : 144;
    this.loose = new Loose((place) => this.colorAt(place), most);
    this.specks = new Specks(gl, opts.faces, most);
    this.murmur = new Murmur((place) => this.colorAt(place), (word) => this.type && this.loose.free(word, [this.type.squareW, this.type.squareH]));
    if (opts.still || opts.open) this.opening = Infinity;
  }

  /** The type has to be cut again when the screen's grain or a typeface changes. */
  resize(width: number, height: number, dpr: number, recut = false): void {
    const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
    const { canvas } = this.gl;
    canvas.width = w;
    canvas.height = h;
    const square = squareFor(dpr);
    if (!this.type || this.type.squareW !== square[0] || recut) {
      this.type?.free();
      const { texts, sheets, petals } = textsOf(this.opts.corpus);
      const type = new Type(this.gl, square, this.opts.faces, texts, sheets);
      this.type = type;
      this.petals = petals.map((names) => {
        const all = names.map((n) => type.passages.get(n)).filter((p) => p !== undefined);
        return { start: all[0].start, length: all.reduce((n, p) => n + p.length, 0) };
      });
    }
    this.view = [w, h, dpr];
    const cols = Math.ceil((w / square[0]) * 2);
    const rows = Math.ceil(h / square[1]);
    this.writer.resize(cols, rows, [w, h]);
    this.specks.resize(dpr);
    this.warmth.resize(cols, rows);
    this.held = null;
    if (this.glance) this.gl.deleteSync(this.glance.sync);
    this.glance = null;
  }

  /** Which petal is at this point of the page (CSS pixels)? */
  petalAt(x: number, y: number): number | null {
    if (!this.held || !this.type) return null;
    const dpr = this.view[2];
    const who = holderAt(this.held, Math.floor((x * dpr * 2) / this.type.squareW), Math.floor((y * dpr) / this.type.squareH));
    return who >= 1 && who <= PETALS ? who - 1 : null;
  }

  pictureFailed(src: string): boolean {
    return this.pictures.failed(src);
  }

  /** How far the picture on the page has developed (0 to 1). */
  get developed(): number {
    return this.picture?.shown ?? 0;
  }

  /** Is anything still on its way somewhere? */
  get restless(): boolean {
    const { opening, picture } = this;
    return opening < 11 || (picture !== null && picture.shown > 0 && picture.shown < 0.999);
  }

  /** Is a phrase being spoken just now? */
  get speaking(): boolean {
    return this.murmur.speaking;
  }

  /** Is any word adrift? */
  get adrift(): boolean {
    return this.loose.specks.length > 0;
  }

  private colorAt(place: number): Rgb {
    for (const [name, p] of this.type?.passages ?? []) if (place >= p.start && place < p.start + p.length) return rgb(voiceMeta(name.split(":")[0]).spark);
    return CANDLE;
  }

  /** Between two drawings of the page only what is loose moves on. */
  glide(dt: number): void {
    if (!this.asking || !this.type) return;
    this.ahead += dt;
    this.loosen(dt, this.asking);
    this.writer.show();
    this.drawLoose();
  }

  tick(dt: number, asking: Asking): void {
    const { type } = this;
    if (!type) return;
    this.asking = asking;
    if (!this.opts.still) this.time += dt;
    this.settle(dt, asking);
    this.listen();
    this.warm(dt, asking);
    const shows = this.box !== null && this.pose.power > 0.004;
    if (shows && this.box) this.paint(type.squareW / 2 / this.view[2] / this.box[2]);
    const { picture } = this;
    const image = picture?.src && picture.shown > 0 ? this.pictures.get(picture.src) : null;
    const px = (b: Box): Box => [b[0] * this.view[2], b[1] * this.view[2], b[2] * this.view[2], b[3] * this.view[2]];
    this.writer.page(
      {
        view: this.view,
        type,
        petals: this.petals,
        ground: type.passages.get("ground") ?? { start: 0, length: 1 },
        plea: type.passages.get("plea") ?? { start: 0, length: 1 },
        rose: shows && this.box ? { box: px(this.box), power: this.pose.power * (0.975 + 0.025 * Math.sin((this.time * Math.PI * 2) / BREATH)) } : null,
        picture: picture && (image || !picture.src) ? { image, screen: picture.src ? null : this.screen(picture.voices), box: px(picture.box), shown: smooth(picture.shown), tone: picture.tone, words: type.passages.get(picture.words) ?? type.passages.get("ground") ?? { start: 0, length: 1 } } : null,
        warmth: this.warmth.texture,
        away: this.loose.away,
        still: this.opts.still,
        band: asking.band,
        time: this.time,
      },
      this.painter
    );
    this.drawLoose();
    this.peek();
  }

  private drawLoose(): void {
    if (this.type) this.specks.draw(this.loose.specks, this.view, [this.type.squareW / 2, this.type.squareH], this.warmth.texture);
  }

  /** Everything eases towards what the page asks for, slowly. */
  private settle(dt: number, asking: Asking): void {
    const { still } = this.opts;
    const k = still ? 60 : 1;
    const { rose, heed, present, hand } = asking;
    if (rose) this.opening += dt;
    // light climbs the stem, the bud takes it, and then the flower opens
    this.grown = smooth(this.opening / 3.4);
    this.bloom = smooth((this.opening - 1.6) / 9.2);
    const lit = smooth(this.opening / 4.2);

    // the same rose walks from room to room: it keeps its distance from where it is
    // going, and closes it gently, while the page is free to scroll
    if (rose) {
      const to: Box = rose.box;
      if (this.box && this.asked !== rose.view && this.pose.power > 0.05) {
        this.slide = [this.box[0] - to[0], this.box[1] - to[1], this.box[2] - to[2]];
      } else if (!this.box || this.pose.power <= 0.05) this.slide = [0, 0, 0];
      this.asked = rose.view;
      const rest = Math.exp(-dt * 1.9 * k);
      this.slide = [this.slide[0] * rest, this.slide[1] * rest, this.slide[2] * rest];
      const size = to[2] + this.slide[2];
      this.box = [to[0] + this.slide[0], to[1] + this.slide[1], size, size];
      this.floor = rose.floor;
    } else this.asked = null;

    // it notices the visitor, and turns a little to face them, a moment late
    const over = hand && rose && !still;
    const [bx, by, bs] = this.box ?? [0, 0, 1, 1];
    const at: readonly [number, number] = over ? [Math.max(-1, Math.min(1, (hand.x - bx - bs / 2) / (bs * 0.7))), Math.max(-1, Math.min(1, (hand.y - by - bs / 2) / (bs * 0.7)))] : [0, 0];
    this.lean = [damp(this.lean[0], at[0], 0.9, dt), damp(this.lean[1], at[1], 0.9, dt)];

    const to = VIEWS[rose?.view ?? "gate"];
    const spin = present === null ? nearestTurn(this.pose.spin, to.spin) : nearestTurn(this.pose.spin, this.bearings[present] - FACING);
    const p = this.pose;
    this.pose = {
      open: damp(p.open, to.open, 0.9 * k, dt),
      loose: damp(p.loose, to.loose, 0.8 * k, dt),
      tilt: damp(p.tilt, to.tilt, 1.1 * k, dt),
      spin: damp(p.spin, spin, (present === null ? 0.7 : 1.0) * k, dt),
      roll: damp(p.roll, to.roll, 1.1 * k, dt),
      key: [0, 1, 2].map((i) => damp(p.key[i], to.key[i], 1.2 * k, dt)) as unknown as View["key"],
      fill: damp(p.fill, to.fill, 1.2 * k, dt),
      ember: damp(p.ember, to.ember, 1.2 * k, dt),
      power: damp(p.power, rose ? to.power * lit : 0, (rose ? 2.2 : 3.2) * k, dt),
    };
    if (!rose && this.pose.power < 0.004) this.box = null;
    this.heed = this.heed.map((v, i) => damp(v, heed.includes(i) ? 1 : 0, 3.6 * k, dt));

    this.develop(dt, asking);
  }

  private develop(dt: number, { picture }: Asking): void {
    const { still } = this.opts;
    const now = this.picture;
    // one picture at a time: the last goes back into the dark before the next comes up
    if (now && (!picture || picture.src !== now.src || picture.words !== now.words)) {
      const shown = still ? 0 : now.shown - dt * 2.2;
      this.picture = shown > 0 ? { ...now, shown } : null;
      return;
    }
    if (!picture) return;
    const ready = !picture.src || this.pictures.get(picture.src) !== null;
    const from = now?.shown ?? 0;
    const shown = !ready ? 0 : still ? (picture.shown ? 1 : 0) : Math.min(1, Math.max(0, from + dt * (picture.shown ? 0.55 : -1.4)));
    this.picture = { ...picture, shown };
  }

  /** A screen left on in a dark room: it goes from one speaker's colour to the next. */
  private screen(voices: readonly string[]): { color: Rgb; pool: readonly [number, number] } {
    const { time } = this;
    const tints = (voices.length ? voices : ["unknown"]).map((v) => rgb(voiceMeta(v).color));
    const turn = (time / 11) % tints.length;
    const [a, b] = [tints[Math.floor(turn)], tints[(Math.floor(turn) + 1) % tints.length]];
    const k = smooth((turn % 1) * 3 - 2);
    return { color: a.map((v, i) => (v + (b[i] - v) * k) * 0.72) as unknown as Rgb, pool: [0.36 + 0.06 * Math.sin(time * 0.13), 0.42 + 0.17 * Math.sin(time * 0.09 - 0.8)] };
  }

  /** `grain`: the size of one fine mark, as a part of the flower's square. */
  private paint(grain: number): void {
    const { pose, lean, time } = this;
    const { still } = this.opts;
    const breath = 0.5 + 0.5 * Math.sin((time * Math.PI * 2) / BREATH);
    this.painter.paint({
      open: Math.min(pose.open, 0.22 + 0.78 * this.bloom),
      loose: pose.loose,
      spin: pose.spin + 0.05 * Math.sin(time * 0.17) - 0.16 * lean[0],
      tilt: pose.tilt + 0.025 * Math.sin(time * 0.23 + 1) + 0.09 * lean[1],
      roll: pose.roll + 0.018 * Math.sin(time * 0.13 + 2) - 0.03 * lean[0],
      key: [pose.key[0] + 0.32 * lean[0], pose.key[1] - 0.22 * lean[1], pose.key[2]],
      fill: pose.fill,
      ember: pose.ember * (0.84 + 0.32 * breath),
      heed: this.heed,
      time,
      sway: still ? 0 : 1,
      grain,
      grown: this.grown,
      foot: this.box ? Math.min(3, Math.max(0.85, ((this.floor - this.box[1]) / this.box[2] - 0.5) * 2 * FIELD)) : 2,
    });
  }

  private warm(dt: number, asking: Asking): void {
    const { type, opts } = this;
    if (!type) return;
    const dpr = this.view[2];
    const { hand, flames, quiet, heed } = asking;
    this.hand = hand ? { x: hand.x, y: hand.y, power: damp(this.hand.power, hand.power, 3, dt) } : { ...this.hand, power: damp(this.hand.power, 0, 3, dt) };
    const inPixels = quiet.map((q) => q.map((v) => v * dpr) as unknown as Quiet);
    const glows: Glow[] = [];
    if (this.hand.power > 0.01) {
      const at = { x: this.hand.x * dpr, y: this.hand.y * dpr, color: CANDLE };
      // a candle: near it words can be read, and further off one only senses them
      glows.push({ ...at, reach: (opts.small ? 58 : 84) * dpr, power: this.hand.power }, { ...at, reach: (opts.small ? 170 : 330) * dpr, power: this.hand.power * 0.2 });
    }
    if (this.alive) {
      if (heed.length) this.murmur.hush(5);
      const said = this.murmur.step(dt, this.held, type, this.petals);
      if (said) glows.push(said);
    }
    this.loosen(Math.max(0, dt - this.ahead), asking);
    this.ahead = 0;
    flames.forEach((f, i) => {
      const flicker = opts.still ? 1 : 0.93 + 0.07 * Math.sin(this.time * (1.7 + 0.31 * i) + i * 2.1) * Math.sin(this.time * 0.9 + i);
      glows.push({ x: f.x * dpr, y: f.y * dpr, reach: 92 * dpr * flicker, power: 0.66 * flicker, color: FLAME });
    });
    this.warmth.step(dt, [type.squareW / 2, type.squareH], glows, inPixels, 26 * dpr);
  }

  /** The rose has opened, and is there to be seen. */
  private get alive(): boolean {
    return this.box !== null && this.pose.power > 0.3 && !this.opts.still && this.opening > 10;
  }

  /** Words come loose, and drift. Where nothing may move they are read where they stand. */
  private loosen(dt: number, { hand, picture, quiet }: Asking): void {
    const { type, box, opts } = this;
    if (!type || opts.still) return;
    const dpr = this.view[2];
    this.loose.step(dt, {
      // over a picture the words belong to the picture
      held: box ? this.held : picture ? null : this.bare,
      squares: type.squares,
      square: [type.squareW, type.squareH],
      petals: this.petals,
      ground: type.passages.get("ground") ?? null,
      unit: dpr,
      hand: hand ? { x: hand.x * dpr, y: hand.y * dpr } : null,
      flower: this.alive && box ? { x: box[0] * dpr, y: box[1] * dpr, size: box[2] * dpr } : null,
      quiet: quiet.map((q) => q.map((v) => v * dpr) as unknown as Quiet),
    });
  }

  /** Ask the graphics card what it just decided, without making it wait. */
  private peek(): void {
    const { gl } = this;
    const { squares } = this.writer;
    // a hand does not notice a few frames, and the answer is a whole page long
    this.sincePeek += 1;
    if (this.glance || !squares || !this.box || (this.sincePeek < 5 && this.held && !this.opts.still)) return;
    this.sincePeek = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, squares.frame);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, squares.w * squares.h * 4, gl.STREAM_READ);
    gl.readPixels(0, 0, squares.w, squares.h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (sync) this.glance = { sync, cols: squares.w, rows: squares.h };
  }

  /** …and hear the answer whenever it comes. */
  private listen(): void {
    const { gl, glance } = this;
    if (!glance) return;
    const state = gl.clientWaitSync(glance.sync, 0, 0);
    if (state === gl.TIMEOUT_EXPIRED) return;
    gl.deleteSync(glance.sync);
    this.glance = null;
    if (state === gl.WAIT_FAILED) return;
    const size = glance.cols * glance.rows * 4;
    const data = this.held?.data.length === size ? this.held.data : new Uint8Array(size);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.held = { cols: glance.cols, rows: glance.rows, data };
  }
}
