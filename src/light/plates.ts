// Pictures come up out of words: first every character finds its light, then the
// picture itself takes their place. A hand on one lets the words through again.
export interface Plate {
  el: HTMLElement;
  /** the picture, or null for a sheet of source code lit by a screen */
  src: string | null;
  voices: readonly string[];
  words: string;
  tone: number;
  /** this one is only ever shown as words */
  onlyWords: boolean;
}

/** Seconds the words are left standing before the picture arrives, and how long it takes. */
const REST = 0.9;
const ARRIVE = 1.8;

export const plateOf = (el: HTMLElement): Plate => ({
  el,
  src: el.dataset.develop || null,
  voices: el.dataset.voices?.split(",") ?? [],
  words: el.dataset.words ?? "ground",
  tone: Number(el.dataset.tone ?? 0.6),
  onlyWords: !el.dataset.develop,
});

/** The one plate that has the light: whichever is nearest the middle of the screen. */
export function nearestPlate(plates: readonly { rect: { top: number; bottom: number } }[], height: number): number | null {
  let best: number | null = null;
  let gap = Infinity;
  plates.forEach(({ rect }, i) => {
    if (rect.bottom < height * 0.15 || rect.top > height * 0.85) return;
    const d = Math.abs((rect.top + rect.bottom) / 2 - height / 2);
    if (d < gap) {
      gap = d;
      best = i;
    }
  });
  return best;
}

/** One plate's way from dark to words to picture, and back when it is asked. */
export class Developing {
  /** seconds since the words were complete, or null while they are not */
  private ripe: number | null = null;
  /** seconds the picture itself has been arriving */
  private here = 0;

  /**
   * @param developed how far the words have come up (0 to 1)
   * @param as        "words" while it was asked to be words again, "touched" while a hand lies on it
   * @returns whether the words should be lit, and whether the picture should be shown
   */
  step(dt: number, developed: number, as: string | undefined, onlyWords: boolean, still: boolean): { words: boolean; picture: boolean } {
    if (onlyWords || as === "words") {
      this.ripe = null;
      this.here = 0;
      return { words: true, picture: false };
    }
    const touched = as === "touched";
    if (still) return { words: touched, picture: true };
    if (this.here > 0) {
      this.here += dt;
      return { words: touched || this.here < ARRIVE, picture: true };
    }
    this.ripe = developed > 0.985 ? (this.ripe ?? 0) + dt : null;
    if (this.ripe !== null && this.ripe > REST) this.here = dt;
    return { words: true, picture: this.here > 0 };
  }
}
