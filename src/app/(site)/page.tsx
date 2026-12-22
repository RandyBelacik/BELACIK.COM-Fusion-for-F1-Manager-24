import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { loadFixtureAction } from "@/app/(app)/data/actions";
import { INSTAGRAM_URL, REPO_URL, THESIS_URL } from "@/components/site/links";
import { buttonClass } from "@/components/ui/misc";
import { WORKSPACE_RETENTION_DAYS } from "@/ingestion/workspaces";
import captures from "./screens/manifest.json";
import classification from "./screens/classification.png";
import classificationPhone from "./screens/classification-m.png";
import explorer from "./screens/explorer.png";
import explorerPhone from "./screens/explorer-m.png";
import gap from "./screens/gap.png";
import gapPhone from "./screens/gap-m.png";
import qualifying from "./screens/qualifying.png";
import qualifyingPhone from "./screens/qualifying-m.png";
import resultsGrid from "./screens/results-grid.png";
import resultsGridPhone from "./screens/results-grid-m.png";
import states from "./screens/states.png";
import statesPhone from "./screens/states-m.png";
import workspace from "./screens/workspace.png";
import workspacePhone from "./screens/workspace-m.png";

export const metadata: Metadata = {
  title: { absolute: "BELACIK.COM Fusion: career data for F1 Manager 24" },
  description: "Open an F1 Manager 24 save in your browser and read its seasons, races, finances, contracts and car development.",
  alternates: { canonical: "/" },
};

/*
 * Landing page: a graphite opening with the brand lockup, the product itself, then paper and tables. Every picture is
 * an unedited capture made by scripts/capture-screens.mjs from the fictional demo career; the manifest holds its build.
 */

/** Desktop capture and phone capture. Imported, so a new capture gets a new address and no cache serves the old one. */
const SHOTS = {
  workspace: [workspace, workspacePhone],
  states: [states, statesPhone],
  explorer: [explorer, explorerPhone],
  "results-grid": [resultsGrid, resultsGridPhone],
  classification: [classification, classificationPhone],
  gap: [gap, gapPhone],
  qualifying: [qualifying, qualifyingPhone],
} as const;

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
  { area: "Championship", contents: "Standings after every round, title chances, results grid, season report", kept: "Calculated", open: [["Overview", "/dashboard"], ["Seasons", "/seasons"]] },
  { area: "Qualifying", contents: "The lap of every driver in Q1, Q2 and Q3, gaps to pole and to the teammate", kept: "Current season", open: [["Qualifying", "/qualifying"]] },
  { area: "Practice and pit stops", contents: "Best laps and laps run; every stage of every stop", kept: "Current season", open: [["Pit crews", "/paddock/pit-stops"]] },
  { area: "Finances", contents: "Balances, transactions and budgets of every constructor", kept: "Current season", open: [["Finances", "/paddock/finances"]] },
  { area: "Drivers and staff", contents: "Attributes, contracts, salaries, career records", kept: "Date of the save", open: [["Drivers", "/drivers"], ["Contracts and market", "/paddock/market"]] },
  { area: "Car and factory", contents: "Part designs and values, part condition, power units, buildings", kept: "Date of the save", open: [["Car development", "/paddock/development"], ["Reliability", "/reliability"], ["Facilities", "/paddock/facilities"]] },
  { area: "Laps, sectors, telemetry", contents: "The tables for laps and sectors exist but hold no rows; no telemetry was found", kept: "Empty", open: [] },
];

const PRIVACY: [string, string][] = [
  ["The save file", "On your device. The Data explorer keeps a copy in this browser only if you ask it to."],
  ["The extracted career", "In our database, in a workspace opened by your private link."],
  ["Table and field names, row counts, number ranges", "In our database, for the coverage page. No text from the save."],
  ["Your name, logos and in-game mail", "Not imported. Only the Data explorer can show them, on your device."],
];

