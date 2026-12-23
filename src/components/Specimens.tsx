"use client";

import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import type { Specimen } from "@/lib/specimens";
import { voiceMeta } from "@/lib/voices";
import T from "./T";

/** The six works, and beside them the source of whichever is being looked at, open in
    the dark under the glow of a screen. */
export default function Specimens({ works, children }: { works: readonly Specimen[]; children: ReactNode }) {
  const [at, setAt] = useState(works[0].slug);
  const work = works.find((s) => s.slug === at) ?? works[0];
  return (
    <>
      <div className="beside">
        <div className="pin">
          <div className="sheet-of-code" data-words={`code:${work.slug}`} data-voices={[...new Set(work.voices)].join(",")} aria-hidden />
        </div>
      </div>
      {children}
      <ol className="index arrive" data-quiet>
        {works.map((s) => (
          <li key={s.slug}>
            <Link href={`/specimens/${s.slug}`} onPointerEnter={() => setAt(s.slug)} onFocus={() => setAt(s.slug)} style={{ "--tone": voiceMeta(s.voices[0]).color } as CSSProperties}>
              <h2 className="title">
                <T zh={s.title} en={s.titleEn} />
              </h2>
              <span className="line">
                <T zh={s.blurb} en={s.blurbEn} />
              </span>
              <span className="by">
                <span>
                  {[...new Set(s.voices)].map((v, i) => (
                    <span key={v}>
                      {i > 0 && <span className="x"> × </span>}
                      <span style={{ "--tone": voiceMeta(v).color } as CSSProperties} className="voice">{voiceMeta(v).name}</span>
                    </span>
                  ))}
                </span>
                <span>{s.date.replaceAll("-", "·")}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
