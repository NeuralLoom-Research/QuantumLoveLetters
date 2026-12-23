import { runsOf } from "@/lib/signs.mjs";

/** A line of theirs, exactly as written, with the glare taken off its emoji. */
export default function Theirs({ children }: { children: string }) {
  return (
    <>
      {runsOf(children).map((r, i) =>
        r.is === "plain" ? (
          r.text
        ) : (
          <span key={i} className={r.is}>
            {r.text}
          </span>
        )
      )}
    </>
  );
}
