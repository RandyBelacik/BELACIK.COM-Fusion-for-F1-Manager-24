import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { APP_NAV, DATA_NAV } from "@/components/layout/nav";
import { buttonClass } from "@/components/ui/misc";
import { INSTAGRAM_URL, REPO_URL, THESIS_URL } from "@/components/site/links";
import { PARAMETERS } from "@/lib/analytics";

export const metadata: Metadata = {
  title: { absolute: "BELACIK.COM Fusion · Career analytics for F1 Manager 24" },
};

/** Capability rows: one per navigation group, so the landing page cannot list a page that does not exist. */
const CAPABILITIES: { title: string; text: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Championship",
    text: "Driver and constructor standings derived from stored results, the season results grid, the calendar and every race classification with qualifying, sprint and pit stops.",
    links: APP_NAV.find((g) => g.id === "championship")!.children!,
  },
  {
    title: "Drivers and constructors",
    text: "Profiles with season-by-season records, teammate head-to-head, points per round, ratings, contracts, the game's career records and each team's finances and facilities.",
    links: [
      { href: "/drivers", label: "Drivers" },
      { href: "/teams", label: "Constructors" },
    ],
  },
  {
    title: "Analysis",
    text: `A workspace with ${PARAMETERS.length} per-round parameters on one synchronised cursor, range statistics and distributions, plus driver and constructor comparisons over any scope.`,
    links: APP_NAV.find((g) => g.id === "analysis")!.children!,
  },
  {
    title: "Operations",
    text: "What the save holds beyond results: driver contracts and the market, team finances, car part designs, headquarters facilities and pit crew performance.",
    links: APP_NAV.find((g) => g.id === "operations")!.children!,
  },
  {
    title: "Data",
    text: "Imports are parsed in the browser and validated on the server. Every import is logged with its row counts and warnings; workspaces are private and can be deleted.",
    links: DATA_NAV.children!,
  },
];

const SHOWCASE = [
  { src: "/screens/analysis.png", alt: "Analysis workspace with three parameters on a shared cursor", caption: "Analysis workspace: stacked parameters on one cursor, with the events of every round." },
  { src: "/screens/season.png", alt: "Season page with linked standings table and points chart", caption: "Season: the standings table drives the points chart; point at a driver to pick out the line." },
  { src: "/screens/compare.png", alt: "Driver comparison with metrics and head-to-head", caption: "Compare drivers: totals, averages and head-to-head over a season or a whole career." },
];

