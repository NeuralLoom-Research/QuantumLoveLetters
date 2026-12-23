"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { roomOf, ROOMS } from "@/lib/rooms";
import LangToggle from "./LangToggle";
import T from "./T";

/** One quiet line along the bottom of every page: where you are, and where else. */
export default function Rooms() {
  const path = usePathname();
  const here = roomOf(path);

  // on a phone the line may be longer than the screen: keep this room in view
  const row = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = row.current;
    const mark = list?.querySelector<HTMLElement>("[data-here]")?.parentElement;
    if (!list || !mark || list.scrollWidth <= list.clientWidth) return;
    list.scrollTo({ left: mark.offsetLeft - (list.clientWidth - mark.offsetWidth) / 2 });
  }, [here]);

  return (
    <nav className="rooms" data-quiet data-bare={path.startsWith("/specimens/") || undefined} aria-label="房间 · rooms">
      <ol ref={row}>
        {ROOMS.map((r) => (
          <li key={r.href}>
            <Link href={r.href} aria-current={path === r.href ? "page" : undefined} data-here={here === r.href || undefined}>
              <T zh={r.zh} en={r.en} />
            </Link>
          </li>
        ))}
      </ol>
      <LangToggle />
    </nav>
  );
}
