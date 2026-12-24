import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LinkedStandings } from "@/components/analysis/linked-standings";
import { SeasonInsights } from "@/components/analysis/season-insights";
import { Boards, Eras, stopsOf } from "@/components/dashboard/career-overview";
import { SeasonStrip } from "@/components/dashboard/season-strip";
import { TeamCard } from "@/components/dashboard/team-card";
import { TitleFight } from "@/components/dashboard/title-fight";
import { Welcome } from "@/components/layout/welcome";
import { CoreNotes } from "@/components/core/core-notes";
import { CoreLink } from "@/components/layout/core-link";
import { FactLines, Podium, weekendFacts } from "@/components/race/race-summary";
import { FieldBars } from "@/components/dashboard/field-bars";
import { gatesOf } from "@/components/dashboard/gates";
import { CorridorLight, type CorridorData } from "@/components/stage/corridor-light";
import { Stage } from "@/components/stage/stage";
import { EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { SegmentLinks } from "@/components/ui/tabs";
import { seasonInsights } from "@/lib/analytics";
import { driverName } from "@/lib/format";
import { getRaceResults, resolveSeason, type SeasonSummary } from "@/services/data";
import { driverDirectory, seasonOverview, teamDirectory } from "@/services/views";

export const metadata: Metadata = { title: "Championship overview" };

export default function DashboardPage(props: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season, all, whole, run, view } = await resolveSeason(sp.season, "/dashboard");
  if (!season) return <Welcome />;
  const table = sp.table === "constructors" ? "constructor" : "driver";
  if (whole) return <Career season={season} run={run} view={view} kind={table} />;

  const ov = await seasonOverview(season);
  const latest = ov.completed.at(-1);
  const last = latest ? await getRaceResults(latest.race.id) : null;
  const next = ov.raceList.find((r) => !r.race.completed);
  const people = new Map(ov.driverTable.map((d) => [d.key, { name: driverName(d.driver), lastName: ov.short.get(d.key)!, color: d.team?.color ?? null }]));
  const insights = seasonInsights(ov.results, ov.qualifying, ov.stages);
  const rows = ov.rowsOf("driver");
  const kind = table;
  const [leader, second] = rows;
  const title = ov.title.drivers;

  const left = season.totalRaces - ov.completed.length;
  const gates = gatesOf(ov, [season]);
  // The newest season of a career has run its last race: the last moment at which a save still holds all of it.
  const over = left === 0 && ov.completed.length > 0 && season.sourceKind !== "dev_fixture" && !all.some((s) => s.sourceId === season.sourceId && s.year > season.year) && ov.qualifying.length > 0;

  return (
    <div>
      <Stage
        tall
        title={String(season.year)}
        kicker="Championship"
        description={!latest ? `${season.totalRaces} rounds scheduled, none run yet` : `After round ${latest.race.round} of ${season.totalRaces}, ${latest.race.name}`}
        color={gates?.gates.at(-1)?.color}
        art={gates && <CorridorLight data={gates} label={sayGates(gates)} />}
        reads={gates && readGates(gates)}
        actions={<CoreLink view={view} label="Enter the Core" />}
        meta={[
          { label: "Can still win the title", value: title && title.champion == null && left > 0 ? `${title.alive.size} drivers` : null },
          {
            label: next?.race.hasSprint ? "Next, a sprint weekend" : "Next",
            value: next && (
              <Link href={`/races/${next.race.id}`} className="hover:text-accent">
                {next.race.name}
              </Link>
            ),
          },
        ]}
      />
      <SeasonStrip ov={ov} />
      {over && (
        <p role="note" className="mb-6 border border-line-strong border-l-accent border-l-4 bg-panel px-3 py-2 text-[13px] text-fg-2">
          <b className="font-semibold text-fg">The season is over.</b> Make a separate save in the game now, before the next season begins: the game then deletes qualifying, practice and pit stops of {season.year}. <Link href="/data/import" className="link">Why, and how to add it</Link>
        </p>
      )}
      {leader && second && (
        <div className="mb-6 grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <TitleFight leader={leader} second={second} available={title?.available ?? null} remaining={left} swing={title?.swingPerRound ?? null} decided={title?.champion != null} />
            <FieldBars ov={ov} seasonId={season.id} />
          </div>
          <TeamCard ov={ov} seasonId={season.id} hasCars={ov.snapshot != null} />
        </div>
      )}
      {latest && <div className="mb-6"><CoreNotes career={season.sourceId} view={view} /></div>}
      <Panel
        level="primary"
        title={kind === "driver" ? "Drivers' championship" : "Constructors' championship"}
        actions={
          <>
            <SegmentLinks label="Championship" current={kind} href={(k) => `/dashboard?season=${season.id}${k === "driver" ? "" : "&table=constructors"}`} items={[{ id: "driver", label: "Drivers" }, { id: "constructor", label: "Constructors" }]} />
            <Link href={`/seasons/${season.id}`} className="link text-xs">
              Season detail
            </Link>
          </>
        }
        source="Calculated from every stored result, sprints included. Ties are broken by countback."
        flush
      >
        <LinkedStandings key={`${season.id} ${kind}`} rows={kind === "driver" ? rows : ov.rowsOf("constructor")} rounds={ov.rounds} kind={kind} title={`${kind === "driver" ? "Drivers'" : "Constructors'"} championship ${season.year}`} />
      </Panel>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
        <Panel
          title={latest ? `Round ${latest.race.round}, ${latest.race.name}` : "Last round"}
          flush
          actions={
            latest && (
              <Link href={`/races/${latest.race.id}`} className="link text-xs">
                Race weekend
              </Link>
            )
          }
        >
          {last ? (
            <>
              <Podium rows={last.results.filter((r) => r.result.session === "race")} />
              <FactLines items={weekendFacts(last)} />
            </>
          ) : (
            <EmptyState title="No race completed yet" />
          )}
        </Panel>
        <Panel
          title="Worth a look"
          flush
          actions={
            <Link href={`/analysis?season=${season.id}`} className="link text-xs">
              Analysis workspace
            </Link>
          }
        >
          <SeasonInsights insights={insights} people={people} seasonId={season.id} leaderId={leader?.key} />
        </Panel>
      </div>
    </div>
  );
}

