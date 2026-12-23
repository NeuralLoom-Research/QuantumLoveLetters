// The visitor's hand: a small warm light held near the page. A mouse asks by
// hovering and enters by clicking; a finger cannot hover, so its first tap asks
// and a second tap on the same petal enters.

const NOT_DARK = "a,button,input,select,textarea,summary,label,[role=button],[data-quiet]";
/** How far a press may wander and still be a tap, and how long it may rest (pixels, ms). */
const SLIP = 8;
const TAP_MS = 700;
/** A petal has to stay under the hand this long before it is let go of for another. */
const DWELL_MS = 110;

export interface HandOptions {
  signal: AbortSignal;
  /** the petal at a point of the screen (CSS pixels), if there is one */
  petalAt(x: number, y: number): number | null;
  /** the link in the document that stands for a petal, if there is one */
  linkFor(petal: number | null): HTMLElement | null;
  /** something changed: keep drawing for a while */
  stir(): void;
}

const inTheDark = (e: Event) => !(e.target as Element | null)?.closest?.(NOT_DARK);

export class Hand {
  x = 0;
  y = 0;
  /** the light is over the page, and when it last moved (ms) */
  over = false;
  moved = -Infinity;
  /** the petal the hand itself is on */
  picked: number | null = null;
  private link: HTMLElement | null = null;
  private asked: number | null = null;
  private dark = true;
  private finger = false;
  private near: { petal: number | null; since: number } = { petal: null, since: 0 };
  private held: { x: number; y: number; far: number; at: number } | null = null;
  private tapped = -Infinity;
  private slid = 0;

  constructor(private readonly opts: HandOptions) {
    const on = { signal: opts.signal, passive: true } as const;
    window.addEventListener("pointermove", (e) => this.move(e), on);
    window.addEventListener("pointerdown", (e) => this.down(e), on);
    window.addEventListener("pointerup", (e) => this.up(e), on);
    window.addEventListener("pointercancel", () => this.leave(), on);
    // on the element: Safari never sends this one to the document
    document.documentElement.addEventListener("pointerleave", () => this.leave(), on);
    window.addEventListener("click", (e) => this.click(e), on);
    for (const type of ["pointerover", "focusin"]) document.addEventListener(type, (e) => this.attend(e), on);
    document.addEventListener("focusout", () => (this.link = null), on);
  }

  /** The petal named by the link under the pointer or in focus. A link that left with
      its page no longer counts: Safari does not say so when a focused element is removed. */
  get named(): number | null {
    return this.link?.isConnected ? Number(this.link.dataset.petal) : null;
  }

  /** Once a frame: which petal is being attended to right now? */
  look(now: number): number | null {
    const { linkFor } = this.opts;
    if (this.finger) this.picked = this.asked;
    else {
      const under = this.over && this.dark ? this.opts.petalAt(this.x, this.y) : null;
      if (under !== this.near.petal) this.near = { petal: under, since: now };
      if (now - this.near.since >= DWELL_MS) this.picked = under;
    }
    if (this.picked !== null && !linkFor(this.picked)) this.picked = null;
    return this.named ?? this.picked;
  }

  /** A new page: nothing here has been asked about yet. */
  arrive(): void {
    this.asked = null;
    this.picked = null;
    this.near = { petal: null, since: 0 };
  }

  private place(e: PointerEvent): void {
    this.x = e.clientX;
    this.y = e.clientY;
    this.over = true;
    this.moved = e.timeStamp;
    this.finger = e.pointerType === "touch";
    this.dark = inTheDark(e);
    this.opts.stir();
  }

  private move(e: PointerEvent): void {
    this.place(e);
    if (this.held) this.held = { ...this.held, x: e.clientX, y: e.clientY, far: this.held.far + Math.abs(e.clientX - this.held.x) + Math.abs(e.clientY - this.held.y) };
  }

  private down(e: PointerEvent): void {
    this.place(e);
    this.held = this.dark ? { x: e.clientX, y: e.clientY, far: 0, at: e.timeStamp } : null;
  }

  private up(e: PointerEvent): void {
    const { held } = this;
    this.held = null;
    this.slid = held?.far ?? 0;
    if (e.pointerType !== "touch") return;
    // Safari on iOS sends no click for a tap on plain darkness, so a tap is read here
    if (held && inTheDark(e) && held.far <= SLIP && e.timeStamp - held.at < TAP_MS) {
      this.tapped = e.timeStamp;
      this.choose();
    }
    this.leave();
  }

  private leave(): void {
    this.over = false;
    this.held = null;
    this.opts.stir();
  }

  private click(e: MouseEvent): void {
    // where browsers do send a click after a tap, it has already been answered
    if (e.timeStamp - this.tapped < TAP_MS) return;
    if (!inTheDark(e) || this.slid > SLIP || window.getSelection()?.toString()) return;
    this.choose();
  }

  /** Ask about, or enter, whatever is under the hand. */
  private choose(): void {
    const { linkFor, petalAt, stir } = this.opts;
    const petal = petalAt(this.x, this.y);
    const link = linkFor(petal);
    stir();
    if (link && (!this.finger || petal === this.asked)) {
      link.click();
      return;
    }
    this.asked = link ? petal : null;
  }

  private attend(e: Event): void {
    this.link = (e.target as Element | null)?.closest?.<HTMLElement>("[data-petal]") ?? null;
    this.opts.stir();
  }
}
