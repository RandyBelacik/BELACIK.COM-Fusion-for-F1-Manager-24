import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Welcome } from "@/components/layout/welcome";
import { DriversLight } from "@/components/stage/drivers-light";
import { spanText, spectraOf, traceText, tracesOf } from "@/components/stage/people";
import { PointStream } from "@/components/stage/point-stream";
import { streamOf } from "@/components/stage/stream";
import { Stage } from "@/components/stage/stage";
import "@/components/stage/stage-people.css";
import { StatTable } from "@/components/tables/stat-table";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { countCell, EARLIER_NOTE, reachText, readScope, scopesOf, SPAN, SpanLinks } from "@/components/ui/span-links";
import { listEarlier } from "@/services/before";
import { listTeamsOfSource, loadFacts, resolveSeason } from "@/services/data";
import { driverDirectory } from "@/services/views";

export const metadata: Metadata = { title: "Drivers" };

export default function DriversPage(props: PageProps<"/drivers">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Drivers searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Drivers({ searchParams }: { searchParams: PageProps<"/drivers">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season, whole, run, view, all: seasons } = await resolveSeason(sp.season, "/drivers");
  // One career at a time, the one named in the header: the same person in two careers is two drivers.
  const careers = new Set(seasons.map((s) => s.sourceId)).size;
  const every = careers > 1 && sp.career === "all";
  // What the whole career counts is asked for at once; the scope only adds to it.
  if (!every && season) void loadFacts({ sourceId: season.sourceId }).catch(() => {});
  const past = every || !season ? null : await listEarlier(season.sourceId);
  const career = whole || run.length < 2;
  const open = past && career ? scopesOf(past.drivers.values()) : [];
  const scope = career || every ? readScope(sp.scope, open, "all") : "season";
  const earlier = scope === "since" || scope === "ever";
  const rows = (await driverDirectory(every ? undefined : season?.sourceId, { ...(scope === "season" ? { seasonId: season?.id } : {}), span: SPAN[scope] }))
    .sort((a, b) => (b.tally.v.points ?? -1) - (a.tally.v.points ?? -1) || a.lastName.localeCompare(b.lastName));
  if (!season) return <Welcome />;
  if (!rows.length) {
    return (
      <>
        <Stage title="Drivers" />
        <EmptyState title="No drivers" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </>
    );
  }
  const raced = rows.filter((r) => r.tally.v.starts || r.tally.seasons.length).length;
  const at = (q: { scope?: string | null; career?: string }) => `/drivers?${new URLSearchParams({ ...(season ? { season: view } : {}), ...(q.career ? { career: q.career } : {}), ...(q.scope ? { scope: q.scope } : {}) })}`;
  // The picture follows the header: the whole career, or the season chosen there. Two careers have no order in common.
  const chosen = scope === "season" ? season : null;
  const [facts, teams] = every || !season ? [null, []] : await Promise.all([loadFacts(chosen ? { seasonId: chosen.id } : { sourceId: season.sourceId }), listTeamsOfSource(season.sourceId)]);
  const colors = new Map(teams.map((t) => [t.id, t.color]));
  const data = facts && spectraOf(facts.results, rows.map((r) => ({ id: r.id, name: r.name, short: r.lastName })), (t) => colors.get(t) ?? null);
  const span = spanText(chosen ? [chosen.year] : seasons.filter((s) => every || s.sourceId === season?.sourceId).map((s) => s.year));
  const traces = facts && tracesOf(facts.results, "driverId");
  const stream = facts && streamOf(facts.results, "driverId", new Map(rows.map((r) => [r.id, { name: r.name, color: r.teamColor }])), new Map(seasons.map((s) => [s.id, s.year])), "/drivers", 10);
  return (
    <>
      <Stage
        tall
        title="Drivers"
        kicker={span}
        art={data && <DriversLight data={data} label={`Every classified finish of ${data.drivers.length} drivers, ${span}, the strongest first. The table below names their totals.`} view={view} />}
        reads={data && "Each column is a driver, each line in it a classified finish: the higher, the better, wins at the top. Sparks under the foot are races without a classified finish."}
        description={`${raced} who raced, ${rows.length} in total. ${reachText(scope, season?.year, past?.since, every, past?.real)}.`}
        actions={
          <>
            {season && !every && <SpanLinks open={open} current={scope} since={past?.since} href={(s) => at({ scope: s })} />}
            {careers > 1 && <ButtonLink href={every ? at({}) : at({ career: "all" })}>{every ? "This career only" : `All ${careers} careers`}</ButtonLink>}
          </>
        }
      />
      <div className="roster">
        <StatTable
          key={`${every ? "all" : season?.sourceId} ${scope}`}
          id={every ? "drivers-all" : "drivers"}
          level="primary"
          noun={["driver", "drivers"]}
          search="Find a driver, constructor or nationality"
          pinFirst
          toggles={[{ column: "starts", label: "Only with starts", defaultOn: raced > 0 }]}
          source={earlier ? EARLIER_NOTE : undefined}
          actions={[
            { label: "Compare", href: `/compare/drivers?season=${view}&ids=`, min: 2, max: 4 },
            { label: "Open in analysis", href: `/analysis?season=${view}&d=`, max: 4 },
          ]}
          columns={[
            { key: "name", label: "Driver" },
            { key: "number", label: "No.", format: "int", mute: true, firstDir: "asc", priority: 3 },
            ...(traces ? [{ key: "trace", label: "Every race", noExport: true, priority: 2 as const, title: `Every race of ${span} in its order. The higher the mark, the better the place; bright and full height is a win, red at the foot not finished` }] : []),
            { key: "team", label: "Last constructor", mute: true, filter: "All constructors", priority: 2 },
            { key: "nationality", label: "Nationality", mute: true, hidden: true },
            ...(every ? [{ key: "career", label: "Career", mute: true, filter: "All careers" }] : []),
            { key: "seasons", label: "Seasons", align: "right", mute: true, hidden: true },
            ...(scope === "season" ? [] : [{ key: "titles", label: "Titles", format: "int" as const, title: "Finished seasons won" }]),
            { key: "starts", label: "Starts", format: "int" },
            { key: "wins", label: "Wins", format: "int" },
            { key: "podiums", label: "Podiums", format: "int" },
            { key: "poles", label: "Poles", format: "int", priority: 2, title: "First in qualifying. For finished seasons from the game's own record, used when it counts the same starts" },
            { key: "laps", label: "Fastest laps", format: "int", priority: 3, hidden: true },
            { key: "p1", label: "Started P1", format: "int", hidden: true, title: "Grid position 1, stored for every season" },
            { key: "avg", label: "Average finish", format: "dec1", firstDir: "asc", priority: 2, title: "Classified finishes" },
            { key: "out", label: "Retired", format: "pct", priority: 3, title: "Share of starts" },
            { key: "pps", label: "Race points per start", format: "dec1", priority: 3, hidden: every },
            { key: "points", label: "Points", format: "points", strong: true },
          ]}
          rows={rows.map((r) => ({
            id: r.id,
            href: `/drivers/${r.id}?season=${view}`,
            cells: {
              name: { v: r.name, color: r.teamColor, badge: r.sourceKind === "dev_fixture" ? "Demo" : undefined },
              trace: traces?.has(r.id) ? { v: null, trace: { ...traces.get(r.id)!, color: r.teamColor, label: traceText(r.name, traces.get(r.id)!, span) } } : null,
              number: r.number,
              team: r.teamName,
              nationality: r.nationality,
              career: r.sourceName,
              seasons: r.seasons.length + r.tally.seasons.length ? { v: r.seasons.length + r.tally.seasons.length, title: [...r.tally.seasons, ...r.seasons].join(", ") } : null,
              titles: countCell(r.tally, "titles"),
              starts: countCell(r.tally, "starts"),
              wins: countCell(r.tally, "wins"),
              podiums: countCell(r.tally, "podiums"),
              poles: countCell(r.tally, "poles"),
              laps: countCell(r.tally, "fastestLaps"),
              p1: r.stats.startsFromP1,
              avg: r.stats.avgFinish,
              out: r.stats.dnfRate,
              pps: r.stats.pointsPerStart,
              points: countCell(r.tally, "points"),
            },
          }))}
        />
      </div>
      {stream && <PointStream title="Who took the points" {...stream} />}
    </>
  );
}
