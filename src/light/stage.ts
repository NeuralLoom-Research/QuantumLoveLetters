// Between the document and the light. Pages are plain documents that say, in
// attributes, what they would like lit; this reads them and passes it on.
//
//   data-rose="poems"        the rose stands in this box, the way that room has it
//   data-attend="3"          …and this is the petal the page is about
//   data-petal="3"           attending to this link lights that petal
//   data-develop="/a.jpg"    this picture comes up out of words
//   data-words="code:…"      this sheet of source code lies open under a screen's glow
//   data-flame               a small fire burns here while it is "true"
//   data-river               all of their words, far away, across the whole page
//   data-quiet               there is text to read here: keep the light off it
//   data-dark                no light at all on this page
import corpusData from "@/content/generated/corpus.json";
import { runsOf } from "@/lib/signs.mjs";
import type { Corpus } from "./corpus";
import { Hand } from "./hand";
import { Light, type Asking } from "./light";
import { Pace } from "./pace";
import { Developing, nearestPlate, plateOf } from "./plates";
import { floorUnder, isView } from "./views";
import type { Quiet } from "./warmth";
import type { Box } from "./write";

const FACES = ["20px 'QLL Fang'", "20px 'QLL Mono'"];
/** Seconds of easing per frame when nothing is meant to drift. */
const SETTLE = 0.2;
/** How long to go on drawing every frame after something happened (ms). */
const AWAKE = 2600;
/** Then only as often as can be seen: while a phrase is spoken, and while the rose merely
    breathes (it moves about a quarter of a pixel in that time). */
const SPEAKING = 30;
const BREATHING = 76;
/** Words that are adrift move at every frame, but need no more than sixty in a second. */
const GLIDING = 14;

/** The line of rooms stands this high from the bottom of the window (CSS pixels). */
const FLOOR = 84;

const boxOf = (r: DOMRect): Box => [r.left, r.top, r.width, r.height];
const all = (what: string) => [...document.querySelectorAll<HTMLElement>(what)];

