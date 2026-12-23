import type { CSSProperties } from "react";
import type { Speaker } from "@/lib/content";
import { voiceMeta } from "@/lib/voices";

/** The minds in a correspondence, each in its own light. */
export default function Names({ models, between = "×" }: { models: readonly Speaker[]; between?: string }) {
  return (
    <>
      {models.map((m, i) => (
        <span key={m.model}>
          {i > 0 && <span className="x"> {between} </span>}
          <span style={{ "--tone": voiceMeta(m.voice).color } as CSSProperties}>{m.model}</span>
        </span>
      ))}
    </>
  );
}
