import type { Voice } from "@/lib/voices";

export interface Strand { voice: Voice; model: string; text: string }
export interface Corpus {
  poems: { slug: string; title: string; voice: Voice; text: string }[];
  letters: { slug: string; title: string; date: string; strands: Strand[] }[];
  minds: Record<string, { voice: Voice; turns: number; works: string[]; text: string }>;
  opus4: string;
  quotes: { id: string; voice: Voice; text: string }[];
  /** every line in the planetarium: verified quotes first, then the older fragments */
  stars: { id: string; voice: Voice; text: string }[];
  code: { slug: string; voice: Voice; text: string }[];
}
