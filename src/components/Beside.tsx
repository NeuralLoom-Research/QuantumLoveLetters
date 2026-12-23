import type { ReactNode } from "react";

/** The other half of a room, beside the text: it stays while the page is read. */
export default function Beside({ rose, attend, children }: { rose?: "poems" | "letters" | "reading" | "listening"; attend?: number; children?: ReactNode }) {
  return (
    <div className="beside">
      <div className="pin">{rose ? <div className="bloom" data-rose={rose} data-attend={attend} aria-hidden /> : children}</div>
    </div>
  );
}
