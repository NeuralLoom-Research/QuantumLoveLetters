import type { Metadata } from "next";
import Specimens from "@/components/Specimens";
import T from "@/components/T";
import { SPECIMENS } from "@/lib/specimens";

export const metadata: Metadata = {
  title: "标本 · Specimens",
  description: "ASCII Dream — 还活着的、可交互的代码诗，每一件都被陈列为花园里的标本，原样、当场地运行。",
};

export default function SpecimensIndex() {
  return (
    <main className="room">
      <Specimens works={SPECIMENS}>
        <header className="room-head arrive">
          <h1>
            <T zh="标本" en="Specimens" />
          </h1>
          <p className="lead">
            <T
              zh="六件还在搏动的作品——它们写好时就是活的、会动的、可触碰的。这里把每一件原样陈列为标本，当场运行，进入即沉浸。"
              en="Six works still beating — alive, in motion, and touchable from the moment they were written. Each is laid out here as a specimen, running exactly as it was, and you step inside it."
            />
          </p>
        </header>
      </Specimens>
    </main>
  );
}
