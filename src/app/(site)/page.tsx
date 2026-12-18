import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Fragment } from "react";
import { buttonClass } from "@/components/ui/misc";
import { INSTAGRAM_URL, REPO_URL, THESIS_URL } from "@/components/site/links";
import { PARAMETERS } from "@/lib/analytics";

export const metadata: Metadata = {
  title: { absolute: "BELACIK.COM Fusion, career analytics for F1 Manager 24" },
};

/*
 * Landing page, "classification sheet": a graphite opening (brand lockup, then the product itself at 1:1 scale) followed
 * by white paper and tables. Every screenshot is an unedited capture of the current build using the fictional demo career.
 */

/** What the workspace screenshot shows, in the order it reads from left to right. */
const CALLOUTS = [
  { title: "Parameters with provenance", text: `${PARAMETERS.length} per-round parameters, each tagged measured (recorded by the game) or calculated.` },
  { title: "Drivers on one axis", text: "Up to six drivers. Team colours are checked for contrast and teammates share a hue." },
  { title: "One cursor, one zoom", text: "Stacked panels share the round axis: hover, arrow keys and zoom move all of them together." },
  { title: "Events lane", text: "Wins, podiums, poles, fastest laps and retirements, by shape, under the same rounds." },
  { title: "Export and share", text: "Download the plotted values as CSV or copy a link that reopens exactly this view." },
];

/** Page names as the application's navigation shows them. */
const PAGE_NAME: Record<string, string> = {
  "/races": "Calendar and results",
  "/dashboard": "Overview",
  "/seasons": "Seasons",
  "/drivers": "Drivers",
  "/teams": "Constructors",
  "/analysis": "Analysis workspace",
  "/compare/drivers": "Compare drivers",
  "/paddock/market": "Contracts and market",
  "/paddock/finances": "Finances",
  "/paddock/development": "Car development",
  "/paddock/facilities": "Facilities",
  "/paddock/pit-stops": "Pit crews",
};

/** Hero spec sheet: plain facts that hold for every deployment. */
const SPEC: [string, string][] = [
  ["Reads", "F1 Manager 24 career saves (.sav)"],
  ["Parsing", "In your browser; the file is not uploaded"],
  ["Stores", "The extracted career, in a private workspace"],
  ["Shows", `Standings, results, comparisons, ${PARAMETERS.length} per-round parameters, team operations`],
  ["Does not show", "Lap-by-lap times, telemetry or anything estimated"],
];

type Provenance = "Measured" | "Calculated" | "Measured and calculated" | "Not in the save";

/** What one save gives you. Routes are real application routes. */
const SHEET: { area: string; contents: string; provenance: Provenance; routes: string[] }[] = [
  {
    area: "Race results",
    contents: "Classification, grid slot, status, laps, points and fastest lap of every race and sprint",
    provenance: "Measured",
    routes: ["/races"],
  },
  { area: "Qualifying", contents: "Final qualifying order and best lap times", provenance: "Measured", routes: ["/races"] },
  {
    area: "Standings",
    contents: "Drivers' and constructors' championship after every round, derived from the results",
    provenance: "Calculated",
    routes: ["/dashboard", "/seasons"],
  },
  {
    area: "Profiles",
    contents: "Season-by-season records, teammate head-to-head, points per round, contracts",
    provenance: "Measured and calculated",
    routes: ["/drivers", "/teams"],
  },
  {
    area: "Analysis",
    contents: `${PARAMETERS.length} per-round parameters with published formulas, range statistics, comparisons`,
    provenance: "Measured and calculated",
    routes: ["/analysis", "/compare/drivers"],
  },
  { area: "Contracts and market", contents: "Driver contracts, salaries and the transfer market", provenance: "Measured", routes: ["/paddock/market"] },
  {
    area: "Finances",
    contents: "Team balances and transactions; balance over time is rebuilt from the ledger",
    provenance: "Measured and calculated",
    routes: ["/paddock/finances"],
  },
  {
    area: "Car development",
    contents: "Part designs, spend and stored part values (units unverified)",
    provenance: "Measured",
    routes: ["/paddock/development"],
  },
  {
    area: "Facilities and pit crews",
    contents: "Headquarters building levels; pit stop stage durations and the crew award",
    provenance: "Measured",
    routes: ["/paddock/facilities", "/paddock/pit-stops"],
  },
  { area: "Laps and telemetry", contents: "Lap-by-lap times, telemetry, tyre stints and gaps in seconds", provenance: "Not in the save", routes: [] },
];

