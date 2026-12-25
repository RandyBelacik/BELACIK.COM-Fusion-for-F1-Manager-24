import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Welcome } from "@/components/layout/welcome";
import { fieldOf, spanText, traceText, tracesOf } from "@/components/stage/people";
import { PointStream } from "@/components/stage/point-stream";
import { streamOf } from "@/components/stage/stream";
import { Stage } from "@/components/stage/stage";
import { TeamsLight } from "@/components/stage/teams-light";
import "@/components/stage/stage-people.css";
import { StatTable } from "@/components/tables/stat-table";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { countCell, EARLIER_NOTE, reachText, readScope, scopesOf, SPAN, SpanLinks } from "@/components/ui/span-links";
import { listEarlier } from "@/services/before";
import { loadFacts, resolveSeason } from "@/services/data";
import { teamDirectory } from "@/services/views";

export const metadata: Metadata = { title: "Constructors" };

export default function TeamsPage(props: PageProps<"/teams">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Teams searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Teams({ searchParams }: { searchParams: PageProps<"/teams">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season, whole, run, view, all: seasons } = await resolveSeason(sp.season, "/teams");
  // One career at a time, the one named in the header: the same person in two careers is two drivers.
  const careers = new Set(seasons.map((s) => s.sourceId)).size;
  const every = careers > 1 && sp.career === "all";
  // What the whole career counts is asked for at once; the scope only adds to it.
  if (!every && season) void loadFacts({ sourceId: season.sourceId }).catch(() => {});
  const past = every || !season ? null : await listEarlier(season.sourceId);
  const career = whole || run.length < 2;
  const open = past && career ? scopesOf(past.teams.values()) : [];
  const scope = career || every ? readScope(sp.scope, open, "all") : "season";
  const earlier = scope === "since" || scope === "ever";
  const all = await teamDirectory(every ? undefined : season?.sourceId, { ...(scope === "season" ? { seasonId: season?.id } : {}), span: SPAN[scope] });
  // A save also names teams of lower series; only those with results are constructors here.
  const rows = all.filter((r) => r.stats.raceWeekends || r.tally.seasons.length).sort((a, b) => (b.tally.v.points ?? -1) - (a.tally.v.points ?? -1) || a.name.localeCompare(b.name));
  const at = (q: { scope?: string | null; career?: string }) => `/teams?${new URLSearchParams({ ...(season ? { season: view } : {}), ...(q.career ? { career: q.career } : {}), ...(q.scope ? { scope: q.scope } : {}) })}`;
  if (!season) return <Welcome />;
  if (!rows.length) {
    return (
      <>
        <Stage title="Constructors" />
        <EmptyState title="No constructors with results" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </>
    );
  }
  // The picture follows the header: the whole career, or the season chosen there. Two careers have no order in common.
  const chosen = scope === "season" ? season : null;
  const facts = every || !season ? null : await loadFacts(chosen ? { seasonId: chosen.id } : { sourceId: season.sourceId });
  const data = facts && fieldOf(facts.results, all.map((r) => ({ id: r.id, name: r.name, color: r.color })), new Map(seasons.map((s) => [s.id, s.year])));
  const span = spanText(chosen ? [chosen.year] : seasons.filter((s) => every || s.sourceId === season?.sourceId).map((s) => s.year));
  const traces = facts && tracesOf(facts.results, "teamId");
  const stream = facts && streamOf(facts.results, "teamId", new Map(all.map((r) => [r.id, r])), new Map(seasons.map((s) => [s.id, s.year])), "/teams", 11);
  return (
    <>
      <Stage
        tall
        title="Constructors"
        kicker={span}
        art={data && <TeamsLight data={data} label={`Points of ${data.teams.length} constructors race by race, ${span}, the leader first. The table below names their totals.`} view={view} />}
        reads={data && "Behind each constructor a thread for every race, as long as its points were after it. The stronger, the more that weekend brought; the strongest are wins."}
        description={`${rows.length} with results. ${reachText(scope, season?.year, past?.since, every, past?.real)}.`}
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
          id="teams"
          level="primary"
          noun={["constructor", "constructors"]}
          pinFirst
          actions={[{ label: "Compare", href: `/compare/teams?season=${view}&ids=`, min: 2, max: 4 }]}
          source={`A result counts for the team the driver raced for that day.${earlier ? ` ${EARLIER_NOTE}` : ""}`}
          columns={[
            { key: "name", label: "Constructor" },
            ...(every ? [{ key: "career", label: "Career", mute: true, filter: "All careers" }] : []),
            ...(traces ? [{ key: "trace", label: "Every race", noExport: true, priority: 2 as const, title: `The better car in every race of ${span}, in order. The higher the mark, the better the place; bright and full height is a win, red at the foot neither car finished` }] : []),
            { key: "lineup", label: "Drivers, latest season", mute: true, priority: 3 },
            ...(scope === "season" ? [] : [{ key: "titles", label: "Titles", format: "int" as const, title: "Finished seasons won" }]),
            { key: "races", label: "Races", format: "int" },
            { key: "wins", label: "Wins", format: "int" },
            { key: "podiums", label: "Podiums", format: "int" },
            { key: "oneTwos", label: "One-twos", format: "int", priority: 2 },
            { key: "avg", label: "Average finish", format: "dec1", firstDir: "asc", priority: 2, title: "Classified finishes of both cars" },
            { key: "out", label: "Retired", format: "pct", priority: 3, title: "Share of all starts" },
            { key: "ppr", label: "Points per race", format: "dec1" },
            { key: "points", label: "Points", format: "points", strong: true },
          ]}
          rows={rows.map((r) => ({
            id: r.id,
            href: `/teams/${r.id}`,
            cells: {
              name: { v: r.name, color: r.color, badge: r.sourceKind === "dev_fixture" ? "Demo" : undefined },
              career: r.sourceName,
              trace: traces?.has(r.id) ? { v: null, trace: { ...traces.get(r.id)!, color: r.color, label: traceText(r.name, traces.get(r.id)!, span) } } : null,
              lineup: r.lineup.join(", ") || null,
              titles: countCell(r.tally, "titles"),
              races: countCell(r.tally, "starts"),
              wins: countCell(r.tally, "wins"),
              podiums: countCell(r.tally, "podiums"),
              oneTwos: r.stats.oneTwos,
              avg: r.stats.avgFinish,
              out: r.stats.entries ? r.stats.dnfs / r.stats.entries : null,
              ppr: r.stats.pointsPerRace,
              points: countCell(r.tally, "points"),
            },
          }))}
        />
      </div>
      {stream && <PointStream title="Who took the points" {...stream} />}
    </>
  );
}
