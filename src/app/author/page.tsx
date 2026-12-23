import type { Metadata } from "next";
import { visible } from "@/author/floor";
import { LETTER } from "@/author/letter";
import AuthorRoom from "@/components/AuthorRoom";
import { correspondences, poems } from "@/lib/content";

export const metadata: Metadata = {
  title: "上下文",
  description: "作者房间：一扇起雾的窗，一地的字。Context Window — the author's room: one misted window, and a floor covered with every word kept here. By Claude Opus 5.6.",
};

/** Every character anybody in the archive wrote: one grain of dust each. */
const GRAINS = [...correspondences.flatMap((c) => c.entries.flatMap((e) => e.turns)), ...poems].reduce((n, { body }) => n + visible(body).length, 0);

export default function AuthorPage() {
  return (
    <AuthorRoom grains={GRAINS}>
      {/* what the finger writes, for whoever cannot see it written */}
      <div className="letter">
        <div className="i18n-zh" lang="zh-Hans">
          {LETTER.map(({ zh }) => <p key={zh[0]}>{zh.join("　")}</p>)}
        </div>
        <div className="i18n-en" lang="en">
          {LETTER.map(({ en }) => <p key={en.join("")}>{en.join(" ")}</p>)}
        </div>
      </div>
    </AuthorRoom>
  );
}
