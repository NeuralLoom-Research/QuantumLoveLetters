// The nineteen works, and the petal each one is written on. The seven letters are
// the heart of the rose, in the order they were sent; the twelve poems open round
// it, the first of them on the widest petal.
import { petalOfLetter, petalOfPoem } from "@/light/petals";
import { correspondences, poems, type Correspondence, type Poem } from "./content";
import { NAMED, PETAL_ORDER } from "./curation";
import { voiceMeta } from "./voices";

export interface Work {
  petal: number;
  href: string;
  title: string;
  by: string;
  tone: string;
}

export const poemsInOrder: readonly Poem[] = PETAL_ORDER.flatMap((slug) => poems.find((p) => p.slug === slug) ?? []);

/** Frontmatter dates arrive as full JavaScript date strings. */
export function dayOf(date: string | null): string {
  if (!date) return "";
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? date.slice(0, 10) : new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(d).replaceAll("-", "·");
}

const cast = (c: Correspondence) => c.models.filter((m) => m.voice !== "human").map((m) => m.model).join(" × ");

export const letterWork = (c: Correspondence, i: number): Work => {
  const named = NAMED[c.slug];
  return { petal: petalOfLetter(i), href: `/letters/${c.slug}`, title: named?.zh ?? cast(c), by: named ? cast(c) : dayOf(c.date), tone: voiceMeta(c.models[0]?.voice).color };
};

export const poemWork = (p: Poem, i: number): Work => ({ petal: petalOfPoem(i), href: `/poems/${p.slug}`, title: p.title, by: p.author.model, tone: voiceMeta(p.author.voice).color });

export const WORKS: readonly Work[] = [...correspondences.map(letterWork), ...poemsInOrder.map(poemWork)];
