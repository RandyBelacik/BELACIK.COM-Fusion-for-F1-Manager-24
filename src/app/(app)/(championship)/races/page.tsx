import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import clsx from "clsx";
import { Flag } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton, TableWrap, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { SeasonSelect } from "@/components/ui/season-select";
import { teamColor } from "@/lib/color";
import { driverName, fmtDate, seasonOptions } from "@/lib/format";
import { getDriversByIds, getTeamsByIds, listRaces, loadFacts, resolveSeason } from "@/services/data";

export const metadata: Metadata = { title: "Calendar and results" };

export default function RacesPage(props: PageProps<"/races">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Races searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Races({ searchParams }: { searchParams: PageProps<"/races">["searchParams"] }) {
  await connection();
  const { season, all } = await resolveSeason((await searchParams).season);
  if (!season) {
    return (
      <div className="space-y-4">
        <PageHeader icon={<Flag strokeWidth={1.75} />} title="Calendar and results" />
        <Panel>
          <EmptyState
            icon={<Flag className="size-8" strokeWidth={1.25} />}
            title="No races"
            action={<ButtonLink href="/data/import">Import a save</ButtonLink>}
          />
        </Panel>
      </div>
    );
  }
  const [races, { results, qualifying }] = await Promise.all([listRaces(season.id), loadFacts({ seasonId: season.id })]);
  const winners = new Map(results.filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => [r.raceId, r]));
  const poles = new Map(qualifying.filter((q) => q.position === 1).map((q) => [q.raceId, q]));
  const ids = [...new Set([...winners.values(), ...poles.values()].map((r) => r.driverId))];
  const teamIds = [...new Set([...winners.values(), ...poles.values()].map((r) => r.teamId))];
  const [driverRows, teamRows] = await Promise.all([getDriversByIds(ids), getTeamsByIds(teamIds)]);
  const driversById = new Map(driverRows.map((d) => [d.id, d]));
  const teamsById = new Map(teamRows.map((t) => [t.id, t]));
  const nextId = races.find((r) => !r.race.completed)?.race.id;
  const done = races.filter((r) => r.race.completed).length;
  const who = (r?: { driverId: number; teamId: number }) => {
    const d = r && driversById.get(r.driverId);
    if (!r || !d) return <span className="text-fg-3">—</span>;
    return (
      <span className="flex items-center gap-2">
        <TeamSwatch color={teamsById.get(r.teamId)?.color ?? null} />
        {driverName(d)}
      </span>
    );
  };
  return (
    <div className="space-y-4">
      <PageHeader
        icon={<Flag strokeWidth={1.75} />}
        title={
          <span className="flex items-center gap-2">
            {season.year} calendar and results <FixtureBadge kind={season.sourceKind} />
          </span>
        }
        description={season.sourceKind === "dev_fixture" ? undefined : season.sourceName}
        actions={<SeasonSelect value={season.id} options={seasonOptions(all)} />}
      />
      <Panel
        title="Season timeline"
        subtitle={`${done} of ${races.length} rounds run, ${new Set([...winners.values()].map((w) => w.driverId)).size} different winners, ${new Set([...poles.values()].map((p) => p.driverId)).size} different pole sitters, ${races.filter((r) => r.race.hasSprint).length} sprint weekends`}
      >
        <ol className="grid gap-1 [grid-template-columns:repeat(auto-fill,minmax(3.25rem,1fr))]" aria-label="Rounds">
          {races.map(({ race }) => {
            const w = winners.get(race.id);
            const color = w ? teamColor(teamsById.get(w.teamId)?.color ?? null) : undefined;
            const d = w && driversById.get(w.driverId);
            return (
              <li key={race.id}>
                <Link
                  href={`/races/${race.id}`}
                  title={`Round ${race.round}, ${race.name}${d ? `: won by ${driverName(d)}` : race.completed ? "" : ", not run yet"}`}
                  className={clsx(
                    "group flex h-14 flex-col justify-between rounded border px-1.5 pb-1 pt-1.5 transition-colors duration-150 hover:border-fg-3",
                    race.id === nextId
                      ? "border-accent bg-accent-dim"
                      : race.completed
                        ? "border-line bg-panel"
                        : "border-dashed border-line-strong bg-transparent",
                  )}
                  style={color ? { boxShadow: `inset 0 3px 0 ${color}` } : undefined}
                >
                  <span className="flex items-center justify-between text-[10px] text-fg-3">
                    <span className="num">R{race.round}</span>
                    {race.hasSprint && <span className="size-1.5 rounded-full bg-cyan" aria-label="Sprint" />}
                  </span>
                  <span className={clsx("font-mono text-[11px] font-semibold", d ? "text-fg" : "text-fg-3")}>
                    {d ? (d.abbreviation ?? d.lastName.slice(0, 3).toUpperCase()) : race.id === nextId ? "Next" : "—"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </Panel>
      <Panel flush>
        <TableWrap>
          <table className="table-data">
            <thead>
              <tr>
                <th className="r">Rd</th>
                <th>Grand Prix</th>
                <th>Country</th>
                <th>Circuit</th>
                <th>Date</th>
                <th>Format</th>
                <th>Pole</th>
                <th>Winner</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {races.map(({ race, circuitName }) => (
                <tr key={race.id} className={race.id === nextId ? "bg-accent-dim/60" : undefined}>
                  <td className="r num text-fg-3">{race.round}</td>
                  <td>
                    <Link href={`/races/${race.id}`} className="font-medium hover:text-accent">
                      {race.name}
                    </Link>
                  </td>
                  <td className="text-fg-2">{race.country ?? "—"}</td>
                  <td className="text-fg-2">{circuitName ?? "—"}</td>
                  <td className="num text-xs text-fg-2">{fmtDate(race.raceDate)}</td>
                  <td>{race.hasSprint ? <Badge tone="cyan">Sprint</Badge> : <span className="text-xs text-fg-3">Standard</span>}</td>
                  <td className="text-fg-2">{who(poles.get(race.id))}</td>
                  <td>{who(winners.get(race.id))}</td>
                  <td>
                    {race.completed ? <span className="sr-only">Completed</span> : race.id === nextId ? <Badge tone="accent">Next</Badge> : <span className="text-fg-3">Scheduled</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
    </div>
  );
}
