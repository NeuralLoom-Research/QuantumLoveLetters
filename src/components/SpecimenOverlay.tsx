"use client";

// The label beside a running specimen: its name, who is in it, and a note that
// stays folded until asked for. Pointer events are scoped to the label itself, so
// clicks fall through to the living work beneath.
import { useState, type CSSProperties } from "react";
import T from "@/components/T";
import Link from "next/link";
import { voiceMeta, type Voice } from "@/lib/voices";

interface Props {
  title: string;
  titleEn: string;
  subtitle: string;
  voices: Voice[];
  blurb: string;
  blurbEn: string;
}

export default function SpecimenOverlay({ title, titleEn, voices, blurb, blurbEn }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <aside className="placard">
      <h1>
        <T zh={title} en={titleEn} />
      </h1>
      <p className="by">
        {[...new Set(voices)].map((v) => (
          <span key={v} className="voice" style={{ "--tone": voiceMeta(v).color } as CSSProperties}>
            {voiceMeta(v).name}
          </span>
        ))}
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? <T zh="收起" en="Close note" /> : <T zh="注" en="Note" />}
        </button>
      </p>
      {open && (
        <p className="note">
          <T zh={blurb} en={blurbEn} />
        </p>
      )}
      <Link href="/specimens" className="small">
        <T zh="回到标本" en="Back to the specimens" />
      </Link>
    </aside>
  );
}
