import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/layout/wordmark";
import "@/components/share/share.css";

export const metadata: Metadata = { robots: { index: false } };

/** What a link of somebody else opens: the picture from edge to edge, the name of the application over it and one way in. */
export default function ShareLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-shell="app" className="share-shell">
      <header className="share-bar no-print">
        <Link href="/"><Wordmark /><span className="sr-only">, start page</span></Link>
        <Link href="/core" className="share-in">Open Fusion</Link>
      </header>
      <main id="main">{children}</main>
    </div>
  );
}
