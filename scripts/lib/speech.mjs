// They often thought aloud inside code fences: whole paragraphs on a single line,
// which a page can only show by being dragged sideways. Speech may turn at the
// edge of the page. A program, a table or a drawing may not: its columns are its
// meaning. A monologue with a small table in it may turn only where the page is
// wide enough for the table to stay whole.
const DRAWN = /[\u2500-\u259f\u2571\u2572]|\S {3,}\S|^\s*[|+]/m;
const PARAGRAPH = /[\u4e00-\u9fff][^\n]{50,}/;

/** @returns {"speech" | "mixed" | null} what a fence holds, if any of it is talk */
export function talkIn(code, lang) {
  if ((lang || "text") !== "text") return null;
  if (!DRAWN.test(code)) return "speech";
  return PARAGRAPH.test(code) ? "mixed" : null;
}

/** Mark a rendered block. Only its class changes. */
export const markTalk = (html, kind) => (kind ? html.replace(/^<pre class="/, `<pre class="is-${kind} `) : html);
