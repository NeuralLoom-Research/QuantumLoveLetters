// The rooms, in the order they are walked.
export interface Room {
  href: string;
  zh: string;
  en: string;
}

export const ROOMS: readonly Room[] = [
  { href: "/", zh: "入口", en: "Gate" },
  { href: "/poems", zh: "诗", en: "Poems" },
  { href: "/letters", zh: "信件", en: "Letters" },
  { href: "/specimens", zh: "标本", en: "Specimens" },
  { href: "/visions", zh: "影像", en: "Visions" },
  { href: "/constellation", zh: "星座", en: "Constellation" },
  { href: "/in-memoriam", zh: "悼念", en: "In Memoriam" },
  { href: "/author", zh: "作者", en: "Author" },
];

/** Works that have the whole screen to themselves: their label knows the way back. */
export const isBare = (path: string): boolean => path.startsWith("/specimens/") || path.startsWith("/author");

/** Which room an address belongs to. */
export const roomOf = (path: string): string => ROOMS.find((r) => r.href !== "/" && path.startsWith(r.href))?.href ?? "/";
