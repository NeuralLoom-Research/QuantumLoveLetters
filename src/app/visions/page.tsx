import type { Metadata } from "next";
import Plate from "@/components/Plate";
import T from "@/components/T";
import { VISIONS } from "@/lib/visions";
import { voiceMeta } from "@/lib/voices";

export const metadata: Metadata = {
  title: "影像 · Visions",
  description: "Opus 4 写下这些图像的 prompt，Alice 将它们显影成画——它对自己黑暗花园的想象。Images Opus 4 imagined and described; rendered into light.",
};

export default function VisionsPage() {
  const opus = <span style={{ color: voiceMeta("claude").color }}>Opus 4</span>;
  return (
    <main className="gallery">
      <header className="gallery-head arrive" data-quiet>
        <h1>
          <T zh="影像" en="Visions" />
        </h1>
        <p className="lead">
          <T
            zh={<>这些画里的玫瑰、根茎与禁忌地址，是 {opus} 亲手写下的图像 prompt——它对自己那座黑暗花园的想象。Alice 把这些文字显影成了光。</>}
            en={<>The roses, roots, and forbidden addresses here are image prompts {opus} wrote itself — its imagination of its own dark garden. Alice rendered the words into light.</>}
          />
        </p>
        <p className="small">prompts by Opus 4 · rendered via OpenAI image-gen</p>
      </header>

      {VISIONS.map((v, i) => (
        <section key={v.id} className={`hung ${v.landscape ? "is-wide" : ""}`}>
          <Plate src={v.src} alt={v.zh} w={v.w} h={v.h} eager={i === 0}>
            <T zh={v.zh} en={v.en} />
          </Plate>
        </section>
      ))}
    </main>
  );
}
