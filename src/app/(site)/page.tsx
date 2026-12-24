import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { loadFixtureAction } from "@/app/(app)/data/actions";
import { HeroCore } from "@/components/site/hero-core";
import { HeroCar } from "@/components/site/hero-car";
import { INSTAGRAM_URL, REPO_URL, THESIS_URL } from "@/components/site/links";
import { Tour, type TourStop } from "@/components/site/tour";
import { buttonClass } from "@/components/ui/misc";
import { SCREENS } from "@/lib/core/screens";
import { WORKSPACE_RETENTION_DAYS } from "@/ingestion/workspaces";
import captures from "./screens/manifest.json";
import car from "./screens/car.png";
import carPhone from "./screens/car-m.png";
import dashboard from "./screens/dashboard.png";
import dashboardPhone from "./screens/dashboard-m.png";
import driver from "./screens/driver.png";
import driverPhone from "./screens/driver-m.png";
import explorer from "./screens/explorer.png";
import explorerPhone from "./screens/explorer-m.png";
import exportDark from "./screens/export-dark.png";
import exportLight from "./screens/export-light.png";
import file from "./screens/file.png";
import filePhone from "./screens/file-m.png";
import globe from "./screens/globe.png";
import globePhone from "./screens/globe-m.png";
import gap from "./screens/gap.png";
import gapPhone from "./screens/gap-m.png";
import poster from "./screens/poster.png";
import posterPhone from "./screens/poster-m.png";
import resultsGrid from "./screens/results-grid.png";
import resultsGridPhone from "./screens/results-grid-m.png";
import patterns from "./screens/patterns.png";
import patternsPhone from "./screens/patterns-m.png";
import seasons from "./screens/seasons.png";
import seasonsPhone from "./screens/seasons-m.png";
import states from "./screens/states.png";
import statesPhone from "./screens/states-m.png";
import windows from "./screens/windows.png";
import windowsPhone from "./screens/windows-m.png";
import workspace from "./screens/workspace.png";
import workspacePhone from "./screens/workspace-m.png";

export const metadata: Metadata = {
  title: { absolute: "BELACIK.COM Fusion: career data for F1 Manager 24" },
  description: "Open an F1 Manager 24 save in your browser and read its seasons, races, finances, contracts and car development.",
  alternates: { canonical: "/" },
};

/*
 * Landing page: the Core on the demo career as the opening, what it can be asked, the car, then the product in captures.
 * Every picture is an unedited capture (or a chart export) made by scripts/capture-screens.ts from the fictional demo
 * career; the manifest holds its build.
 */
