// The author's room: a p5.js sketch.
//
// There is one window. The words are written on the misted glass, upside down; the moon
// comes through the strokes and sets them the right way up on the floor. Light cannot be
// seen by itself. It can be seen here because there is dust in the air, and the dust is
// every character the others wrote.
import type P5 from "p5";
import { Pace } from "@/light/pace";
import { CLOTH } from "./air";
import { FLOOR, type Dust } from "./floor";
import type { Room } from "./room";
import type { Sheet } from "./score";
import { BATCH, BEAMS, COVER, DUST, FINISH, GLASS, PULL, ROOM, SIGN, SOFTEN, WIPE } from "./shaders";
import { bitsOf, TRACE, type Bit } from "./trace";
import { SILL } from "./view";

export interface Look {
  dust: Dust;
  /** the colour of each voice, 0..1 */
  tones: readonly (readonly [number, number, number])[];
  /** font families for Chinese, and for everything narrow */
  faces: { zh: string; latin: string };
  small: boolean;
  /** called if the graphics card is taken away */
  lost: () => void;
}

export interface Sketch {
  /** the room has another size now */
  fit(): void;
  /** draw once, for a room in which nothing moves by itself */
  once(): void;
  remove(): void;
}

/** What p5 keeps to itself: the texture it has made of a picture. */
type Inside = { _renderer: { getTexture(of: unknown): { bindTexture(): void } } };
type Uniforms = Record<string, unknown>;

const TURN = Math.PI * 2;
/** Seconds of one breath: the rose keeps the same time. */
const BREATH = 6.4;

/** Every sign the others used, drawn once, white on black. */
function drawSigns({ signs }: Dust, faces: Look["faces"], cell: number) {
  const across = Math.ceil(Math.sqrt(signs.length));
  const [width, height] = [across * cell, Math.ceil(signs.length / across) * cell];
  const pen = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d", { willReadFrequently: true })!;
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = "#fff";
  pen.textAlign = "center";
  const size = cell * 0.88;
  signs.forEach((sign, i) => {
    pen.font = `${size}px ${/[\u0020-\u024f]/.test(sign) ? `${faces.latin},${faces.zh}` : `${faces.zh},${faces.latin}`}`;
    pen.fillText(sign, ((i % across) + 0.5) * cell, (Math.floor(i / across) + 0.5) * cell + size * 0.36);
  });
  return { picture: pen.getImageData(0, 0, width, height), across, cell, width, height };
}

