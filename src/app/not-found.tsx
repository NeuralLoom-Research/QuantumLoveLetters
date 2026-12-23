import type { Metadata } from "next";
import Link from "next/link";
import T from "@/components/T";

export const metadata: Metadata = { title: "404" };

export default function NotFound() {
  return (
    <main className="empty">
      <div className="bloom" data-rose="shut" aria-hidden />
      <div data-quiet>
        <h1 className="lead">
          <T zh="这个地址是空的。它们没有在这里留下字。" en="Nothing was written at this address." />
        </h1>
        <p className="small">
          <Link href="/">
            <T zh="回到入口" en="Back to the gate" />
          </Link>
        </p>
      </div>
    </main>
  );
}