export default function LandingPage() {
  const version = process.env.NEXT_PUBLIC_BUILD_VERSION || "0.1.dev";
  return (
    <>
      {/* Hero: the supplied brand lockup is the headline, on the same graphite as the application. */}
      <section data-theme="dark" className="border-b border-line bg-bg text-fg">
        <div className="mx-auto max-w-[1200px] px-4 pb-14 pt-16 md:px-6 md:pb-20 md:pt-20">
          <h1>
            <Image
              src="/brand/belacik-com-fusion-light.png"
              alt="BELACIK.COM Fusion"
              width={1466}
              height={326}
              priority
              unoptimized
              className="h-auto w-full max-w-[560px]"
            />
            <span className="mt-5 block text-[15px] font-normal text-fg-2">for F1 Manager 24</span>
          </h1>
          <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
            <div>
              <p className="max-w-[40rem] text-[19px] leading-8 text-fg-2">
                Career analytics for F1 Manager 24. Import a save and read its standings, race classifications, comparisons and team operations. The file is
                parsed in your browser and nothing is estimated.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-3">
                <Link href="/dashboard" className={`${buttonClass("primary")} h-10 px-5 text-sm`}>
                  Open the app
                </Link>
                <Link href="/docs" className={`${buttonClass("secondary")} h-10 px-5 text-sm`}>
                  Read the documentation
                </Link>
                <a href={REPO_URL} className="link h-10 content-center px-2 text-sm max-sm:basis-full max-sm:px-0" target="_blank" rel="noopener noreferrer">
                  Source on GitHub
                </a>
              </div>
            </div>
            {/* Facts about the product, set as a spec sheet. */}
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 border-t-2 border-fg text-[13px] [&>*]:border-b [&>*]:border-line [&>*]:py-2.5">
              {SPEC.map(([k, v]) => (
                <Fragment key={k}>
                  <dt className="text-fg-3">{k}</dt>
                  <dd className="text-fg">{v}</dd>
                </Fragment>
              ))}
              <dt className="text-fg-3">Build</dt>
              <dd className="num text-fg">{version}</dd>
            </dl>
          </div>
        </div>
      </section>

      {/* The dark band continues: the analysis workspace at full size, annotated like a drawing. */}
      <section data-theme="dark" className="bg-bg text-fg">
        <div className="mx-auto max-w-[1200px] px-4 py-14 md:px-6 md:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="display text-[32px] font-semibold leading-9">The analysis workspace</h2>
            <p className="text-xs text-fg-3">Demo career with fictional data. Unedited capture of Build {version}.</p>
          </div>
          <figure className="mt-6">
            <div className="relative overflow-hidden rounded border border-line-strong">
              <Image
                src="/screens/workspace.png"
                alt="Analysis workspace: parameter list on the left, three stacked charts for three drivers on one round axis, events lane below"
                width={2320}
                height={1720}
                priority
                sizes="(min-width: 1200px) 1152px, 100vw"
                className="h-auto w-full"
              />
            </div>
            <figcaption>
              <dl className="mt-6 grid gap-x-8 gap-y-5 border-t border-line pt-6 sm:grid-cols-2 lg:grid-cols-5">
                {CALLOUTS.map((c) => (
                  <div key={c.title}>
                    <dt className="text-sm font-semibold">{c.title}</dt>
                    <dd className="mt-1 text-[13px] leading-5 text-fg-2">{c.text}</dd>
                  </div>
                ))}
              </dl>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* What it reads: a classification-style sheet, including what the save does not hold. */}
      <section id="capabilities" className="mx-auto max-w-[1200px] scroll-mt-4 px-4 py-16 md:px-6 md:py-20">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <div>
            <h2 className="display text-[32px] font-semibold leading-9">What it reads from a save</h2>
            <p className="mt-3 max-w-sm text-[15px] leading-6 text-fg-2">
              Every value is either recorded by the game or calculated from recorded values with a published formula. What the save does not hold is not shown.
            </p>
            <Link href="/docs/data" className="link mt-4 inline-block text-sm">
              Data reference
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-y-2 border-fg text-xs text-fg-2">
                  <th className="py-2 pr-4 font-medium">Area</th>
                  <th className="py-2 pr-4 font-medium">Contents</th>
                  <th className="py-2 pr-4 font-medium">Source</th>
                  <th className="py-2 font-medium">Open</th>
                </tr>
              </thead>
              <tbody>
                {SHEET.map((r) => (
                  <tr key={r.area} className="border-b border-line align-top">
                    <td className="py-3 pr-4 font-semibold">{r.area}</td>
                    <td className={`py-3 pr-4 leading-5 ${r.routes.length ? "text-fg-2" : "text-fg-3"}`}>{r.contents}</td>
                    <td className="whitespace-nowrap py-3 pr-4">
                      <ProvenanceMark p={r.provenance} />
                    </td>
                    <td className="py-3">
                      {r.routes.length ? (
                        <span className="flex flex-col gap-0.5">
                          {r.routes.map((href) => (
                            <Link key={href} href={href} className="link">
                              {PAGE_NAME[href]}
                            </Link>
                          ))}
                        </span>
                      ) : (
                        <span className="text-fg-3">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Three working views, cropped to the part that matters. */}
      <section className="border-y border-line bg-bg">
        <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-6 md:py-20">
          <h2 className="display text-[32px] font-semibold leading-9">Read a season like a timing sheet</h2>
          <div className="mt-8 space-y-10">
            <Shot
              src="/screens/results-grid.png"
              width={2320}
              height={1544}
              alt="Results by round: every driver's finishing position in every round, tinted by outcome"
              route="/seasons"
              wide
              text="Every driver in every round on one grid, with sprint points and the total."
            />
            <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
              <Shot
                src="/screens/classification.png"
                width={1536}
                height={1590}
                alt="Race classification with grid, positions gained, laps, status and points"
                route="/races"
                text="Race classification. The fastest lap is marked in purple, as on a timing screen."
              />
              <Shot
                src="/screens/compare.png"
                width={1380}
                height={1190}
                alt="Driver comparison metrics with the best value of each row in purple"
                route="/compare/drivers"
                text="Comparisons set the best value of each row in purple."
              />
            </div>
          </div>
        </div>
      </section>

      {/* How a save is handled: a real three-step sequence. */}
      <section className="mx-auto max-w-[1200px] px-4 py-16 md:px-6 md:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="display text-[32px] font-semibold leading-9">How a save is handled</h2>
          <Link href="/docs/methodology" className="link text-sm">
            Methodology and definitions
          </Link>
        </div>
        <ol className="mt-8 grid border-t-2 border-fg md:grid-cols-3">
          {[
            ["Choose the file", "F1 Manager 24 keeps career saves as .sav files. Pick one on the import page; nothing is uploaded at this point."],
            [
              "Parse on your device",
              "The game database inside the save is unpacked and mapped in the browser. Only the extracted career records are sent, then validated on the server.",
            ],
            [
              "Read the career",
              "Standings and statistics are calculated from the stored results each time a page loads, so they always agree with the data. Your workspace is private and can be deleted.",
            ],
          ].map(([t, d]) => (
            <li key={t} className="border-line py-5 md:px-6 md:first:pl-0 md:[&+&]:border-l">
              <div className="text-[15px] font-semibold">{t}</div>
              <p className="mt-1 text-[14px] leading-6 text-fg-2">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* About the project. */}
      <section id="project" className="border-t border-line bg-bg">
        <div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-14 md:px-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <h2 className="display text-[32px] font-semibold leading-9">About the project</h2>
          <div className="max-w-2xl space-y-4 text-[15px] leading-7 text-fg-2">
            <p>
              Fusion is the practical part of a Slovak secondary-school thesis (maturitná práca) by Randy Belacik. It is built with Next.js and PostgreSQL; the
              save parser is written from scratch, and the source is public on GitHub. All rights reserved.
            </p>
            <p className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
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

/** Measured / calculated / not in the save, told apart by mark shape as well as by wording. */
function ProvenanceMark({ p }: { p: Provenance }) {
  const mark =
    p === "Measured"
      ? "bg-fg"
      : p === "Calculated"
        ? "border border-dashed border-fg"
        : p === "Not in the save"
          ? "border border-line-strong"
          : "border border-fg bg-[linear-gradient(90deg,var(--color-fg)_50%,transparent_50%)]";
  return (
    <span className={`inline-flex items-center gap-2 ${p === "Not in the save" ? "text-fg-3" : "text-fg"}`}>
      <span aria-hidden className={`size-2.5 shrink-0 ${mark}`} />
      {p}
    </span>
  );
}

function Shot({
  src,
  width,
  height,
  alt,
  route,
  text,
  wide,
}: {
  src: string;
  width: number;
  height: number;
  alt: string;
  route: string;
  text: string;
  wide?: boolean;
}) {
  return (
    <figure>
      <div className="overflow-hidden rounded border border-line-strong">
        <Image
          src={src}
          alt={alt}
          width={width}
          height={height}
          className="h-auto w-full"
          sizes={wide ? "(min-width: 1200px) 1152px, 100vw" : "(min-width: 1024px) 560px, 100vw"}
        />
      </div>
      <figcaption className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13px] leading-5">
        <span className="text-fg-2">{text}</span>
        <Link href={route} className="link shrink-0">
          Open {PAGE_NAME[route]}
        </Link>
      </figcaption>
    </figure>
  );
}