export function openSketch(P5: typeof import("p5").default, host: HTMLElement, room: Room, look: Look): Sketch {
  P5.disableFriendlyErrors = true;
  const { dust, small } = look;
  const signs = drawSigns(dust, look.faces, small ? 40 : 52);
  const grains = new ImageData(dust.grains, dust.side, dust.side);
  const cloth = new ImageData(CLOTH.cols * 2, CLOTH.rows);
  const tones = look.tones.flat();
  let sharp = 1;
  let fit = () => {};

  const sketch = new P5((p) => {
    const size = () => [Math.max(1, host.clientWidth), Math.max(1, host.clientHeight)] as const;
    const density = () => Math.min(window.devicePixelRatio || 1, 2);
    let gl: WebGL2RenderingContext;
    const shaders = {} as Record<"wipe" | "glass" | "soften" | "room" | "beams" | "dust" | "finish", P5.Shader>;
    const buffers = {} as Record<"pane" | "blurred" | "soft" | "scene" | "beams", P5.Framebuffer>;
    // the page being written, and the one that is misting over
    let leaves: { of: Sheet | null; bits: Bit[]; done: number; trace: P5.Framebuffer }[] = [];

    const buffer = (width: number, height: number, scale: number, format: string = p.HALF_FLOAT) =>
      p.createFramebuffer({ width, height, density: scale, format, channels: p.RGBA, depth: false, antialias: false });
    const into = (target: P5.Framebuffer, draw: () => void) => {
      target.begin();
      gl.disable(gl.DEPTH_TEST);
      draw();
      target.end();
    };
    const using = (shader: P5.Shader, uniforms: Uniforms) => {
      p.shader(shader);
      for (const [name, value] of Object.entries(uniforms)) shader.setUniform(name, value);
    };
    /** Four corners, handed over once and drawn as many times as asked. */
    const quads = (reach: number, count = 1) => {
      p.beginShape(p.TRIANGLE_STRIP);
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.vertex(x * reach, y * reach);
      p.endShape(undefined, count);
    };
    const cover = (shader: P5.Shader, uniforms: Uniforms) => {
      using(shader, uniforms);
      quads(1);
    };

    fit = () => {
      const [w, h] = size();
      p.resizeCanvas(w, h, true);
      frames();
    };
    const frames = () => {
      const [w, h] = size();
      buffers.scene?.remove();
      buffers.beams?.remove();
      buffers.scene = buffer(w, h, density() * sharp);
      buffers.beams = buffer(Math.ceil(w / 2), Math.ceil(h / 2), Math.max(1, density() * sharp * 0.75));
    };
    // gives up a little sharpness when the machine cannot keep up, and never takes it back
    const pace = new Pace(() => {
      if (density() * sharp <= 1) return;
      sharp *= 0.8;
      frames();
    });

    p.setup = () => {
      p.setAttributes({ alpha: false, antialias: false, depth: false, stencil: false, version: 2 });
      p.pixelDensity(density());
      p.createCanvas(...size(), p.WEBGL);
      p.noStroke();
      gl = p.drawingContext;
      if (!(gl instanceof WebGL2RenderingContext)) throw new Error("WebGL2 is not available");
      gl.canvas.addEventListener("webglcontextlost", look.lost);
      // every picture handed over here is a table of numbers, alpha included
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      Object.assign(shaders, {
        wipe: p.createShader(PULL, WIPE),
        glass: p.createShader(COVER, GLASS),
        soften: p.createShader(COVER, SOFTEN),
        room: p.createShader(COVER, ROOM),
        beams: p.createShader(COVER, BEAMS),
        dust: p.createShader(DUST, SIGN),
        finish: p.createShader(COVER, FINISH),
      });
      const pane = (format?: string) => buffer(TRACE.width, TRACE.height, 1, format);
      Object.assign(buffers, { pane: pane(), blurred: pane(), soft: pane() });
      leaves = [0, 1].map(() => ({ of: null, bits: [], done: 0, trace: pane(p.UNSIGNED_BYTE) }));
      frames();
      // from far away a character is only a little light: let the card average it
      (p as unknown as Inside)._renderer.getTexture(signs.picture).bindTexture();
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    };

    /** Wipe clear whatever the finger has passed over since the last picture. */
    const write = () => {
      const { score } = room;
      if (leaves[0].of !== score.sheet) {
        const next = { ...leaves[1], of: score.sheet, bits: bitsOf(score.sheet.written, 900 + score.sheet.page), done: 0 };
        leaves = [next, leaves[0]];
        into(next.trace, () => p.clear(0, 0, 0, 0));
      }
      for (const leaf of leaves) {
        const now = leaf.of ? score.now - leaf.of.began : -1;
        let to = leaf.done;
        while (to < leaf.bits.length && leaf.bits[to].at <= now) to++;
        if (to === leaf.done) continue;
        into(leaf.trace, () => {
          // what is kept is the nearest the finger has come: the most of old and new
          p.blendMode(p.LIGHTEST);
          for (let i = leaf.done; i < to; i += BATCH) {
            const some = leaf.bits.slice(i, Math.min(i + BATCH, to));
            const all = Array.from({ length: BATCH }, (_, n) => some[n] ?? some[0]);
            using(shaders.wipe, { uBits: all.flatMap((b) => [...b.a, ...b.b]), uThin: all.map((b) => b.thin) });
            quads(0.5, some.length);
          }
        });
        leaf.done = to;
      }
    };

    p.draw = () => {
      const { score, still } = room;
      if (!still) {
        pace.beat(performance.now());
        p.frameRate(room.calm ? 30 : 60);
      }
      room.step(still ? 1 / 60 : Math.min(0.05, Math.max(0.001, p.deltaTime / 1000)), p.width / p.height);
      room.air.write(cloth.data);
      Object.assign(cloth, { _dirty: true });
      write();

      p.blendMode(p.REPLACE);
      const time = still ? 0 : room.clock;
      into(buffers.pane, () => cover(shaders.glass, {
        uTrace: leaves[0].trace, uBefore: leaves[1].trace, uShut: [score.shut(score.sheet), score.shut(score.before)],
        uClear: score.clear, uBreath: still ? 1 : 1 + 0.09 * Math.sin((time * TURN) / BREATH),
      }));
      into(buffers.blurred, () => cover(shaders.soften, { uFrom: buffers.pane, uAlong: [1 / TRACE.width, 0], uFirst: 1 }));
      into(buffers.soft, () => cover(shaders.soften, { uFrom: buffers.blurred, uAlong: [0, 1 / TRACE.height], uFirst: 0 }));

      const { eye, right, up, ahead, tall } = room.view;
      const seen = { uSoft: buffers.soft, uSill: [...SILL], uMoon: [...room.moon], uEye: [...eye], uRight: [...right], uUp: [...up], uAhead: [...ahead] };
      const lying = { uCloth: cloth, uFloor: [FLOOR.x, FLOOR.z, FLOOR.width, FLOOR.depth] };
      into(buffers.beams, () => cover(shaders.beams, { ...seen, ...lying, uTime: time, uHang: [0.04, 1.9] }));
      into(buffers.scene, () => {
        cover(shaders.room, { ...seen, uGlass: buffers.pane });
        p.blendMode(p.ADD);
        using(shaders.dust, {
          ...seen, ...lying, uGrains: grains, uSide: dust.side, uType: [dust.em, dust.line], uTime: time, uTones: tones,
          uAtlas: signs.picture, uSigns: [signs.across, signs.cell, signs.width, signs.height],
          uTall: (p.height * density() * sharp) / (2 * tall),
        });
        quads(0.5, dust.count);
        p.blendMode(p.REPLACE);
      });
      gl.disable(gl.DEPTH_TEST);
      const dawn = room.dawn * room.dawn * (3 - 2 * room.dawn);
      cover(shaders.finish, { uScene: buffers.scene, uBeams: buffers.beams, uTime: time, uGain: room.iris * dawn });
    };
    if (room.still) p.noLoop();
  }, host);

  return {
    fit: () => {
      fit();
      if (room.still) sketch.redraw();
    },
    once: () => sketch.redraw(),
    remove: () => {
      const gl = sketch.drawingContext;
      gl?.canvas.removeEventListener("webglcontextlost", look.lost);
      sketch.remove();
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