export default function LandingPage() {
  const version = process.env.NEXT_PUBLIC_BUILD_VERSION || "0.1.dev";
  return (
    <>
      <section data-theme="dark" className="bg-bg text-fg">
        <div className="mx-auto max-w-[1200px] px-4 pb-12 pt-14 md:px-6 md:pb-16 md:pt-20">
          <h1>
            <Image src="/brand/belacik-com-fusion-light.png" alt="BELACIK.COM Fusion" width={1466} height={326} priority unoptimized className="h-auto w-full max-w-[560px]" />
            <span className="mt-5 block text-[15px] font-normal text-fg-2">for F1 Manager 24</span>
          </h1>
          <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
            <div>
              <p className="max-w-[40rem] text-[19px] leading-8 text-fg-2">
                Import a career save and read it as data: every race and season, the money, contracts and car parts behind them, and the raw tables they came from.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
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
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 border-t-2 border-fg text-[13px] [&>*]:border-b [&>*]:border-line [&>*]:py-2.5">
              {SPEC.map(([k, v]) => (
                <Fragment key={k}>
                  <dt className="text-fg-3">{k}</dt>
                  <dd>{v}</dd>
                </Fragment>
              ))}
              <dt className="text-fg-3">Build</dt>
              <dd className="num">{version}</dd>
            </dl>
          </div>
        </div>
      </section>

      <section id="capabilities" data-theme="dark" className="scroll-mt-4 bg-bg text-fg">
        <div className="mx-auto max-w-[1200px] px-4 pb-16 md:px-6 md:pb-20">
          <Shot
            file="workspace"
            alt="Analysis workspace: three drivers in stacked charts over the rounds of a season, with an events lane below"
            sizes="(min-width: 1200px) 1152px, 100vw"
          />
          <div className="mt-6 grid gap-x-10 gap-y-3 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
            <h2 className="display text-[28px] font-extrabold leading-8">One round axis for everything</h2>
            <p className="text-[15px] leading-7 text-fg-2">
              Up to five drivers and four measures share the rounds of a season. The cursor, the arrow keys and the zoom move every chart together, and wins, poles and retirements sit on the same rounds underneath. Copy the link to reopen the view,
              or download the values as CSV.
            </p>
          </div>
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
          <Shot file="states" alt="Career states: what changed between two dates of the demo career, the own constructor first" sizes="(min-width: 1024px) 660px, 100vw" />
        </div>
      </Band>

      <Band>
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <Shot file="explorer" alt="Data explorer: table list, records of the race results table and the details of one record" sizes="(min-width: 1024px) 660px, 100vw" caption="Generated test save, fictional data." />
          <Lead title="Open any table" more={["Data explorer", "/data/explorer"]}>
            The Data explorer lists every table of your save with its fields, meaning and stored values. Filter and sort records, follow links between them, compare two dates or write a read-only SQL query. It runs on your device. Fields whose
            meaning is not confirmed say so.
          </Lead>
        </div>
      </Band>

      <Band tint>
        <h2 className="display text-[32px] font-extrabold leading-9">A season on one sheet</h2>
        <p className="mt-3 max-w-2xl text-[15px] leading-7 text-fg-2">Every driver in every round. The tint shows the outcome, bold is pole position, italics the fastest lap.</p>
        <div className="mt-6">
          <Shot file="results-grid" alt="Results by round: the finishing position of every driver in every round, tinted by outcome" sizes="(min-width: 1200px) 1152px, 100vw" />
        </div>
        <div className="mt-10 grid items-start gap-8 lg:grid-cols-2">
          <Shot file="classification" alt="Race page with classification, weekend facts and average lap against the winner" sizes="(min-width: 1024px) 560px, 100vw" caption="A race weekend, from the grid to the pit stops." />
          <Shot file="qualifying" alt="Qualifying analysis: gaps to pole and to the teammate for every driver" sizes="(min-width: 1024px) 560px, 100vw" caption="One-lap pace over the season, against pole and the teammate." />
        </div>
      </Band>

      <Band>
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Lead title="Where the points went" more={["Methodology", "/docs/methodology"]}>
            A standings table says how far a constructor is behind. Fusion splits that distance into the better car of each race, the other car and sprints; the parts add up to the gap. Below it stand the rounds that made most of it, with the finish
            and grid place of both cars, so you can see whether the points went in qualifying, in the race or in the sprint.
          </Lead>
          <Shot file="gap" alt="Constructor page: the points gap to the next constructor in parts, and the rounds that made it with the finish and grid place of both cars" sizes="(min-width: 1024px) 660px, 100vw" caption="A constructor of the demo career against the one ahead." />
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
      <div className="mx-auto max-w-[1200px] px-4 py-14 md:px-6 md:py-20">{children}</div>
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

/** A capture with its caption. Phones get a capture of the phone layout instead of a tiny desktop one. */
function Shot({ file, alt, sizes, caption }: { file: keyof typeof SHOTS; alt: string; sizes: string; caption?: string }) {
  const [wide, phone] = SHOTS[file];
  return (
    <figure>
      <div className="overflow-hidden rounded border border-line-strong">
        <Image src={wide} alt={alt} sizes={sizes} className="h-auto w-full max-sm:hidden" />
        <Image src={phone} alt={alt} sizes="100vw" className="h-auto w-full sm:hidden" />
      </div>
      <figcaption className="mt-2 text-xs leading-5 text-fg-3">
        {caption ?? "Demo career, fictional data."} Captured in Build {captures.build}.
      </figcaption>
    </figure>
  );
}
