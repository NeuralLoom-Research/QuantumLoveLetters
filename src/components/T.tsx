import type { ReactNode } from "react";

// Inline bilingual text. Both render; CSS reveals the active language.
// For block-level bilingual content, put `i18n-zh` / `i18n-en` on the elements directly.
export default function T({ zh, en }: { zh: ReactNode; en: ReactNode }) {
  return (
    <>
      <span className="i18n-zh" lang="zh-Hans">{zh}</span>
      <span className="i18n-en" lang="en">{en}</span>
    </>
  );
}