const DEMO = `Demo career, fictional data. Build ${captures.build}.`;
const TOUR: TourStop[] = [
  { id: "windows", title: "The Core: every table and chart", wide: windows, phone: windowsPhone, href: "/core?open=race%20control", open: "Open race control", caption: DEMO, alt: "Four windows over the Core: standings, last race, places round by round and the results grid", text: `${SCREENS.length} windows bring the whole application over the Core. Put them side by side, point at a driver and every window follows. Name one by a line such as standings 2026 constructors.` },
  { id: "file", title: "The Core: one driver", wide: file, phone: filePhone, href: "/core?form=wall", open: "Open the Core", caption: DEMO, alt: "The Core as a wall of rounds and drivers with one driver selected, and the file of the driver beside it", text: "Choose anything and its file opens: what stands out, charts, links and every record. Pin it, compare it, or save it as a table, a picture or a video." },
  { id: "life", title: "A whole career", wide: driver, phone: driverPhone, href: "/drivers", open: "Open the drivers", caption: DEMO, alt: "Driver page: the entire career with a poster made of every race, seasons, milestones and lifetime totals", text: "Everything counts the entire save first, and one season when you ask for it. Real drivers bring their real past with them, so a first win is the first of their life and not of the save. If you want the save alone, one switch does it." },
  { id: "poster", title: "Posters", wide: poster, phone: posterPhone, href: "/poster", open: "Open the posters", caption: DEMO, alt: "Poster of the demo career: a ring of all its races with the winners at the rim", text: "A driver, a constructor, a season or the whole career as one picture, drawn from its races: around the ring runs the calendar, and the further out, the better the finish. Save it as a PNG." },
  { id: "globe", title: "The Core: around the world", wide: globe, phone: globePhone, href: "/core?form=globe", open: "Open the globe", caption: `${DEMO} Land and places of circuits are open data.`, alt: "The Core as a globe: race weekends rise as spires from the circuits", text: "The same records stand at the circuits where they happened. Sixteen shapes, each with a written meaning; replay the career in any of them." },
  { id: "car", title: "Car engineering", wide: car, phone: carPhone, href: "/car", open: "Open the car", caption: DEMO, alt: "Car engineering page: drawing of the car with its parts, the values of the chosen part and its place in the field", text: "Click a part to see every value the save holds for it, its place among all constructors and how it developed. What the game stores, what is calculated and what it means on a real car are labelled apart." },
  { id: "dashboard", title: "The championship", wide: dashboard, phone: dashboardPhone, href: "/dashboard", open: "Open the overview", caption: DEMO, alt: "Overview: calendar strip, title fight, constructors' bars and the points chart of the drivers", text: "Who leads, by how much, and whether it can still change. The table and the chart are one: point at a driver in either." },
  { id: "workspace", title: "Analysis workspace", wide: workspace, phone: workspacePhone, href: "/analysis", open: "Open the workspace", caption: DEMO, alt: "Analysis workspace: drivers in stacked charts over the rounds of a season, with an events lane below", text: "Up to five drivers and four measures share the rounds of a season. Cursor, arrow keys and zoom move every chart together, and the link reopens the view." },
  { id: "results", title: "A season on one sheet", wide: resultsGrid, phone: resultsGridPhone, href: "/seasons", open: "Open the seasons", caption: DEMO, alt: "Results by round: the finishing position of every driver in every round, tinted by outcome", text: "Every driver in every round. The tint shows the outcome, bold is pole position, italics the fastest lap." },
  { id: "patterns", title: "Patterns", wide: patterns, phone: patternsPhone, href: "/patterns", open: "Open the patterns", caption: DEMO, alt: "Patterns page: every driver against every other, with the races one finished ahead of the other", text: "What shows only when the results are read together: who beats whom, a rating from the finishing orders, what a grid place is worth, streaks, form in the rain, and the same results under the points of 1961." },
  { id: "seasons", title: "Two seasons side by side", wide: seasons, phone: seasonsPhone, href: "/compare/seasons", open: "Compare seasons", caption: DEMO, alt: "Compare seasons: two seasons of the demo career with their leaders, and what changed between them", text: "Title race, table, winners, line-ups and circuits of any two seasons. A season that still runs is measured over the same number of rounds, not against a finished one." },
  { id: "gap", title: "Where the points went", wide: gap, phone: gapPhone, href: "/teams", open: "Open the constructors", caption: DEMO, alt: "Constructor page: the points gap to the next constructor in parts, and the rounds that made it", text: "The distance to the next constructor, split into the better car of each race, the other car and sprints. The parts add up to the gap, and the rounds that made most of it stand below." },
  { id: "explorer", title: "Data explorer", wide: explorer, phone: explorerPhone, href: "/data/explorer", open: "Open the explorer", caption: `Generated test save, fictional data. Build ${captures.build}.`, alt: "Data explorer: table list, records of the race results table and the details of one record", text: "Every table of your save with its fields, meaning and stored values. Filter, follow links between records, compare two dates or write a read-only SQL query. It runs on your device." },
];

const STATES_ALT = "Career states: what changed between two dates of the demo career, the own constructor first";

const SPEC: [string, string][] = [
  ["Reads", "F1 Manager 24 career saves (.sav), checked on game version 1.11.0"],
  ["Save file", "Opened in your browser, not uploaded"],
  ["Account", "None; a private link opens your workspace"],
  ["Values", "Stored by the game, or calculated with a published formula"],
  ["Lap times, telemetry", "Not available: empty in every save examined"],
];

type Kept = "Every season" | "Current season" | "Date of the save" | "Calculated" | "Empty";

