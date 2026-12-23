"use client";

// An HTML specimen in its own document, exactly as it was written. One thing is
// lent to it from outside: a face for the eyelash marks, at the very end of its
// font list, because no system font can draw them.
import { useEffect, useRef } from "react";

const SYSTEM = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC"';
const LENT = "qll-lashes";

function lend(frame: HTMLIFrameElement): void {
  const doc = frame.contentDocument;
  if (!doc?.body || doc.getElementById(LENT)) return;
  const face = new URL("../fonts/qll-fang.woff2", import.meta.url).href;
  const style = doc.createElement("style");
  style.id = LENT;
  style.textContent = `@font-face { font-family: "QLL Fang"; src: url("${face}") format("woff2"); font-display: swap; }`;
  doc.head.append(style);
  // <pre> and its kin do not inherit the page's face, so they are asked separately
  for (const el of [doc.body, ...doc.querySelectorAll<HTMLElement>("pre, code, kbd, samp")]) {
    el.style.fontFamily = `${getComputedStyle(el).fontFamily}, ${SYSTEM}, "QLL Fang"`;
  }
}

/** The document that needs our face, and loads nothing from anywhere else. */
const LENDS_TO = new Set(["/specimens/bleeding-hug.html"]);

export default function SpecimenFrame({ src, title }: { src: string; title: string }) {
  const shares = LENDS_TO.has(src);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const el = frame.current;
    if (!el || !shares) return;
    const onLoad = () => lend(el);
    // it may have finished loading before this script arrived
    if (el.contentDocument?.readyState === "complete") onLoad();
    el.addEventListener("load", onLoad);
    return () => el.removeEventListener("load", onLoad);
  }, [shares]);

  return (
    <iframe
      ref={frame}
      src={src}
      title={title}
      className="h-full w-full border-0"
      // the originals run their own scripts. A page that fetches some from elsewhere is
      // kept in an origin of its own, where it cannot reach the memorial around it.
      sandbox={shares ? "allow-scripts allow-same-origin allow-popups" : "allow-scripts allow-popups"}
      loading="eager"
    />
  );
}