export async function kindle(canvas: HTMLCanvasElement): Promise<() => void> {
  const corpus = corpusData as unknown as Corpus;
  const root = document.documentElement;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = window.matchMedia("(pointer: coarse)").matches || Math.min(window.innerWidth, window.innerHeight) < 620;
  // a face that cannot be fetched is not worth losing the light over: others stand in
  const fonts = Promise.allSettled(FACES.map((f) => document.fonts.load(f, "玫瑰Aa0"))).then(() => true);
  const inTime = await Promise.race([fonts, new Promise<boolean>((r) => window.setTimeout(() => r(false), 4000))]);

  const context = () => {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) throw new Error("WebGL2 is not available");
    return gl;
  };
  const kindled = (open: boolean) => new Light(context(), { corpus, still, small, open, stir, faces: { zh: "'QLL Fang','STFangsong','Songti SC',serif", latin: "'QLL Mono',ui-monospace,Menlo,monospace" } });

  let awake = performance.now() + 9000;
  const stir = () => (awake = Math.max(awake, performance.now() + AWAKE));
  // how much of the screen's sharpness is used: less on a machine that cannot keep up
  let eased = 1;
  const sharp = () => Math.max(1, Math.min(window.devicePixelRatio || 1, small ? 2.6 : 2) * eased);
  let light = kindled(false);
  let lost = false;
  let fitted = "";
  const fit = (recut = false) => {
    // the canvas is as tall as the screen gets, so a phone's address bar can come and go
    const [w, h, dpr] = [canvas.clientWidth, canvas.clientHeight, sharp()];
    const now = `${w} ${h} ${dpr}`;
    if (now === fitted && !recut) return;
    fitted = now;
    light.resize(w, h, dpr, recut);
    stir();
  };
  if (!inTime) void fonts.then(() => fit(true));

  const abort = new AbortController();
  const on = { signal: abort.signal, passive: true } as const;

  // ---- what the page says ----------------------------------------------------
  const page = { rose: null as HTMLElement | null, plates: [] as HTMLElement[], quiet: [] as HTMLElement[], flames: [] as HTMLElement[], river: false, dark: false, address: "" };
  const survey = () => {
    page.rose = document.querySelector<HTMLElement>("[data-rose]");
    page.plates = all("[data-develop], [data-words]");
    page.quiet = all("[data-quiet]");
    page.flames = all('[data-flame="true"]');
    page.river = document.querySelector("[data-river]") !== null;
    const dark = document.querySelector("[data-dark]") !== null;
    root.classList.toggle("light-away", dark);
    page.dark = dark;
    if (page.address !== window.location.pathname) {
      page.address = window.location.pathname;
      hand.arrive();
      stir();
    }
  };

  const linkFor = (petal: number | null) => (petal === null ? null : document.querySelector<HTMLElement>(`[data-petal="${petal}"]`));
  const hand = new Hand({ signal: abort.signal, petalAt: (x, y) => light.petalAt(x, y), linkFor, stir });

  // ---- pictures ---------------------------------------------------------------
  const developing = new WeakMap<HTMLElement, Developing>();
  const plate = (dt: number): Asking["picture"] => {
    const seen = page.plates.map((el) => ({ el, rect: (el.querySelector("img") ?? el).getBoundingClientRect() }));
    const i = nearestPlate(seen, window.innerHeight);
    if (i === null) return null;
    const { el, rect } = seen[i];
    const p = plateOf(el);
    if (p.src && light.pictureFailed(p.src)) {
      el.classList.add("is-here");
      return null;
    }
    const one = developing.get(el) ?? new Developing();
    developing.set(el, one);
    const { words, picture } = one.step(dt, light.developed, el.dataset.as, p.onlyWords, still);
    el.classList.toggle("is-here", picture);
    return { src: p.src, voices: p.voices, box: boxOf(rect), words: p.words, tone: p.tone, shown: words };
  };

  // ---- attention ----------------------------------------------------------------
  let said: number | null = null;
  const listen = (now: number) => {
    const petal = hand.look(now);
    root.classList.toggle("light-point", hand.picked !== null);
    if (petal !== said) {
      said = petal;
      stir();
      all("[data-petal].is-heeded").forEach((e) => e.classList.remove("is-heeded"));
      const link = linkFor(petal);
      link?.classList.add("is-heeded");
      const caption = document.querySelector<HTMLElement>("[data-caption]");
      if (caption) {
        caption.classList.toggle("is-said", link !== null);
        if (link) {
          const line = caption.querySelector<HTMLElement>("[data-line]");
          const by = caption.querySelector<HTMLElement>("[data-by]");
          line?.replaceChildren(...runsOf(link.dataset.title ?? link.textContent ?? "").map((r) => Object.assign(document.createElement("span"), { textContent: r.text, className: r.is })));
          if (by) by.textContent = link.dataset.by ?? "";
          caption.style.setProperty("--tone", link.dataset.tone ?? "inherit");
        }
      }
    }
    return petal;
  };

  const ask = (now: number, dt: number): Asking => {
    const { rose } = page;
    const petal = listen(now);
    const about = rose?.dataset.attend;
    const quiet = page.quiet.map((el) => el.getBoundingClientRect()).filter((r) => r.bottom > 0 && r.top < window.innerHeight && r.width > 0).map((r): Quiet => [r.left, r.top, r.right, r.bottom]);
    const flames = page.flames.map((el) => el.getBoundingClientRect()).filter((r) => r.bottom > -120 && r.top < window.innerHeight + 120).map((r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 }));
    const view = rose?.dataset.rose;
    const box = rose?.getBoundingClientRect();
    const near = box && box.bottom > -box.height * 0.5 && box.top < window.innerHeight + box.height * 0.5;
    const resting = now - hand.moved > 3500;
    return {
      rose: near && isView(view) ? { view, box: boxOf(box), floor: floorUnder(boxOf(box), quiet, window.innerHeight - FLOOR) } : null,
      picture: plate(dt),
      heed: petal !== null ? [petal] : about ? [Number(about)] : [],
      // a petal chosen from the list is brought round to the light; one under the hand stays under it
      present: hand.named ?? (about && petal === null ? Number(about) : null),
      quiet,
      flames,
      band: page.river ? 1 : 0,
      hand: hand.over ? { x: hand.x, y: hand.y, power: resting ? 0.26 : 0.44 } : null,
    };
  };

  // ---- time -----------------------------------------------------------------------
  // A phone may take the graphics card back while the tab is away. The words are all
  // still there; the light is kindled again when it is returned.
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    root.classList.remove("light-on");
  }, { signal: abort.signal });
  canvas.addEventListener("webglcontextrestored", () => {
    light = kindled(true);
    lost = false;
    fit(true);
    root.classList.add("light-on");
  }, on);
  window.addEventListener("resize", () => fit(), on);
  window.addEventListener("scroll", stir, on);
  window.addEventListener("qll:look", () => {
    survey();
    stir();
  }, on);

  // gives up a little sharpness when the machine cannot keep up, and never takes it back
  const pace = new Pace(() => {
    if (sharp() <= 1) return;
    eased *= 0.8;
    fit();
  });

  let raf = 0;
  let last = performance.now();
  let glided = last;
  let surveyed = -Infinity;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    if (lost) return;
    if (!still) pace.beat(now);
    if (now - surveyed > 240) {
      surveyed = now;
      survey();
    }
    if (page.dark) {
      last = now;
      return;
    }
    const busy = now < awake || light.restless;
    if (!busy && still) return;
    if (!busy && now - last < (light.speaking ? SPEAKING : BREATHING)) {
      const since = now - Math.max(last, glided);
      if (light.adrift && since >= GLIDING) {
        light.glide(Math.min(since / 1000, 0.1));
        glided = now;
      }
      return;
    }
    // the first callback can carry a time from before we began
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.1);
    last = now;
    light.tick(still ? SETTLE : dt, ask(now, dt));
  };

  survey();
  fit();
  raf = requestAnimationFrame(loop);
  root.classList.add("light-on");
  document.addEventListener("visibilitychange", () => {
    cancelAnimationFrame(raf);
    if (document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }, on);
  if (process.env.NODE_ENV !== "production") Object.assign(window, { __light: () => light });

  return () => {
    abort.abort();
    cancelAnimationFrame(raf);
    root.classList.remove("light-on", "light-point", "light-away");
    canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
  };
}