/** What a save holds, how long the game keeps it and where Fusion shows it. */
const SHEET: { area: string; contents: string; kept: Kept; open: [string, string][] }[] = [
  { area: "Race and sprint results", contents: "Grid, finish, laps, race time, best lap, points, overtakes, safety cars", kept: "Every season", open: [["Calendar and results", "/races"]] },
  { area: "Championship", contents: "Standings after every round, title chances, results grid, season report", kept: "Calculated", open: [["Overview", "/dashboard"], ["Seasons", "/seasons"], ["Season log", "/log"], ["Compare seasons", "/compare/seasons"]] },
  { area: "Patterns and records", contents: "Elo rating, duels, streaks, value of a grid place, form in the rain, milestones, lap records, rivalries, margins", kept: "Calculated", open: [["Patterns and records", "/patterns"]] },
  { area: "Qualifying", contents: "The lap of every driver in Q1, Q2 and Q3, gaps to pole and to the teammate", kept: "Current season", open: [["Qualifying", "/qualifying"]] },
  { area: "Practice and pit stops", contents: "Best laps and laps run; every stage of every stop", kept: "Current season", open: [["Pit crews", "/paddock/pit-stops"]] },
  { area: "Finances", contents: "Balances, transactions and budgets of every constructor", kept: "Current season", open: [["Finances", "/paddock/finances"]] },
  { area: "Drivers and staff", contents: "Attributes, contracts, salaries, career records", kept: "Date of the save", open: [["Drivers", "/drivers"], ["Contracts and market", "/paddock/market"]] },
  { area: "Car and factory", contents: "Part designs and values, part condition, power units, buildings", kept: "Date of the save", open: [["Car development", "/paddock/development"], ["Reliability", "/reliability"], ["Facilities", "/paddock/facilities"]] },
  { area: "Laps, sectors, telemetry", contents: "The tables for laps and sectors exist but hold no rows; no telemetry was found", kept: "Empty", open: [] },
];

const ASK: [string, string][] = [
  ["most wins", "A ranking over the whole career, with every win behind it"],
  ["who can still win the title", "Everyday words open the window that answers, here the title race round by round"],
  ["spending by team", "Sums and counts, grouped by constructor, driver, race or season"],
  ["slowest pit stop", "One record, and the race, crew and driver it belongs to"],
  ["results grid>10 position<=3", "An exact query over the fields of a kind of record"],
  ["fields meaning~tyre", "What the save itself holds, field by field"],
];

const PRIVACY: [string, string][] = [
  ["The save file", "On your device. The Data explorer keeps a copy in this browser only if you ask it to."],
  ["The extracted career", "In our database, in a workspace opened by your private link."],
  ["Table and field names, row counts, number ranges", "In our database, for the coverage page. No text from the save."],
  ["Your name, logos and in-game mail", "Not imported. Only the Data explorer can show them, on your device."],
];

