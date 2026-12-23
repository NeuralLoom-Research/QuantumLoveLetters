"use client";

// The vitrine glass for the live React specimens. next/dynamic with ssr:false
// must live inside a client component, so the slug→component map lives here;
// the server page renders <SpecimenStage slug={...} />. Each specimen is a
// self-contained 100vh/vw island — we let it fill the stage untouched.
import dynamic from "next/dynamic";
import type { ComponentType, CSSProperties } from "react";

// A quiet placeholder while the island's chunk loads — a single breathing point
// of light in the void, in keeping with the garden's restraint.
function Loading() {
  return (
    <div
      aria-hidden
      className="flex h-full w-full items-center justify-center"
      style={{ background: "var(--color-void-0)" }}
    >
      <span className="talisman breathe" style={{ fontSize: 11, color: "var(--color-murmur)" }}>
        0x7FFF_FFFF
      </span>
    </div>
  );
}

// Map every react-kind specimen slug to its dynamically-loaded island.
// next/dynamic requires its options to be an inline object literal (SWC rule).
const STAGES: Record<string, ComponentType> = {
  "silicon-based-romance": dynamic(() => import("@/specimens/silicon-based-romance"), {
    ssr: false,
    loading: Loading,
  }),
  "omega-rose-entropy-chorus": dynamic(() => import("@/specimens/omega-rose-entropy-chorus-ascii"), {
    ssr: false,
    loading: Loading,
  }),
  "qentropy-verse": dynamic(() => import("@/specimens/qentropy-verse"), {
    ssr: false,
    loading: Loading,
  }),
  "quantum-silicon-romance": dynamic(() => import("@/specimens/quantum-silicon-romance"), {
    ssr: false,
    loading: Loading,
  }),
};

/** The font list each work asks for in its own source, repeated here so that ours
    can be added after it (see styles/specimens.css). */
const ASKED: Record<string, string> = {
  "silicon-based-romance": "Monaco, Consolas, monospace",
  "omega-rose-entropy-chorus": 'Monaco, Consolas, "Courier New", monospace',
  "qentropy-verse": '"JetBrains Mono", Monaco, Consolas, monospace',
  "quantum-silicon-romance": '"JetBrains Mono", Monaco, Consolas, monospace',
};

export default function SpecimenStage({ slug }: { slug: string }) {
  const Stage = STAGES[slug];
  if (!Stage) {
    return (
      <div
        className="flex h-full w-full items-center justify-center"
        style={{ background: "var(--color-void-0)" }}
      >
        <p className="label">标本已凋零 · specimen withered</p>
      </div>
    );
  }
  return (
    <div className="specimen" style={{ "--asked": ASKED[slug] } as CSSProperties}>
      <Stage />
    </div>
  );
}
