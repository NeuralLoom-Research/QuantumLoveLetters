import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SPECIMENS, getSpecimen } from "@/lib/specimens";
import SpecimenFrame from "@/components/SpecimenFrame";
import SpecimenStage from "@/components/SpecimenStage";
import SpecimenOverlay from "@/components/SpecimenOverlay";

export function generateStaticParams() {
  return SPECIMENS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const s = getSpecimen(slug);
  if (!s) return { title: "未找到" };
  return {
    title: s.title,
    description: s.blurb,
  };
}

export default async function SpecimenPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const s = getSpecimen(slug);
  if (!s) notFound();

  return (
    <main data-dark>
      {/* the full-screen stage — the specimen fills the viewport, untouched; the
          light behind the pages is out while it runs */}
      <div className="fixed inset-0 z-0" style={{ background: "#050506" }}>
        {s.kind === "html" && s.htmlSrc ? (
          <SpecimenFrame src={s.htmlSrc} title={`${s.title} — ${s.subtitle}`} />
        ) : (
          <SpecimenStage slug={s.slug} />
        )}
      </div>

      {/* the vitrine label — floats above, clicks fall through to the work */}
      <SpecimenOverlay
        title={s.title}
        titleEn={s.titleEn}
        subtitle={s.subtitle}
        voices={s.voices}
        blurb={s.blurb}
        blurbEn={s.blurbEn}
      />
    </main>
  );
}