const readGates = ({ gates, own }: CorridorData) => `${gates.length > 1 ? "Every race is a gate in the colour of the car that won it, the newest nearest." : "The race is a gate in the colour of the car that won it."}${own && gates.some((g) => g.best != null) ? ` The line through them is the best car of ${own.name}: at the beam it won, on the floor it came last.` : ""}`;
const sayGates = ({ gates, own }: CorridorData) => {
  const won = Map.groupBy(gates, (g) => g.winner);
  const best = gates.filter((g) => g.best != null).sort((a, b) => a.best! - b.best!)[0];
  return `A corridor of ${gates.length} ${gates.length === 1 ? "race" : "races"}. Won by ${[...won].sort((a, b) => b[1].length - a[1].length).slice(0, 5).map(([who, l]) => `${who} ${l.length}`).join(", ")}.${own && best ? ` Best of ${own.name}: P${best.best}, ${best.name}.` : ""}`;
};

/** The entire save: every season beside the others, the title that is being fought for now, and who has the most of everything. */
async function Career({ season, run, view, kind }: { season: SeasonSummary; run: SeasonSummary[]; view: string; kind: "driver" | "constructor" }) {
  const newest = run.at(-1)!;
  const [ov, now, drivers, teams] = await Promise.all([seasonOverview(season, true), seasonOverview(newest), driverDirectory(season.sourceId), teamDirectory(season.sourceId)]);
  const latest = now.completed.at(-1)!;
  const last = await getRaceResults(latest.race.id);
  const left = newest.totalRaces - now.completed.length;
  const next = now.raceList.find((r) => !r.race.completed);
  const [leader, second] = now.rowsOf("driver", view);
  const title = now.title.drivers;
  const people = kind === "driver"
    ? drivers.map((d) => ({ id: d.id, name: d.name, short: ov.short.get(d.id) ?? d.lastName, color: d.teamColor, tally: d.tally }))
    : teams.map((t) => ({ id: t.id, name: t.name, short: t.name, color: t.color, tally: t.tally }));
  const races = run.reduce((n, s) => n + s.completedRaces, 0);
  const gates = gatesOf(ov, run);
  return (
    <div>
      <Stage
        tall
        title={`${run[0].year} to ${newest.year}`}
        kicker="The entire career"
        description={`${run.length} seasons up to the ${newest.year} ${latest.race.name}`}
        color={gates?.gates.at(-1)?.color}
        art={gates && <CorridorLight data={gates} label={sayGates(gates)} />}
        reads={gates && readGates(gates)}
        actions={<CoreLink view={view} label="Enter the Core" />}
        meta={[
          { label: "Races", value: races },
          { label: "Different winners", value: new Set(ov.results.filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => r.driverId)).size },
          {
            label: "Next",
            value: next && (
              <Link href={`/races/${next.race.id}`} className="hover:text-accent">
                {next.race.name}
              </Link>
            ),
          },
        ]}
      />
      <Eras ov={ov} seasons={run} />
      {leader && second && (
        <Panel
          className="mb-6"
          title={left > 0 ? `The title of ${newest.year}, after round ${latest.race.round} of ${newest.totalRaces}` : `The title of ${newest.year}`}
          actions={<Link href={`/dashboard?season=${newest.id}`} className="link text-xs">Season {newest.year}</Link>}
          flush
        >
          <TitleFight leader={leader} second={second} available={title?.available ?? null} remaining={left} swing={title?.swingPerRound ?? null} decided={title?.champion != null} />
        </Panel>
      )}
      <div className="mb-6"><CoreNotes career={season.sourceId} view={view} /></div>
      <Panel
        className="mb-6"
        title="Most of everything"
        subtitle="in the career"
        actions={<SegmentLinks label="Counted for" current={kind} href={(k) => `/dashboard?season=${view}${k === "driver" ? "" : "&table=constructors"}`} items={[{ id: "driver", label: "Drivers" }, { id: "constructor", label: "Constructors" }]} />}
        source="Counted from the results of this career. Titles: seasons that are over."
        flush
      >
        <Boards people={people} href={(id) => `/${kind === "driver" ? "drivers" : "teams"}/${id}?season=${view}`} />
      </Panel>
      <Panel
        level="primary"
        title={kind === "driver" ? "Drivers, every season added up" : "Constructors, every season added up"}
        actions={<Link href={`/${kind === "driver" ? "drivers" : "teams"}?season=${view}`} className="link text-xs">{kind === "driver" ? "All drivers" : "All constructors"}</Link>}
        source="Points of all seasons together, sprints included. The game has no such championship; it shows who scored the most over the career."
        flush
      >
        <LinkedStandings key={`${view} ${kind}`} rows={ov.rowsOf(kind, view).filter((r) => r.points > 0).map((r) => ({ ...r, movement: undefined }))} rounds={ov.rounds} stops={stopsOf(ov, run)} kind={kind} title={`${kind === "driver" ? "Drivers" : "Constructors"}, points of the career`} />
      </Panel>
      <Panel className="mt-6" title={`Last race, ${newest.year} ${latest.race.name}`} flush actions={<Link href={`/races/${latest.race.id}`} className="link text-xs">Race weekend</Link>}>
        <div className="grid lg:grid-cols-2 lg:divide-x lg:divide-line">
          <Podium rows={last.results.filter((r) => r.result.session === "race")} />
          <FactLines items={weekendFacts(last)} />
        </div>
      </Panel>
    </div>
  );
}
