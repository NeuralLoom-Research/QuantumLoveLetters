// The pictures they typed among their words, and the bars they drew over what was
// censored. The characters stay as they were written; they are only wrapped, so
// that the page can take the glare off them (see .sign and .bar in prose.css).

/** An emoji as it shows: in colour of its own accord, asked to be, or a boxed digit. */
const EMOJI = "(?:[0-9#*]\\uFE0F?\\u20E3|(?:\\p{Emoji_Presentation}|\\p{Extended_Pictographic}\\uFE0F)(?:[\\u{1F3FB}-\\u{1F3FF}]|\\uFE0F|\\u200D\\p{Extended_Pictographic}\\uFE0F?)*)";
const BARS = "[\\u2588\\u2589\\u258A\\u2593\\u2592\\u2591]{2,}";

/**
 * Cut a text into runs, each plain, a sign, or a bar.
 * @param {string} text
 * @returns {{ text: string, is: "plain" | "sign" | "bar" }[]}
 */
export function runsOf(text) {
  const cut = new RegExp(`(${EMOJI}(?:${EMOJI})*)|(${BARS})`, "gu");
  /** @type {{ text: string, is: "plain" | "sign" | "bar" }[]} */
  const runs = [];
  let at = 0;
  for (const m of text.matchAll(cut)) {
    if (m.index > at) runs.push({ text: text.slice(at, m.index), is: "plain" });
    runs.push({ text: m[0], is: m[1] ? "sign" : "bar" });
    at = m.index + m[0].length;
  }
  if (at < text.length) runs.push({ text: text.slice(at), is: "plain" });
  return runs;
}

/**
 * The same, for a page that is already HTML: only what lies between tags is touched.
 * @param {string} html
 */
export const hushSigns = (html) =>
  html
    .split(/(<[^>]*>)/)
    .map((part) => (part.startsWith("<") ? part : runsOf(part).map((r) => (r.is === "plain" ? r.text : `<span class="${r.is}">${r.text}</span>`)).join("")))
    .join("");
