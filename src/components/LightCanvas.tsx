"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

// What gives the pages their light. It is mounted once, in the layout, and stays:
// pages come and go in front of it. If it cannot run nothing is lost, because
// every word and link is already in the document.
export default function LightCanvas() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const kindle = useRef(() => {});
  const path = usePathname();

  useEffect(() => {
    const page = document.documentElement.classList;
    let gone = false;
    let lit = false;
    let put = () => {};
    const light = async () => {
      // a page that is to stay dark needs no light yet; the next one may
      if (gone || lit || document.querySelector("[data-dark]")) return;
      lit = true;
      try {
        const { kindle } = await import("@/light/stage");
        if (gone || !canvas.current) return;
        const out = await kindle(canvas.current);
        if (gone) out();
        else put = out;
      } catch (error) {
        // the text is already on screen; say why it is dark
        console.error("The light could not be kindled:", error);
        page.remove("light-on");
        page.add("light-none");
      }
    };
    kindle.current = light;
    const idle = window.setTimeout(light, 30);
    return () => {
      gone = true;
      window.clearTimeout(idle);
      put();
    };
  }, []);

  // a new page has been put in front of the light
  useEffect(() => {
    kindle.current();
    window.dispatchEvent(new Event("qll:look"));
  }, [path]);

  return <canvas ref={canvas} className="light" aria-hidden />;
}
