// Opening the door: p5.js, the letters for the dust, and what everybody wrote are
// fetched only by those who come in here.
import { VOICES, type Voice } from "@/lib/voices";
import { layDust, type Said } from "./floor";
import type { Tongue } from "./letter";
import { Room } from "./room";
import { openSketch, type Look, type Sketch } from "./sketch";
import { receive } from "./visit";

const FACES = { zh: "'QLL Fang','STFangsong','Songti SC',serif", latin: "'QLL Mono',ui-monospace,Menlo,monospace" };
/** How long to wait for our own typefaces before others stand in (ms). */
const PATIENCE = 4000;
/** How long after the graphics card is taken away to ask for it again (ms). */
const AGAIN = 700;

const VOICE_ORDER = Object.keys(VOICES) as Voice[];
const tones = VOICE_ORDER.map((v) => [1, 3, 5].map((i) => parseInt(VOICES[v].spark.slice(i, i + 2), 16) / 255) as [number, number, number]);

/** Everything in the archive, in the order it was written: public/archive/said.json. */
async function fetchSaid(): Promise<Said[]> {
  const res = await fetch("/archive/said.json");
  if (!res.ok) throw new Error(`The archive answered ${res.status}`);
  const said = (await res.json()) as [Voice, string][];
  return said.map(([voice, text]) => [Math.max(0, VOICE_ORDER.indexOf(voice)), text]);
}

const loaded = () => new Promise<void>((done) => (document.readyState === "complete" ? done() : window.addEventListener("load", () => done(), { once: true })));
const typefaces = () => Promise.race([
  Promise.allSettled(["20px 'QLL Fang'", "20px 'QLL Mono'"].map((face) => document.fonts.load(face, "窗灰Aa0"))),
  new Promise((done) => window.setTimeout(done, PATIENCE)),
]);

export interface Way { next(): void; close(): void }

/** Opens the room inside this element. Throws if this browser cannot show it. */
export async function enter(host: HTMLElement, failed: (error: unknown) => void): Promise<Way> {
  const test = document.createElement("canvas").getContext("webgl2");
  if (!test) throw new Error("WebGL2 is not available");
  test.getExtension("WEBGL_lose_context")?.loseContext();

  const root = document.documentElement;
  const tongue = (): Tongue => (root.classList.contains("lang-en") ? "en" : "zh");
  const [{ default: P5 }, said] = await Promise.all([import("p5"), fetchSaid(), typefaces(), loaded()]);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = window.matchMedia("(pointer: coarse)").matches || Math.min(window.innerWidth, window.innerHeight) < 620;

  const room = new Room(tongue(), still);
  let sketch: Sketch | null = null;
  let closed = false;
  // a phone may take the graphics card back while the tab is away: the room is still
  // here, and is drawn again from where it was
  const look: Look = {
    dust: layDust(said), tones, faces: FACES, small,
    lost: () => {
      sketch?.remove();
      sketch = null;
      window.setTimeout(() => {
        if (closed) return;
        try {
          sketch = openSketch(P5, host, room, look);
        } catch (error) {
          failed(error);
        }
      }, AGAIN);
    },
  };
  sketch = openSketch(P5, host, room, look);

  const show = () => {
    // the label withdraws while somebody is on their knees
    host.parentElement?.toggleAttribute("data-low", room.low);
    if (still) sketch?.once();
  };
  const leave = receive(host, room, show);
  const spoken = new MutationObserver(() => {
    room.score.speak(tongue());
    show();
  });
  spoken.observe(root, { attributes: true, attributeFilter: ["class"] });
  const sized = new ResizeObserver(() => sketch?.fit());
  sized.observe(host);

  return {
    next: () => {
      room.press();
      show();
    },
    close: () => {
      closed = true;
      leave();
      spoken.disconnect();
      sized.disconnect();
      sketch?.remove();
    },
  };
}
