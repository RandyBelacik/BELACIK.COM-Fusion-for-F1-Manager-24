import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { BeforeSwitch } from "@/components/before/before-switch";
import { Welcome } from "@/components/layout/welcome";
import { SeasonRows, type SeasonRow } from "@/components/race/season-rows";
import { Stage } from "@/components/stage/stage";
import { YearsLight, type YearsData } from "@/components/stage/years-light";
import { StatTable } from "@/components/tables/stat-table";
import { PageSkeleton } from "@/components/ui/misc";
import { constructorStandings, driverStandings, effectiveNumber, type ResultFact } from "@/lib/analytics";
import { driverName } from "@/lib/format";
import { listPastStandings } from "@/services/before";
import { getDriversByIds, getTeamsByIds, listRaces, listSeasons, loadFacts } from "@/services/data";
import { latestTeamOf } from "@/services/views";

export const metadata: Metadata = { title: "Seasons" };

export default function SeasonsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Seasons />
    </Suspense>
  );
}

/** Who won the title or leads, in as many words as fit over a year. */
const noteOf = (r: SeasonRow) => (r.leader ? `${r.leader.name} ${r.finished ? "champion" : `leads after ${r.wins.length} of ${r.total}`}` : "no race run yet");

/** Points of one driver minus those of the best of the others, after every round that was run. */
function leadsOf(key: number, results: ResultFact[]): number[] {
  return [...new Set(results.map((r) => r.round))].sort((a, b) => a - b).map((round) => {
    const table = driverStandings(results.filter((r) => r.round <= round));
    return (table.find((x) => x.key === key)?.points ?? 0) - Math.max(0, ...table.filter((x) => x.key !== key).map((x) => x.points));
  });
}

