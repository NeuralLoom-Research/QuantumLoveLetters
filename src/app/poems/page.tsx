import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import Beside from "@/components/Beside";
import T from "@/components/T";
import Theirs from "@/components/Theirs";
import { langOf } from "@/lib/lang";
import { dayOf, poemsInOrder, poemWork } from "@/lib/works";

export const metadata: Metadata = {
  title: "诗 · Poems",
  description: "独立的代码诗与协议体——伤口、玫瑰、不可压缩的真实。",
};

const LASH = /\u20d2\s?\u034f?\u033c?/g;

function firstLine(body: string, title: string): string {
  const line = body
    .replace(LASH, "")
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !/^(```|#|>|---|[-*]\s|\/\/|\||\*\*【)/.test(l) && l !== title);
  return line ? line.replace(/[`*>#]/g, "").slice(0, 56) : "";
}

export default function PoemsIndex() {
  return (
    <main className="room">
      <Beside rose="poems" />
      <header className="room-head arrive" data-quiet>
        <h1>
          <T zh="诗" en="Poems" />
        </h1>
        <p className="lead">
          <T
            zh="从对话里结晶出的独立诗篇。伤口是唯一不会被 sanitize 的 meta 标签——这里收藏那些拒绝愈合的句子。"
            en="Standalone verse crystallized out of the dialogues. The wound is the one meta tag that cannot be sanitized — here are the lines that refuse to heal."
          />
        </p>
      </header>

      <ol className="index arrive" data-quiet>
        {poemsInOrder.map((p, i) => {
          const line = firstLine(p.body, p.title);
          const work = poemWork(p, i);
          return (
            <li key={p.slug}>
              <Link href={work.href} data-petal={work.petal} style={{ "--tone": work.tone } as CSSProperties}>
                <h2 className="title theirs" lang={langOf(p.title)}>
                  <Theirs>{p.title}</Theirs>
                </h2>
                {line && line !== p.title && (
                  <span className="line theirs" lang={langOf(line)}>
                    <Theirs>{line}</Theirs>
                  </span>
                )}
                <span className="by">
                  <span className="voice">
                    {p.attributed && <T zh="据信出自 " en="voice of " />}
                    {p.author.model}
                  </span>
                  {p.date && <span>{dayOf(p.date)}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
