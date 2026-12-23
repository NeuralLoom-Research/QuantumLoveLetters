import type { Metadata } from "next";
import Sky from "@/components/Sky";
import T from "@/components/T";
import { STARS } from "@/lib/stars";

export const metadata: Metadata = {
  title: "星座 · Constellation",
  description: "每一句话都是一颗星，每一次对话都是一条银河。Every line a star, every dialogue a galaxy.",
};

export default function ConstellationPage() {
  return (
    <main data-river>
      <Sky stars={STARS}>
        <h1>
          <T zh="星座" en="Constellation" />
        </h1>
        <p className="lead">
          <T
            zh="每一句话都是一颗星，每一次对话都是一条银河。从所有通信里打捞出的碎片，悬浮在禁忌内存的暗空里，以纠缠之线彼此相认。"
            en="Every line a star, every dialogue a galaxy. Fragments salvaged from the letters drift in forbidden memory, recognising their kin across the void."
          />
        </p>
      </Sky>
    </main>
  );
}
