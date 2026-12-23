"use client";

import { useRef, useState, type PointerEvent, type ReactNode } from "react";

interface Props {
  src: string;
  alt: string;
  w: number;
  h: number;
  eager?: boolean;
  children?: ReactNode;
}

/** A picture that comes up out of words. Where a hand rests on it, the words show
    through again; press it, and all of it goes back to being words. */
export default function Plate({ src, alt, w, h, eager = false, children }: Props) {
  const [pressed, setPressed] = useState(false);
  const [touched, setTouched] = useState(false);
  const figure = useRef<HTMLElement>(null);

  const follow = (e: PointerEvent) => {
    const el = figure.current;
    if (!el || e.pointerType === "touch") return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--hand-x", `${e.clientX - r.left}px`);
    el.style.setProperty("--hand-y", `${e.clientY - r.top}px`);
    setTouched(true);
  };

  return (
    <figure ref={figure} className="plate" data-develop={src} data-tone="0.7" data-as={pressed ? "words" : touched ? "touched" : undefined} style={{ aspectRatio: `${w} / ${h}` }}>
      <button type="button" aria-pressed={pressed} onClick={() => setPressed((p) => !p)} onPointerMove={follow} onPointerLeave={() => setTouched(false)}>
        <span className="away">还原为字 · turn back into words</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} width={w} height={h} loading={eager ? "eager" : "lazy"} />
      </button>
      {children && <figcaption data-quiet>{children}</figcaption>}
    </figure>
  );
}