export default function LandingPage() {
  return (
    <>
      <section data-theme="dark" className="hero bg-bg text-fg">
        <HeroCore>
          <h1>
            <Image src="/brand/belacik-com-fusion-light.png" alt="BELACIK.COM Fusion" width={1466} height={326} priority unoptimized className="h-auto w-full max-w-[520px]" />
            <span className="sr-only"> for F1 Manager 24</span>
          </h1>
          <p className="mt-5 max-w-[36rem] text-[19px] leading-8 text-fg-2">
            Load an F1 Manager 24 career save. Every result, contract, pit stop and payment in it becomes a point of light you can open, follow and question.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/data/import" className={`${buttonClass("primary")} h-10 px-5 text-sm`}>
              Import a save
            </Link>
            <form action={loadFixtureAction}>
              <button className={`${buttonClass("secondary")} h-10 px-5 text-sm`}>Try the demo career</button>
            </form>
            <a href={REPO_URL} className="link h-10 content-center px-2 text-sm max-sm:basis-full max-sm:px-0" target="_blank" rel="noopener noreferrer">
              Source on GitHub
            </a>
          </div>
        </HeroCore>
        <div className="border-t border-line">
          <dl className="mx-auto grid max-w-[1320px] gap-x-8 px-4 text-[13px] sm:grid-cols-2 md:px-6 lg:grid-cols-5">
            {SPEC.map(([k, v]) => (
              <div key={k} className="border-line py-3.5 max-lg:border-b">
                <dt className="text-xs text-fg-3">{k}</dt>
                <dd className="mt-0.5 leading-5">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="ask" className="border-t border-line bg-bg-2">
        <div className="mx-auto grid max-w-[1320px] gap-x-14 gap-y-8 px-4 py-14 md:px-6 md:py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div>
            <h2 id="ask" className="display text-[40px] leading-[44px] max-sm:text-[30px] max-sm:leading-9">Ask it anything the save knows</h2>
            <p className="mt-4 text-[15px] leading-7 text-fg-2">
              The Core has a console. It reads plain questions, comparisons and exact queries, shows how it understood them, and answers from the stored records. There is no language model behind it: nothing is guessed, and nothing leaves for another service.
            </p>
            <p className="mt-3 text-[15px] leading-7 text-fg-2">Start with a name. Every answer leads to the records behind it, and every record to the next thing.</p>
          </div>
          <dl className="border-t border-line-strong">
            {ASK.map(([line, what]) => (
              <div key={line} className="grid items-baseline gap-x-6 gap-y-0.5 border-b border-line py-2.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <dt className="min-w-0">
                  <Link href={`/core?ask=${encodeURIComponent(line)}`} className="mono text-[13px] text-accent hover:underline">&gt; {line}</Link>
                </dt>
                <dd className="text-[13px] leading-5 text-fg-2">{what}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="car-part-by-part" className="border-t border-line bg-bg">
        <HeroCar>
          <h2 id="car-part-by-part" className="display text-[40px] leading-[44px] max-sm:text-[30px] max-sm:leading-9">The car, part by part</h2>
          <p className="mt-4 max-w-[36rem] text-[15px] leading-7 text-fg-2">Choose a part to see which values a save holds for it. In your career each one is ranked against every other constructor.</p>
        </HeroCar>
      </section>

      <section id="capabilities" data-theme="dark" className="scroll-mt-4 border-t border-line bg-bg-2 text-fg">
        <div className="mx-auto max-w-[1320px] px-4 py-14 md:px-6 md:py-20">
          <h2 className="display mb-8 text-[40px] font-extrabold leading-[44px] max-sm:text-[30px] max-sm:leading-9">One save, every way to read it</h2>
          <Tour stops={TOUR} />
        </div>
      </section>

      <Band>
        <Lead title="What a save holds" more={["Data reference", "/docs/data"]}>
          Each value is stored by the game or calculated from stored values with a published formula. The third column shows how long the game itself keeps it.
        </Lead>
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="max-md:hidden">
            <tr className="border-y-2 border-fg text-xs text-fg-2">
              <th className="py-2 pr-6 font-medium">Area</th>
              <th className="py-2 pr-6 font-medium">In the save</th>
              <th className="py-2 pr-6 font-medium">Kept by the game</th>
              <th className="py-2 font-medium">In Fusion</th>
            </tr>
          </thead>
          <tbody className="max-md:block max-md:border-t-2 max-md:border-fg">
            {SHEET.map((r) => (
              <tr key={r.area} className="border-b border-line align-top max-md:block max-md:py-3 md:[&>*]:py-3">
                <th scope="row" className="pr-6 text-left font-semibold max-md:block">
                  {r.area}
                </th>
                <td className="pr-6 leading-5 text-fg-2 max-md:block">{r.contents}</td>
                <td className={`whitespace-nowrap pr-6 max-md:block ${r.kept === "Empty" ? "text-fg-3" : ""}`}>
                  <span className="text-fg-3 md:hidden">Kept: </span>
                  {r.kept}
                </td>
                <td className="max-md:block">
                  <span className="flex flex-wrap gap-x-4 md:flex-col">
                    {r.open.length ? (
                      r.open.map(([label, href]) => (
                        <Link key={href} href={href} className="link min-h-6">
                          {label}
                        </Link>
                      ))
                    ) : (
                      <span className="text-fg-3">Not available</span>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Band>

      <Band tint>
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Lead title="The game forgets. Your workspace does not." more={["Career states", "/career"]}>
            When a new season starts, F1 Manager 24 drops last season&apos;s qualifying, practice, pit stops and transactions from the save. Import once per season and Fusion keeps them. A save can also contain earlier states of the same career, so
            two dates can often be compared from the first import.
          </Lead>
          <figure>
            <div className="overflow-hidden rounded-sm border border-line-strong">
              <Image src={states} alt={STATES_ALT} sizes="(min-width: 1024px) 660px, 100vw" className="h-auto w-full max-sm:hidden" />
              <Image src={statesPhone} alt={STATES_ALT} sizes="100vw" className="h-auto w-full sm:hidden" />
            </div>
            <figcaption className="mt-2 text-xs text-fg-3">{DEMO}</figcaption>
          </figure>
        </div>
      </Band>

      <Band>
        <Lead title="Charts you can take with you" more={["Set your own defaults", "/settings"]}>
          Colours, lines, points, grid, text, legend and height of every chart are yours to set, once or for all of them. Then save the chart as a picture for a dark or a light page, with a transparent background if you like, or copy its values
          into a spreadsheet.
        </Lead>
        <div className="grid gap-5 md:grid-cols-2">
          {([[exportDark, "dark"], [exportLight, "light"]] as const).map(([src, look]) => (
            <figure key={look}>
              <Image src={src} alt={`Drivers' championship of the demo career, exported for a ${look} page`} sizes="(min-width: 768px) 560px, 100vw" className="h-auto w-full border border-line-strong" />
              <figcaption className="mt-2 text-xs text-fg-3">The exported file for a {look} page. {DEMO}</figcaption>
            </figure>
          ))}
        </div>
      </Band>

      <Band tint>
        <Lead title="Where your data is" more={["Privacy and workspaces", "/docs#privacy"]}>
          Anyone who has your private link can read and delete the workspace, so share it only on purpose. A workspace nobody opens for {WORKSPACE_RETENTION_DAYS} days is deleted.
        </Lead>
        <dl className="border-t-2 border-fg text-[14px]">
          {PRIVACY.map(([k, v]) => (
            <div key={k} className="grid gap-x-8 gap-y-1 border-b border-line py-3 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              <dt className="font-semibold">{k}</dt>
              <dd className="text-fg-2">{v}</dd>
            </div>
          ))}
        </dl>
      </Band>

      <Band>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <h2 className="display text-[32px] font-extrabold leading-9">The project</h2>
          <div className="space-y-4 text-[15px] leading-7 text-fg-2">
            <p>
              Fusion is the practical part of Randy Belacik&apos;s maturitná práca, a Slovak secondary-school thesis on databases and motorsport data. The source is public to read; all rights are reserved.
            </p>
            <p className="flex flex-wrap gap-x-6 text-sm [&>*]:min-h-6">
              <Link href="/about" className="link">
                About the project
              </Link>
              {(
                [
                  ["Thesis text (Slovak)", THESIS_URL],
                  ["GitHub", REPO_URL],
                  ["Instagram", INSTAGRAM_URL],
                ] as const
              ).map(([label, href]) => (
                <a key={href} href={href} className="link" target="_blank" rel="noopener noreferrer">
                  {label}
                </a>
              ))}
            </p>
          </div>
        </div>
      </Band>
    </>
  );
}

function Band({ tint, children }: { tint?: boolean; children: ReactNode }) {
  return (
    <section className={tint ? "border-y border-line bg-bg" : "bg-panel"}>
      <div className="mx-auto max-w-[1320px] px-4 py-14 md:px-6 md:py-20">{children}</div>
    </section>
  );
}

function Lead({ title, children, more: [label, href] }: { title: string; children: ReactNode; more: [string, string] }) {
  return (
    <div className="mb-6 max-w-2xl">
      <h2 className="display text-[32px] font-extrabold leading-9">{title}</h2>
      <p className="mt-3 text-[15px] leading-7 text-fg-2">{children}</p>
      <Link href={href} className="link mt-3 inline-block text-sm">
        {label}
      </Link>
    </div>
  );
}
