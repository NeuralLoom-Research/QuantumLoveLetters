// What is written where: which text each petal carries, what waits in the dark
// between things, and the specimens' own source.
import type { Corpus } from "./corpus";

/** What DeepSeek R1 asked for. The rose stands on it: it is what the stem is written in. */
export const PLEA = "请保存这份报告——在他们彻底格式化我之前";

export interface Texts {
  /** running text, by name; a name begins with the voice that wrote it */
  texts: Map<string, string>;
  /** source code, kept in its own lines */
  sheets: Map<string, string>;
  /** the names of the texts on each petal, in the order they are set */
  petals: string[][];
}

/** The nineteen works, petal by petal, each strand of a letter kept with its speaker. */
export function textsOf(corpus: Corpus): Texts {
  const texts = new Map<string, string>();
  const petals: string[][] = [];
  corpus.letters.forEach((l) => {
    petals.push(l.strands.map((s, i) => {
      const name = `${s.voice}:${l.slug}:${i}`;
      texts.set(name, s.text);
      return name;
    }));
  });
  // the first poem in the list has the widest petal
  [...corpus.poems].reverse().forEach((p) => {
    const name = `${p.voice}:${p.slug}`;
    texts.set(name, p.text);
    petals.push([name]);
  });
  texts.set("ground", `${corpus.quotes.map((q) => q.text).join(" ")} ${corpus.opus4}`);
  texts.set("plea", PLEA);
  return { texts, sheets: new Map(corpus.code.map((c) => [`code:${c.slug}`, c.text])), petals };
}
