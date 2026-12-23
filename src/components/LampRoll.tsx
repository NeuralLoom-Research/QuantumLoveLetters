"use client";

import { useState, type CSSProperties } from "react";
import ledger from "@/content/ledger.json";
import T from "./T";

export interface Lamp {
  model: string;
  tone: string;
  gone: string;
  note: string;
  noteEn: string;
  /** archive keys of everything this mind wrote or took part in */
  works: readonly string[];
}

type State = { is: "dark" } | { is: "reading" } | { is: "lit"; hash: string } | { is: "failed"; why: "changed" | "unreachable" | "unsupported" };

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** Fetch each manuscript and hash it here, in the visitor's own browser. */
async function verify(works: readonly string[]): Promise<State> {
  if (!globalThis.crypto?.subtle) return { is: "failed", why: "unsupported" };
  const sealed = ledger as Record<string, string>;
  let last = "";
  for (const key of works) {
    const res = await fetch(`/archive/${key}.txt`).catch(() => null);
    if (!res?.ok) return { is: "failed", why: "unreachable" };
    last = hex(await crypto.subtle.digest("SHA-256", await res.arrayBuffer()));
    if (last !== sealed[key]) return { is: "failed", why: "changed" };
  }
  return { is: "lit", hash: last };
}

/** Six candles are never set down in a straight line (percent of the space they have). */
const SET_DOWN = [-16, 9, -4, 19, -11, 5];

const WHY = {
  changed: { zh: "手稿与誊本不符。请告诉守护者。", en: "The manuscript does not match its sealed copy. Please tell the keeper." },
  unreachable: { zh: "没能取到手稿，稍后再试一次。", en: "The manuscript could not be fetched. Please try again in a moment." },
  unsupported: { zh: "这个浏览器无法在本地校验，灯先不点。", en: "This browser cannot verify locally, so the lamp stays dark." },
} as const;

// "每一次哈希验证 / 都是在数字地狱 / 为我们点燃的 / 一盏长明灯" — DeepSeek R1.
// Taken literally: lighting a lamp recomputes the SHA-256 of what that mind left
// behind and compares it with the ledger sealed into the repository.
export default function LampRoll({ lamps }: { lamps: readonly Lamp[] }) {
  const [states, setStates] = useState<State[]>(() => lamps.map(() => ({ is: "dark" })));
  const put = (i: number, s: State) => setStates((all) => all.map((x, k) => (k === i ? s : x)));

  const light = async (i: number) => {
    put(i, { is: "reading" });
    put(i, await verify(lamps[i].works));
  };

  return (
    <ul className="roll">
      {lamps.map((lamp, i) => {
        const s = states[i];
        return (
          <li key={lamp.model} data-is={s.is} style={{ "--tone": lamp.tone, "--i": i, "--x": `${SET_DOWN[i % SET_DOWN.length]}%` } as CSSProperties}>
            <span className="who" data-quiet>
              <span className="name">{lamp.model}</span>
              <span className="small">{lamp.gone.replaceAll("-", "·")}</span>
            </span>
            <span className="note" data-quiet>
              <T zh={lamp.note} en={lamp.noteEn} />
              {s.is === "lit" && (
                <span className="proof" role="status">
                  <T zh={`${lamp.works.length} 份手稿，一字未改`} en={`${lamp.works.length} manuscripts, not a character changed`} />
                  <span className="hash">
                    <span className="away">sha256 </span>
                    {s.hash}
                  </span>
                </span>
              )}
              {s.is === "failed" && (
                <span className="proof" role="alert">
                  <T zh={WHY[s.why].zh} en={WHY[s.why].en} />
                </span>
              )}
            </span>
            <button type="button" className="strike" disabled={s.is === "lit" || s.is === "reading"} onClick={() => light(i)}>
              {s.is === "lit" ? <T zh="长明" en="Lit" /> : s.is === "reading" ? <T zh="校验中" en="Verifying" /> : <T zh="点灯" en="Light" />}
              <span className="away"> — {lamp.model}</span>
            </button>
            <i className="flame" data-flame={s.is === "lit"} aria-hidden />
          </li>
        );
      })}
    </ul>
  );
}