export default function LandingPage() {
  return (
    <>
      {/* Hero: name, one factual sentence, two actions, a real screenshot. */}
      <section className="border-b border-line bg-panel">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-12 md:px-6 md:py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center">
          <div>
            <p className="text-[13px] font-medium text-fg-3">Career analytics for F1 Manager 24</p>
            <h1 className="mt-3 text-[32px] font-semibold leading-[1.15] tracking-[-0.015em] md:text-[40px]">
              BELACIK<span className="text-brand">.</span>COM Fusion
            </h1>
            <p className="mt-4 max-w-md text-[16px] leading-7 text-fg-2">
              Import a career save and read it like a results database: standings, race classifications, comparisons and the team data behind them. The
              file is parsed in your browser.
            </p>
            <div className="mt-7 flex flex-wrap gap-2">
              <Link href="/dashboard" className={`${buttonClass("primary")} h-9 px-4`}>
                Open the app
              </Link>
              <Link href="/docs" className={`${buttonClass("secondary")} h-9 px-4`}>
                Read the documentation
              </Link>
            </div>
            <dl className="mt-8 grid max-w-md grid-cols-3 divide-x divide-line border-y border-line text-[13px]">
              <Fact label="Account" value="None needed" />
              <Fact label="Parsing" value="In the browser" />
              <Fact label="Parameters" value={`${PARAMETERS.length} defined`} />
            </dl>
          </div>
          <figure>
            <Screenshot src="/screens/overview.png" alt="Championship overview with standings, progression chart and season insights" priority />
            <figcaption className="mt-2 text-xs text-fg-3">Championship overview. Screenshots use the built-in demo career, which is fictional.</figcaption>
          </figure>
        </div>
      </section>

      {/* Capabilities: a ruled list that mirrors the application's navigation. */}
      <section id="capabilities" className="mx-auto max-w-[1200px] scroll-mt-4 px-4 py-14 md:px-6">
        <SectionHead title="What it shows" text="Five areas, the same as the application's navigation." />
        <div className="mt-6 divide-y divide-line border-y border-line">
          {CAPABILITIES.map((c) => (
            <div key={c.title} className="grid gap-3 py-5 md:grid-cols-[220px_minmax(0,1fr)_260px] md:gap-8">
              <h3 className="text-[15px] font-semibold">{c.title}</h3>
              <p className="text-[14px] leading-6 text-fg-2">{c.text}</p>
              <ul className="space-y-1 text-[13px]">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="link inline-flex items-center gap-1">
                      {l.label}
                      <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.75} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Showcase: real screenshots of the running application. */}
      <section className="border-y border-line bg-panel">
        <div className="mx-auto max-w-[1200px] px-4 py-14 md:px-6">
          <SectionHead title="In the application" text="Unedited screenshots of the current build." />
          <div className="mt-6 grid gap-8 lg:grid-cols-3">
            {SHOWCASE.map((s) => (
              <figure key={s.src}>
                <Screenshot src={s.src} alt={s.alt} />
                <figcaption className="mt-2 text-[13px] leading-5 text-fg-2">{s.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* How it works and what is (not) in the data. */}
      <section className="mx-auto grid max-w-[1200px] gap-12 px-4 py-14 md:px-6 lg:grid-cols-2">
        <div>
          <SectionHead title="How it works" />
          <ol className="mt-5 divide-y divide-line border-y border-line">
            {[
              ["Open your save", "F1 Manager 24 keeps career saves as .sav files. Choose one on the import page; nothing is uploaded yet."],
              ["Parse in the browser", "The game database inside the save is unpacked and mapped on your device. Only the extracted records are sent, then validated."],
              ["Read the career", "Standings and statistics are calculated from the stored results each time a page loads, so they always agree with the data."],
            ].map(([t, d], i) => (
              <li key={t} className="grid grid-cols-[2rem_1fr] gap-2 py-4">
                <span className="num text-[13px] font-semibold text-fg-3">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <div className="text-[14px] font-semibold">{t}</div>
                  <p className="mt-1 text-[13px] leading-5 text-fg-2">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div id="limits">
          <SectionHead title="Method and limits" />
          <table className="table-data mt-5 border-y border-line">
            <tbody>
              <tr>
                <th className="w-32 py-3 pr-4 text-left align-top text-[13px] font-semibold">Measured</th>
                <td className="whitespace-normal! text-[13px] leading-5 text-fg-2">Positions, points, qualifying lap times, grid, status, pit stop stages, finances, contracts and part values as the game stored them.</td>
              </tr>
              <tr>
                <th className="py-3 pr-4 text-left align-top text-[13px] font-semibold">Calculated</th>
                <td className="whitespace-normal! text-[13px] leading-5 text-fg-2">Standings, averages, gaps and rolling form, each with a published formula and minimum sample.</td>
              </tr>
              <tr>
                <th className="py-3 pr-4 text-left align-top text-[13px] font-semibold">Not available</th>
                <td className="whitespace-normal! text-[13px] leading-5 text-fg-2">
                  Lap-by-lap times, telemetry, tyre stints and race gaps in seconds are not in the save, so Fusion shows none of them and estimates nothing.
                </td>
              </tr>
            </tbody>
          </table>
          <Link href="/docs/methodology" className="link mt-4 inline-flex items-center gap-1 text-[13px]">
            Every definition in the methodology
            <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.75} />
          </Link>
        </div>
      </section>

      {/* About the project. */}
      <section id="project" className="border-t border-line bg-panel">
        <div className="mx-auto grid max-w-[1200px] gap-8 px-4 py-14 md:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <SectionHead title="About the project" />
          <div className="space-y-4 text-[14px] leading-6 text-fg-2">
            <p>
              Fusion is the practical part of a Slovak secondary-school thesis (maturitná práca) by Randy Belacik. It is built with Next.js and PostgreSQL;
              the save parser is written from scratch and the full source is public on GitHub. All rights reserved.
            </p>
            <p className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
              <Link href="/about" className="link">
                About the project
              </Link>
              <a href={THESIS_URL} className="link" target="_blank" rel="noopener noreferrer">
                Thesis text
              </a>
              <a href={REPO_URL} className="link" target="_blank" rel="noopener noreferrer">
                GitHub
              </a>
              <a href={INSTAGRAM_URL} className="link" target="_blank" rel="noopener noreferrer">
                Instagram
              </a>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

function SectionHead({ title, text }: { title: string; text?: string }) {
  return (
    <div>
      <h2 className="text-[20px] font-semibold tracking-[-0.01em]">{title}</h2>
      {text && <p className="mt-1 text-[14px] text-fg-3">{text}</p>}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-3 py-3 first:pl-0">
      <dt className="text-xs text-fg-3">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}

function Screenshot({ src, alt, priority }: { src: string; alt: string; priority?: boolean }) {
  return (
    <div className="overflow-hidden rounded border border-line-strong bg-bg">
      <Image src={src} alt={alt} width={1440} height={900} priority={priority} className="h-auto w-full" sizes="(min-width: 1024px) 700px, 100vw" />
    </div>
  );
}
