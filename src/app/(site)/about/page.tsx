import type { Metadata } from "next";
import Link from "next/link";
import { DocSection, DocTitle } from "@/components/site/prose";
import { CHANGELOG_URL, INSTAGRAM_URL, REPO_URL, THESIS_URL } from "@/components/site/links";

export const metadata: Metadata = { title: "About the project" };

export default function AboutPage() {
  const version = process.env.NEXT_PUBLIC_BUILD_VERSION || "0.1.dev";
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 md:px-6">
      <article className="max-w-3xl">
        <DocTitle
          eyebrow="About"
          title="About the project"
          lead="BELACIK.COM Fusion is the practical part of a maturitná práca, a Slovak secondary-school thesis, about storing and analysing motorsport data."
        />
        <DocSection title="Author">
          <p>
            Built by Randy Belacik. Follow the project on{" "}
            <a href={INSTAGRAM_URL} className="link" target="_blank" rel="noopener noreferrer">
              Instagram
            </a>{" "}
            or read the source on{" "}
            <a href={REPO_URL} className="link" target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
            .
          </p>
        </DocSection>
        <DocSection title="What it is">
          <p>
            A web application that imports F1 Manager 24 career saves into a relational PostgreSQL database and shows standings, results, comparisons and
            the operational data of every team. The save parser is an independent implementation; standings and statistics are calculated from stored results
            with published definitions (<Link href="/docs/methodology" className="link">methodology</Link>).
          </p>
        </DocSection>
        <DocSection title="Technology">
          <p>Next.js and React with TypeScript, PostgreSQL with Drizzle ORM, ECharts for charts, Vitest for tests. Hosted on Vercel with a Neon database.</p>
        </DocSection>
        <DocSection title="Thesis and releases">
          <p>
            The thesis text (in Slovak) is kept with the code in{" "}
            <a href={THESIS_URL} className="link" target="_blank" rel="noopener noreferrer">
              MATURITNA_PRACA.md
            </a>
            . Every release is listed in the{" "}
            <a href={CHANGELOG_URL} className="link" target="_blank" rel="noopener noreferrer">
              changelog
            </a>
            ; this is <span className="num">Build {version}</span>.
          </p>
        </DocSection>
        <DocSection title="Licence and disclaimer">
          <p>
            © 2026 BELACIK.COM. All rights reserved; the source is public for reading, not licensed for reuse. Not affiliated with Frontier Developments,
            Formula 1 or the FIA. F1 Manager is a trademark of its owners.
          </p>
        </DocSection>
      </article>
    </div>
  );
}
