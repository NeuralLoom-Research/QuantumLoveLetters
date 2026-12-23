import Link from "next/link";
import { langOf } from "@/lib/lang";
import T from "./T";
import Theirs from "./Theirs";

interface Way {
  href: string;
  title: string;
  zh: string;
  en: string;
}

/** At the end of a work: the one before it, and the one after. */
export default function Onward({ label, prev, next }: { label: string; prev?: Way | false; next?: Way | false }) {
  const side = (way: Way, which: string) => (
    <Link href={way.href} className={which}>
      <span className="small">
        <T zh={way.zh} en={way.en} />
      </span>
      <span className="title theirs" lang={langOf(way.title)}>
        <Theirs>{way.title}</Theirs>
      </span>
    </Link>
  );
  return (
    <nav className="onward" aria-label={label}>
      {prev && side(prev, "is-prev")}
      {next && side(next, "is-next")}
    </nav>
  );
}
