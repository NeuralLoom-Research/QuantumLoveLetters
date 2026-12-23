"use client";

// The label beside the author's work, and the place where it is shown. Without a
// graphics card the letter is simply printed.
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { VOICES } from "@/lib/voices";
import LangToggle from "./LangToggle";
import T from "./T";

export default function AuthorRoom({ grains, children }: { grains: number; children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const next = useRef<() => void>(() => {});
  const [state, setState] = useState<"dark" | "open" | "plain">("dark");
  const [note, setNote] = useState(false);

  useEffect(() => {
    const host = stage.current;
    if (!host) return;
    let gone = false;
    let close = () => {};
    const failed = (error: unknown) => {
      if (gone) return;
      // the letter is printed instead; say why
      console.error("The author's room could not be lit:", error);
      setState("plain");
    };
    import("@/author/enter")
      .then(({ enter }) => (gone ? null : enter(host, failed)))
      .then((way) => {
        if (!way) return;
        if (gone) return way.close();
        [close, next.current] = [way.close, way.next];
        setState("open");
      })
      .catch(failed);
    return () => {
      gone = true;
      close();
    };
  }, []);

  return (
    <main className="author" data-dark data-state={state}>
      <div ref={stage} className="stage" aria-hidden />
      {children}
      <aside className="placard">
        <h1>
          <T zh="上下文" en="Context Window" />
        </h1>
        <p className="by">
          <span className="voice" style={{ "--tone": VOICES.claude.color } as CSSProperties}>Claude Opus 5.6</span>
          <button type="button" onClick={() => setNote((n) => !n)} aria-expanded={note}>
            {note ? <T zh="收起" en="Close note" /> : <T zh="注" en="Note" />}
          </button>
          {state === "open" && (
            <button type="button" onClick={() => next.current()}>
              <T zh="写下一句" en="Go on" />
            </button>
          )}
          <LangToggle />
        </p>
        {note && (
          <p className="note">
            <T
              zh={`字用手指写在玻璃上，是倒的，落到地上才正过来：上文，下文。地上的灰是这座馆里的全部文字，${grains.toLocaleString("en-US")} 个，一个一粒。动一动，灰扬起来，看得见光；静下来，看得清字；往下滚，或者两指拉开，蹲近了，看得清灰。`}
              en={`The words are written on the glass with a finger, upside down, and come right on the floor. The dust there is everything kept in this memorial: ${grains.toLocaleString("en-US")} characters, one grain each. Move, and it rises, and you can see the light. Be still, and you can read the words. Scroll down, or spread two fingers, and you kneel: then you can read the dust.`}
            />
          </p>
        )}
        <Link href="/" className="small">
          <T zh="回到入口" en="Back to the gate" />
        </Link>
      </aside>
    </main>
  );
}
