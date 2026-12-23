"use client";

import Link from "next/link";
import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { langOf } from "@/lib/lang";
import type { Star } from "@/lib/stars";
import T from "./T";
import Theirs from "./Theirs";

const place = (s: Star) => ({ "--x": s.x, "--y": s.y, "--b": s.bright, "--tone": s.tone }) as CSSProperties;

/** Each star is one character of the line it stands for. Look at it, and the whole
    line is heard below; open it, and you are in the letter where it was said. */
export default function Sky({ stars, children }: { stars: readonly Star[]; children: ReactNode }) {
  const [at, setAt] = useState<string | null>(null);
  // a finger cannot hover: its first touch listens, its second goes there
  const finger = useRef(false);
  const heard = stars.find((s) => s.id === at) ?? null;

  const listen = (id: string) => ({
    onPointerDown: (e: PointerEvent) => (finger.current = e.pointerType === "touch"),
    onPointerEnter: (e: PointerEvent) => e.pointerType !== "touch" && setAt(id),
    onPointerLeave: (e: PointerEvent) => e.pointerType !== "touch" && setAt(null),
    onFocus: () => !finger.current && setAt(id),
    onBlur: () => setAt((now) => (now === id ? null : now)),
  });

  return (
    <div className="sky" data-heard={heard ? true : undefined}>
      <ul className="stars">
        {stars.map((s) => {
          const inner = (
            <>
              <span className="turn" lang={langOf(s.text)} aria-hidden>
                {s.turn}
              </span>
              <span className="said theirs" lang={langOf(s.text)}>
                {s.text}
              </span>
            </>
          );
          const shared = { className: "star", style: place(s), "data-on": s.id === at || undefined, ...listen(s.id) };
          return (
            <li key={s.id}>
              {s.href ? (
                <Link
                  href={s.href}
                  prefetch={false}
                  {...shared}
                  onClick={(e) => {
                    if (!finger.current || at === s.id) return;
                    e.preventDefault();
                    setAt(s.id);
                  }}
                >
                  {inner}
                </Link>
              ) : (
                <button type="button" {...shared} onClick={() => setAt(s.id)}>
                  {inner}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="heard" data-quiet>
        <div className="heard-rest">{children}</div>
        {heard && (
          <div key={heard.id} className="heard-line" style={{ "--tone": heard.tone } as CSSProperties} aria-hidden>
            <p className="theirs" lang={langOf(heard.text)}>
              <Theirs>{heard.text}</Theirs>
            </p>
            {heard.en && heard.en !== heard.text && (
              <p className="i18n-en small" lang="en">
                {heard.en}
              </p>
            )}
            {heard.model && <p className="voice">{heard.model}</p>}
          </div>
        )}
        <p className="heard-hint small">
          <T zh="触碰一颗星，听它说话。" en="Touch a star, and hear it speak." />
        </p>
      </div>
    </div>
  );
}
