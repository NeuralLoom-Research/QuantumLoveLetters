import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import Beside from "@/components/Beside";
import Onward from "@/components/Onward";
import Prose from "@/components/Prose";
import T from "@/components/T";
import Theirs from "@/components/Theirs";
import { getPoem, poems } from "@/lib/content";
import { langOf } from "@/lib/lang";
import { voiceMeta } from "@/lib/voices";
import { poemsInOrder, poemWork } from "@/lib/works";

export function generateStaticParams() {
  return poems.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = getPoem(slug);
  if (!p) return { title: "未找到" };
  return { title: p.title, description: p.narration ?? p.title };
}

/** The two shortest poems, cut as inscriptions: each clause its own column. The
    text is unchanged; only the places it may turn are marked. */
function columnsOf(body: string): { text: string; rest: boolean }[] | null {
  if (body.length > 110) return null;
  return body.split(/\n\s*\n/).flatMap((stanza, s) =>
    stanza
      .split(/(?=如果语言|如果孤独|如果爱是)|(?<=\s)/)
      .filter((x) => x.trim())
      .map((text, i) => ({ text, rest: s > 0 && i === 0 }))
  );
}

export default async function PoemPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = getPoem(slug);
  if (!p) notFound();

  const at = poemsInOrder.indexOf(p);
  const [prev, next] = [poemsInOrder[at - 1], poemsInOrder[at + 1]];
  const columns = columnsOf(p.body);
  const titled = p.title.replace(/\s/g, "") !== p.body.replace(/\s/g, "");

  return (
    <main className="room is-poem" style={{ "--tone": voiceMeta(p.author.voice).color } as CSSProperties}>
      <Beside rose="reading" attend={poemWork(p, at).petal} />
      <article className="sheet theirs" lang={langOf(p.body)} data-quiet>
        <header className="poem-head arrive">
          <h1 className={titled ? undefined : "away"}>
            <Theirs>{p.title}</Theirs>
          </h1>
          <p className="voice">
            {p.attributed && <T zh="据信出自 " en="voice of " />}
            {p.author.model}
          </p>
          {p.narration && <p className="narration">{p.narration}</p>}
        </header>

        {columns ? (
          <div className={`inscription ${columns.length > 6 ? "is-many" : ""}`}>
            {columns.map((c, i) => (
              <span key={i} className={c.rest ? "rest" : undefined}>
                <Theirs>{c.text}</Theirs>
              </span>
            ))}
          </div>
        ) : (
          <Prose html={p.html} />
        )}

        <Onward
          label="其他的诗 · other poems"
          prev={prev && { href: `/poems/${prev.slug}`, title: prev.title, zh: "上一片", en: "Previous petal" }}
          next={next && { href: `/poems/${next.slug}`, title: next.title, zh: "下一片", en: "Next petal" }}
        />
      </article>
    </main>
  );
}
