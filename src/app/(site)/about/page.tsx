import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CHANGELOG_URL, INSTAGRAM_URL, REPO_URL, THESIS_URL } from "@/components/site/links";
import { DocSection } from "@/components/site/prose";
import "@/components/site/site-art.css";
import { BuildsLight } from "@/components/stage/builds-light";
import { releasesOf, type ChangeKind, type Release } from "@/lib/changelog";

export const metadata: Metadata = {
  title: "About the project",
  description: "Who built Fusion, why, and under what terms the source is published.",
  alternates: { canonical: "/about" },
};

const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} className="link" target="_blank" rel="noopener noreferrer">
    {children}
  </a>
);

/** The page is made at build time, where the changelog stands beside it. Without one there is no picture. */
function history(): Release[] {
  try {
    return releasesOf(readFileSync(join(process.cwd(), "CHANGELOG.md"), "utf8"));
  } catch {
    return [];
  }
}

export default function AboutPage() {
  const version = process.env.NEXT_PUBLIC_BUILD_VERSION || "0.1.dev";
  const releases = history();
  const count = (kind?: ChangeKind) => releases.reduce((n, r) => n + (kind ? r.kinds.filter((k) => k === kind).length : r.kinds.length), 0);
  return (
    <>
    <header className="site-art is-ring">
      {releases.length > 1 && <BuildsLight data={releases} label={`${count()} changes of ${releases.length} releases as rays round a ring: ${count("added")} added, ${count("changed")} changed, ${count("fixed")} fixed, ${count("removed")} removed.`} />}
      <div>
        <p className="num">Build {version}</p>
        <h1 className="land-title">About the project</h1>
        <p className="land-lead">Fusion turns an F1 Manager 24 career save into a relational database and shows what is in it.</p>
      </div>
      {releases.length > 1 && <p className="site-reads">Every ray is a change in the changelog, clockwise from the first build to this one, longer in a larger release. <b data-kind="added">Added</b> <b data-kind="changed">Changed</b> <b data-kind="fixed">Fixed</b> <b data-kind="removed">Removed</b></p>}
    </header>
    <div className="land-in pb-24">
      <article className="max-w-5xl">
        <DocSection title="Author and thesis">
          <p>
            Randy Belacik built Fusion as the practical part of a maturitná práca, a Slovak secondary-school thesis on storing and analysing motorsport data. The <Out href={THESIS_URL}>thesis text</Out> is written in Slovak and kept with the code.
          </p>
          <p>
            The project is on <Out href={REPO_URL}>GitHub</Out> and <Out href={INSTAGRAM_URL}>Instagram</Out>.
          </p>
        </DocSection>
        <DocSection title="How it is built">
          <p>
            The save is unpacked in the browser by an independent parser. The career is stored in PostgreSQL, and standings and statistics are calculated from the stored results on every request, by the{" "}
            <Link href="/docs/methodology" className="link">published definitions</Link>. The application uses Next.js, React, TypeScript, Drizzle ORM, sql.js and ECharts.
          </p>
          <p>
            This is <span className="num">Build {version}</span>. Releases are listed in the <Out href={CHANGELOG_URL}>changelog</Out>.
          </p>
        </DocSection>
        <DocSection title="Open data">
          <p>
            What real drivers and constructors did before a career comes from <Out href="https://github.com/f1db/f1db">F1DB</Out>, licensed under <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out> and reduced to figures per season. It can be switched off in the settings.
          </p>
          <p>
            Outlines and places of circuits come from <Out href="https://github.com/bacinger/f1-circuits">f1-circuits</Out> by Tomislav Bacinger (MIT) and, for circuits the game does not have, from <Out href="https://github.com/julesr0y/f1-circuits-svg">f1-circuits-svg</Out> (<Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>, curves changed to lines), the land of the globe from <Out href="https://www.naturalearthdata.com">Natural Earth</Out> (public domain).
          </p>
        </DocSection>
        <DocSection title="Licence">
          <p>© 2026 Randy Belacik. All rights reserved. The source is public so that it can be read and reviewed; it is not licensed for reuse.</p>
          <p>F1 Manager 24 is a product of Frontier Developments. Fusion is not affiliated with Frontier Developments, Formula 1 or the FIA.</p>
        </DocSection>
      </article>
    </div>
    </>
  );
}
