import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { loadFixtureAction } from "@/app/(app)/data/actions";
import { ChooseSave } from "@/components/site/choose-save";
import { LandingReel } from "@/components/site/reel";
import { HeroCar } from "@/components/site/hero-car";
import { REPO_URL, THESIS_URL } from "@/components/site/links";
import { Tour, type TourStop } from "@/components/site/tour";
import { buttonClass } from "@/components/ui/misc";
import { FORMATIONS } from "@/lib/core/layout";
import { DESIGNS } from "@/lib/core/poster";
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
 * Landing page: the Core on the demo career as a film, the product in captures, the car, what a save keeps against what stays here.
 * Every picture is an unedited capture (or a chart export) made by scripts/capture-screens.ts from the fictional demo
 * career; the manifest holds its build.
 */
const DEMO = `Demo career, fictional data. Build ${captures.build}.`;
const TOUR: TourStop[] = [
  { id: "windows", short: "Windows", title: "The Core: every table and chart", wide: windows, phone: windowsPhone, href: "/core?open=race%20control", open: "Open race control", caption: DEMO, alt: "Four windows over the Core: standings, last race, places round by round and the results grid", text: `${SCREENS.length} windows bring the whole application over the Core. Put them side by side, point at a driver and every window follows. Name one by a line such as standings 2026 constructors.` },
  { id: "file", short: "One driver", title: "The Core: one driver", wide: file, phone: filePhone, href: "/core?form=wall", open: "Open the Core", caption: DEMO, alt: "The Core as a wall of rounds and drivers with one driver selected, and the file of the driver beside it", text: "Choose anything and its file opens: what stands out, charts, links and every record. Pin it, compare it, or save it as a table, a picture or a video." },
  { id: "life", short: "A whole career", title: "A whole career", wide: driver, phone: driverPhone, href: "/drivers", open: "Open the drivers", caption: DEMO, alt: "Driver page: a wheel with a ray for every race of the career and the name in its middle", text: "Everything counts the entire save first, and one season when you ask for it. Real drivers bring their real past with them, so a first win is the first of their life and not of the save. If you want the save alone, one switch does it." },
  { id: "poster", short: "Posters", title: "Posters", wide: poster, phone: posterPhone, href: "/poster", open: "Open the posters", caption: DEMO, alt: "The poster studio with the demo career as a ring of its races, and the designs beside it", text: `A driver, a constructor, a race, a season or the whole career as one picture, drawn from its races in ${DESIGNS.length} designs. Choose the ground, the colours, the words and the figures, then save it to share, to print or as a video.` },
  { id: "globe", short: "The world", title: "The Core: around the world", wide: globe, phone: globePhone, href: "/core?form=globe", open: "Open the globe", caption: `${DEMO} Land and places of circuits are open data.`, alt: "The Core as a globe: race weekends rise as spires from the circuits", text: `The same records stand at the circuits where they happened. ${FORMATIONS.length} shapes, each with a written meaning; replay the career in any of them.` },
  { id: "car", short: "The car", title: "Car engineering", wide: car, phone: carPhone, href: "/car", open: "Open the car", caption: DEMO, alt: "Car engineering page: drawing of the car with its parts, the values of the chosen part and its place in the field", text: "Click a part to see every value the save holds for it, its place among all constructors and how it developed. What the game stores, what is calculated and what it means on a real car are labelled apart." },
  { id: "dashboard", short: "Championship", title: "The championship", wide: dashboard, phone: dashboardPhone, href: "/dashboard", open: "Open the overview", caption: DEMO, alt: "Overview: a gate for every race in the colour of its winner, the line of one team across them, and the winners from race to race", text: "Who leads, by how much, and whether it can still change. The table and the chart are one: point at a driver in either." },
  { id: "workspace", short: "Workspace", title: "Analysis workspace", wide: workspace, phone: workspacePhone, href: "/analysis", open: "Open the workspace", caption: DEMO, alt: "Analysis workspace: drivers in stacked charts over the rounds of a season, with an events lane below", text: "Up to five drivers and four measures share the rounds of a season. Cursor, arrow keys and zoom move every chart together, and the link reopens the view." },
  { id: "results", short: "One season", title: "A season on one sheet", wide: resultsGrid, phone: resultsGridPhone, href: "/seasons", open: "Open the seasons", caption: DEMO, alt: "Results by round: the finishing position of every driver in every round, tinted by outcome", text: "Every driver in every round. The tint shows the outcome, bold is pole position, italics the fastest lap." },
  { id: "patterns", short: "Patterns", title: "Patterns", wide: patterns, phone: patternsPhone, href: "/patterns", open: "Open the patterns", caption: DEMO, alt: "Patterns page: every driver against every other, with the races one finished ahead of the other", text: "What shows only when the results are read together: who beats whom, a rating from the finishing orders, what a grid place is worth, streaks, form in the rain, and the same results under the points of 1961." },
  { id: "seasons", short: "Two seasons", title: "Two seasons side by side", wide: seasons, phone: seasonsPhone, href: "/compare/seasons", open: "Compare seasons", caption: DEMO, alt: "Compare seasons: two seasons of the demo career with their leaders, and what changed between them", text: "Title race, table, winners, line-ups and circuits of any two seasons. A season that still runs is measured over the same number of rounds, not against a finished one." },
  { id: "gap", whole: true, short: "The gap", title: "Where the points went", wide: gap, phone: gapPhone, href: "/teams", open: "Open the constructors", caption: DEMO, alt: "Constructor page: the points gap to the next constructor in parts, and the rounds that made it", text: "The distance to the next constructor, split into the better car of each race, the other car and sprints. The parts add up to the gap, and the rounds that made most of it stand below." },
  { id: "charts", whole: true, short: "Charts to keep", title: "Charts you can take with you", wide: exportLight, phone: exportLight, href: "/settings", open: "Set your own defaults", caption: `The exported file for a light page. ${DEMO}`, alt: "Drivers' championship of the demo career, exported for a light page", text: "Colours, lines, grid, legend and height of every chart are yours to set. Save a chart as a picture for a dark or a light page, or copy its values into a spreadsheet." },
  { id: "states", short: "Two dates", title: "What changed between two dates", wide: states, phone: statesPhone, href: "/career", open: "Career states", caption: DEMO, alt: "Career states: what changed between two dates of the demo career, the own constructor first", text: "A save can also contain earlier states of the same career, so two dates can often be compared from the first import." },
  { id: "explorer", short: "Every table", title: "Data explorer", wide: explorer, phone: explorerPhone, href: "/data/explorer", open: "Open the explorer", caption: `Generated test save, fictional data. Build ${captures.build}.`, alt: "Data explorer: table list, records of the race results table and the details of one record", text: "Every table of your save with its fields, meaning and stored values. Filter, follow links between records, compare two dates or write a read-only SQL query. It runs on your device." },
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

/** Where data stands, in three places. */
const PLACES: [string, string][] = [
  ["On your device", "The save itself. It is opened in this browser and never uploaded. The Data explorer keeps a copy here only if you ask it to."],
  ["In your workspace", "The career that was read, and names and counts of tables for the coverage page. A private link opens it; there is no account."],
  ["Nowhere", "Your name, your logos and the in-game mail. They are not imported; only the Data explorer can show them, on your device."],
];

/** Five seasons of a career: what of one kind of data is still there at the end. */
const marks = (kept: Kept, here: boolean) =>
  Array.from({ length: 5 }, (_, i) => (kept === "Empty" ? "none" : kept === "Date of the save" ? (here || i === 4 ? "end" : "none") : here || kept !== "Current season" || i === 4 ? "whole" : "none"));

export default function LandingPage() {
  return (
    <>
      <LandingReel
        end={
          <div className="flex flex-wrap items-center gap-3">
            <ChooseSave />
            <Demo />
          </div>
        }
      >
        <h1>
          <Image src="/brand/belacik-com-fusion-light.png" alt="BELACIK.COM Fusion" width={1466} height={326} priority unoptimized className="h-auto w-full" />
          <span className="sr-only"> for F1 Manager 24</span>
        </h1>
        <div>
          <p>Load an F1 Manager 24 career save. Every result, contract, pit stop and payment in it becomes a point of light you can open, follow and question.</p>
          <div className="reel-go">
            <ChooseSave anywhere />
            <Demo />
          </div>
          <p className="reel-small">Or drop it anywhere on this page. The save is read in your browser and never uploaded.</p>
        </div>
      </LandingReel>

      <section id="capabilities" aria-label="The product in pictures" className="land scroll-mt-4">
        <div className="land-in">
          <Tour stops={TOUR} />
        </div>
      </section>

      <section aria-labelledby="car-part-by-part">
        <HeroCar>
          <h2 id="car-part-by-part" className="land-title">The car, part by part</h2>
          <p className="land-lead">Choose a part to see which values a save holds for it. In your career each one is ranked against every other constructor.</p>
        </HeroCar>
      </section>

      <section aria-labelledby="kept" className="land">
        <div className="land-in">
          <h2 id="kept" className="land-title max-w-[14em]">The game forgets. Your workspace does not.</h2>
          <p className="land-lead">
            When a new season starts, F1 Manager 24 drops last season&apos;s qualifying, practice, pit stops and transactions from the save. Import once per season and Fusion keeps them.
          </p>
          <div className="kept">
            <div className="kept-head" aria-hidden>
              <span>Five seasons of a career, the newest on the right</span>
              <span><b>In the save</b>what the game still holds</span>
              <span><b>In Fusion</b>with one import every season</span>
              <span className="max-lg:hidden">Where to find it</span>
            </div>
            {SHEET.map((r) => (
              <div key={r.area}>
                <div>
                  <h3>{r.area}</h3>
                  <p>{r.contents}</p>
                  <p className="sr-only">Kept by the game: {r.kept}</p>
                </div>
                {[false, true].map((here) => (
                  <div key={String(here)} className={`kept-run${here ? " is-here" : ""}`} aria-hidden>
                    {marks(r.kept, here).map((m, i) => <i key={i} data-is={m} />)}
                  </div>
                ))}
                <p className="kept-links">
                  {r.open.length ? r.open.map(([label, href]) => <Link key={href} href={href} className="link min-h-6">{label}</Link>) : <span className="text-fg-3">Not available</span>}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-fg-3">
            A filled season is kept whole. A thin mark is the state on one date. <Link href="/docs/data" className="link">Data reference</Link>
          </p>
        </div>
      </section>

      <section aria-labelledby="places" className="land">
        <div className="land-in">
          <h2 id="places" className="land-title">Where your data is</h2>
          <dl className="land-three">
            {PLACES.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-8 max-w-[46rem] text-sm leading-6 text-fg-3">
            Anyone who has your private link can read and delete the workspace, so share it only on purpose. A workspace nobody opens for {WORKSPACE_RETENTION_DAYS} days is deleted. <Link href="/docs#privacy" className="link">Privacy and workspaces</Link>
          </p>
        </div>
      </section>

      <section aria-labelledby="yours" className="land">
        <div className="land-in land-end">
          <div>
            <h2 id="yours" className="land-title">Now open yours</h2>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <ChooseSave />
              <Demo />
            </div>
            <p className="mt-4 text-[0.8125rem] text-fg-3">F1 Manager 24 career saves (.sav), checked on game version 1.11.0.</p>
          </div>
          <div className="text-[0.9375rem] leading-6 text-fg-2">
            <p>Fusion is the practical part of Randy Belacik&apos;s maturitná práca, a Slovak secondary-school thesis on databases and motorsport data. The source is public to read; all rights are reserved.</p>
            <p className="mt-3 flex flex-wrap gap-x-5 text-sm [&>*]:min-h-6">
              <Link href="/about" className="link">About the project</Link>
              <a href={THESIS_URL} className="link" target="_blank" rel="noopener noreferrer">Thesis text (Slovak)</a>
              <a href={REPO_URL} className="link" target="_blank" rel="noopener noreferrer">GitHub</a>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

function Demo() {
  return (
    <form action={loadFixtureAction}>
      <button className={`${buttonClass("secondary")} h-12 px-6 text-[0.9375rem]`}>Try the demo career</button>
    </form>
  );
}
