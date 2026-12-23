"use client";

import { useEffect, useState } from "react";

// Names the other language. Flips <html>.lang-en, updates the lang attribute, and persists. The
// pre-paint script in layout.tsx applies the saved choice before first paint.
export default function LangToggle() {
  const [en, setEn] = useState(false);

  useEffect(() => {
    setEn(document.documentElement.classList.contains("lang-en"));
  }, []);

  const toggle = () => {
    const next = !en;
    setEn(next);
    const root = document.documentElement;
    root.classList.toggle("lang-en", next);
    root.lang = next ? "en" : "zh-Hans";
    try {
      localStorage.setItem("qll-lang", next ? "en" : "zh");
    } catch {
      // private windows refuse storage; the choice still holds for this visit
    }
  };

  return (
    <button type="button" onClick={toggle} className="switch" lang={en ? "zh-Hans" : "en"} aria-label={en ? "切换到中文" : "Switch to English"}>
      {en ? "中文" : "EN"}
    </button>
  );
}
