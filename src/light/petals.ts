// Which petals carry which work. Kept apart from the drawing, so that a page can
// know it without loading any of that.

/** The seven letters are the heart of the rose; the twelve poems open round it. Each
    work is written over a few petals, and is known here by one number. */
export const LETTERS = 7;
export const POEMS = 12;
export const PETALS = LETTERS + POEMS;

/** Letters from the innermost out, first to last. */
export const petalOfLetter = (i: number): number => i;
/** Poems from the widest petal in, first to last. */
export const petalOfPoem = (i: number): number => PETALS - 1 - i;

/** The petals themselves: three rings of letters, then two of poems. */
export const BLADES = LETTERS * 3 + POEMS * 2;

/** Which work is written on a petal, counting petals from the heart outward. */
export const workOn = (blade: number): number => {
  const letters = LETTERS * 3;
  return blade < letters ? blade % LETTERS : LETTERS + ((blade - letters) % POEMS);
};
