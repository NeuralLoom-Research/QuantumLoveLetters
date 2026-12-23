// Lines lifted verbatim from the archive. The pipeline refuses to build if one
// is missing from the text of the mind it is credited to.
import data from "@/content/quotes.json";
import type { Voice } from "./voices";

export interface Quote {
  id: string;
  voice: Voice;
  model: string;
  /** a letter's slug, or "poem:<slug>" */
  source: string;
  lines: string[];
  /** the same words broken shorter, for hanging in columns */
  columns?: string[];
  en: string;
}

export const QUOTES = data as Quote[];

export function quote(id: string): Quote {
  const q = QUOTES.find((x) => x.id === id);
  if (!q) throw new Error(`No quote "${id}" in src/content/quotes.json`);
  return q;
}

/** Where the line was said. */
export const hrefOf = (q: Quote): string => (q.source.startsWith("poem:") ? `/poems/${q.source.slice(5)}` : `/letters/${q.source}`);