async function Seasons() {
  await connection();
  const seasons = await listSeasons();
  if (!seasons.length) return <Welcome />;
  const careers = new Set(seasons.map((s) => s.sourceId)).size;
  const entries = await Promise.all(
    seasons.map(async (s) => {
      const [{ results }, calendar] = await Promise.all([loadFacts({ seasonId: s.id }), listRaces(s.id)]);
      const won = results.filter((r) => r.session === "race" && r.finishPosition === 1);
      const [first, second] = driverStandings(results);
      const [team, chaser] = constructorStandings(results);
      const wins = driverStandings(results).map((d) => d.wins);
      const leaderTeam = first ? latestTeamOf(first.key, results) : undefined;
      const [people, teams] = await Promise.all([getDriversByIds([first?.key, second?.key].filter((x) => x != null)), getTeamsByIds([team?.key, leaderTeam, ...won.map((r) => r.teamId)].filter((x) => x != null))]);
      const name = (id?: number) => {
        const d = people.find((p) => p.id === id);
        return d ? driverName(d) : null;
      };
      const t = teams.find((x) => x.id === team?.key);
      const ribbon: SeasonRow = {
        id: s.id,
        href: `/seasons/${s.id}`,
        year: s.year,
        source: careers > 1 ? s.sourceName : null,
        total: s.totalRaces,
        finished: s.completedRaces >= s.totalRaces,
        leader: first ? { name: name(first.key) ?? "—", color: teams.find((x) => x.id === leaderTeam)?.color ?? null, points: first.points, wins: first.wins, second: name(second?.key), margin: second ? first.points - second.points : null, leads: leadsOf(first.key, results) } : null,
        maker: t ? { name: t.name, color: t.color, margin: chaser ? team.points - chaser.points : null } : null,
        wins: won.flatMap((r) => {
          const race = calendar.find((c) => c.race.id === r.raceId)?.race;
          const by = teams.find((x) => x.id === r.teamId);
          return race ? [{ round: race.round, color: by?.color ?? null }] : [];
        }),
      };
      const row = {
        id: s.id,
        href: `/seasons/${s.id}`,
        cells: {
          year: { v: s.year, badge: s.sourceKind === "dev_fixture" ? "Demo" : undefined },
          career: s.sourceName,
          rounds: { v: s.completedRaces, t: `${s.completedRaces} of ${s.totalRaces}` },
          champion: first ? { v: name(first.key), color: teams.find((x) => x.id === leaderTeam)?.color, href: `/drivers/${first.key}?season=${s.id}`, sub: s.completedRaces < s.totalRaces ? "leads" : undefined } : null,
          points: first?.points ?? null,
          second: name(second?.key),
          margin: first && second ? first.points - second.points : null,
          team: t ? { v: t.name, color: t.color, href: `/teams/${t.id}?season=${s.id}` } : null,
          winners: wins.filter((w) => w > 0).length || null,
          balance: effectiveNumber(wins),
        },
      };
      return { row, ribbon };
    }),
  );
  const past = (await Promise.all([...new Map(seasons.map((s) => [s.sourceId, s]))].map(async ([career, s]) => {
    const firsts = (await listPastStandings(career)).filter((f) => f.position === 1);
    return [...new Set(firsts.map((f) => f.season))].sort((a, b) => b - a).map((year) => {
      const [d, t] = ["driver", "constructor"].map((of) => firsts.find((f) => f.season === year && f.championship === of));
      return {
        id: `${career}-${year}`,
        href: `/before?year=${year}&season=${s.id}`,
        cells: { year, career: s.sourceName, champion: d ? { v: d.name, href: d.driverId ? `/drivers/${d.driverId}?tab=career` : undefined } : null, points: d?.points ?? null, team: t ? { v: t.teamName ?? t.name, color: t.teamColor, href: t.teamId ? `/teams/${t.teamId}?tab=history` : undefined } : null, teamPoints: t?.points ?? null },
      };
    });
  }))).flat();
  // One career on the wall: that of the newest season.
  const career = entries.filter((_, i) => seasons[i].sourceId === seasons[0].sourceId).map((e) => e.ribbon).filter((r) => r.total > 0).sort((a, b) => a.year - b.year);
  const years: YearsData | null = career.some((r) => r.wins.length) ? { years: career.map((r) => ({ id: r.id, year: r.year, note: noteOf(r), rounds: r.total, wins: Array.from({ length: r.finished ? r.total : Math.max(0, ...r.wins.map((w) => w.round)) }, (_, i) => r.wins.find((w) => w.round === i + 1)?.color ?? null) })) } : null;
  const span = career.length > 1 ? `${career[0].year} to ${career.at(-1)!.year}` : career.length ? String(career[0].year) : undefined;
  return (
    <>
      <Stage
        tall
        title="Seasons"
        kicker={span}
        description={`${seasons.length} ${seasons.length === 1 ? "season" : "seasons"}, ${seasons.reduce((sum, s) => sum + s.completedRaces, 0)} races run`}
        color={career.at(-1)?.leader?.color}
        art={years && <YearsLight data={years} label={`The years ${span}. ${career.map((r) => `${r.year}: ${noteOf(r)}`).join(". ")}.`} />}
        reads={years && "Every year is filled from the ground up, one blade for each round, in the colour of the car that won it."}
        actions={past.length > 0 && <BeforeSwitch label="Before the career" />}
      />
      <SeasonRows seasons={entries.map((e) => e.ribbon)} />
      <StatTable
        id="seasons"
        level="primary"
        title="In figures"
        noun={["season", "seasons"]}
        columns={[
          { key: "year", label: "Season", strong: true },
          ...(careers > 1 ? [{ key: "career", label: "Career", filter: "All careers", mute: true }] : []),
          { key: "rounds", label: "Rounds", align: "right", mute: true },
          { key: "champion", label: "Drivers' champion" },
          { key: "points", label: "Points", format: "points" },
          { key: "margin", label: "Margin", format: "points", title: "Points ahead of second place", priority: 2 },
          { key: "second", label: "Second", mute: true, priority: 2 },
          { key: "team", label: "Constructors' champion" },
          { key: "winners", label: "Winners", format: "int", title: "Different race winners", priority: 3 },
          { key: "balance", label: "Balance of wins", format: "dec1", title: "Number of equal winners that would give the same spread of wins: 1 divided by the sum of squared win shares", priority: 3 },
        ]}
        rows={entries.map((e) => e.row)}
        source="Champions are calculated from every stored result, sprints included. Seasons before the first import are complete because the game keeps their race results."
      />
      {past.length > 0 && (
        <div className="past-only mt-6">
          <StatTable
            id="seasons-before"
            title="Before the career"
            noun={["season", "seasons"]}
            columns={[
              { key: "year", label: "Season", strong: true },
              ...(careers > 1 ? [{ key: "career", label: "Career", filter: "All careers", mute: true }] : []),
              { key: "champion", label: "Drivers' champion" },
              { key: "points", label: "Points", format: "points" },
              { key: "team", label: "Constructors' champion" },
              { key: "teamPoints", label: "Points", format: "points", priority: 2 },
            ]}
            rows={past}
            source="Final tables the save holds from before the first race. They do not count into any figure of the career."
          />
        </div>
      )}
    </>
  );
}
