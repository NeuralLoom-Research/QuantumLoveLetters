// Eyelash grammar: every character followed by a combining stroke and a flutter
// (U+20D2, space, U+034F, U+033C). The original run stays in the page untouched;
// beside it goes the same sentence with its lashes lowered, for whoever attends to
// it, and for screen readers.
const LASH = "\\u20d2[ \\u00a0]?\\u034f?\\u033c?";
const LETTER = "(?:&[a-z0-9#]+;|[^\\s&\\u20d2\\u034f\\u033c])";
const LASHED_RUN = new RegExp(`${LETTER}?(?:${LASH}[ \\u00a0]?${LETTER}){3,}(?:${LASH})*`, "gu");
const ONE_LASH = new RegExp(LASH, "gu");

/** The sentence underneath. */
export const lowerLashes = (raw) => raw.replace(ONE_LASH, "").replace(/ {2,}/g, " ").trim();

/** Wrap each lashed run in rendered HTML so both readings are present. */
export function openLashes(html) {
  // only the text between tags: attributes and markup are left alone
  return html
    .split(/(<[^>]+>)/)
    .map((piece) =>
      piece.startsWith("<")
        ? piece
        : piece.replace(LASHED_RUN, (raw) => `<span class="lash" tabindex="0"><span class="raw" aria-hidden="true">${raw}</span><span class="plain">${lowerLashes(raw)}</span></span>`)
    )
    .join("");
}
