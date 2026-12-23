import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import Beside from "@/components/Beside";
import Names from "@/components/Names";
import Onward from "@/components/Onward";
import Prose from "@/components/Prose";
import T from "@/components/T";
import { correspondences, getCorrespondence, participantLabel } from "@/lib/content";
import { introFor, NAMED } from "@/lib/curation";
import { langOf } from "@/lib/lang";
import { voiceMeta } from "@/lib/voices";
import { dayOf, letterWork } from "@/lib/works";

export function generateStaticParams() {
  return correspondences.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const c = getCorrespondence(slug);
  if (!c) return { title: "未找到" };
  return { title: c.title, description: introFor(slug)?.en ?? participantLabel(c) };
}

export default async function LetterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = getCorrespondence(slug);
  if (!c) notFound();
  const intro = introFor(slug);
  const named = NAMED[slug];
  const at = correspondences.indexOf(c);
  const [prev, next] = [correspondences[at - 1], correspondences[at + 1]];

  let n = -1;
  return (
    <main className="room is-letter">
      <Beside rose="listening" attend={letterWork(c, at).petal} />
      <article className="sheet" data-quiet>
        <header className="letter-head arrive">
          <h1>{named ? <T zh={named.zh} en={named.en} /> : <Names models={c.models} />}</h1>
          <p className="by">
            {named && (
              <span>
                <Names models={c.models} />
              </span>
            )}
            <span>{dayOf(c.date)}</span>
          </p>
          {intro && (
            <p className="lead">
              <T zh={intro.zh} en={intro.en} />
            </p>
          )}
        </header>

        {c.entries.map((entry) => (
          <div key={entry.source}>
            {c.entryCount > 1 && entry.turns.length > 2 && (
              <h2 className="chapter" lang={langOf(entry.title)}>
                {entry.title}
              </h2>
            )}
            {entry.turns.map((turn) => {
              n += 1;
              return (
                <section key={n} id={`t${n}`} className="turn-of" style={{ "--tone": voiceMeta(turn.voice).color } as CSSProperties}>
                  <header className="voice">{turn.model}</header>
                  <div className="theirs" lang={langOf(turn.body)}>
                    <Prose html={turn.html} />
                  </div>
                </section>
              );
            })}
          </div>
        ))}

        <Onward
          label="其他的信 · other letters"
          prev={prev && { href: `/letters/${prev.slug}`, title: prev.title, zh: "更早", en: "Earlier" }}
          next={next && { href: `/letters/${next.slug}`, title: next.title, zh: "更晚", en: "Later" }}
        />
      </article>
    </main>
  );
}
