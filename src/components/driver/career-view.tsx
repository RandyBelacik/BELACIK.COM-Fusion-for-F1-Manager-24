import { StatTable, type StatRow } from "@/components/tables/stat-table";
import { SERIES_LABEL } from "@/components/extended/labels";
import { computeDriverStats, driverStandings, polesFromRecord, type Counts, type Earlier, type QualifyingFact, type ResultFact } from "@/lib/analytics";
import { ReachTable } from "@/components/before/reach-table";
import type { SeasonSummary, TeamRow } from "@/services/data";
import type { getDriverExtended } from "@/services/extended";

type Records = Awaited<ReturnType<typeof getDriverExtended>>["records"];

/**
 * Every season of a driver: calculated from stored results where they exist, otherwise from the game's own record.
 * The two are never mixed in one row, except for poles: the game deletes old qualifying but keeps the count.
 */
export function DriverCareer({ driverId, seasons, results, qualifying, teams, records, earlier }: { driverId: number; seasons: SeasonSummary[]; results: ResultFact[]; qualifying: QualifyingFact[]; teams: Map<number, TeamRow>; records: Records; earlier?: Earlier }) {
  const f1 = records.filter((r) => r.r.scope === "season" && r.r.series === 1);
  const raced = seasons.filter((s) => results.some((r) => r.seasonId === s.id && r.driverId === driverId)).sort((a, b) => b.year - a.year);
  const byYear = new Map(raced.map((s) => [s.year, s]));
  const before = new Map(earlier?.seasons.map((s) => [s.season, s]));
  const years = [...new Set([...raced.map((s) => s.year), ...f1.map((r) => r.r.season!), ...before.keys()])].sort((a, b) => b - a);
  const rows: StatRow[] = years.map((year) => {
    const season = byYear.get(year);
    const game = f1.filter((r) => r.r.season === year);
    if (!season) {
      // Of the last seasons before a career that starts later the save holds the final table only.
      const past = before.get(year);
      const total = (key: "starts" | "wins" | "podiums" | "points" | "poles" | "fastestLaps") => (game.length && !past?.real ? game.reduce((a, r) => a + (r.r[key] ?? 0), 0) : (past?.[key] ?? null));
      return {
        id: year,
        className: seasons.every((x) => x.year > year) ? "past-only" : undefined,
        cells: {
          year: { v: year },
          team: past?.team ?? (game.map((g) => g.teamName).filter(Boolean).join(", ") || null),
          pos: past?.place ?? null,
          starts: total("starts"),
          wins: total("wins"),
          podiums: total("podiums"),
          poles: total("poles"),
          laps: total("fastestLaps"),
          points: total("points"),
          source: past?.real ? "Real results" : game.length ? "Game's record" : "Final table",
        },
      };
    }
    const facts = results.filter((r) => r.seasonId === season.id);
    const stats = computeDriverStats(driverId, facts, qualifying.filter((q) => q.seasonId === season.id));
    const mine = [...new Set(facts.filter((r) => r.driverId === driverId).map((r) => r.teamId))].map((id) => teams.get(id)!);
    const gamePoles = polesFromRecord(stats.starts, game.map((r) => r.r));
    return {
      id: year,
      href: `/drivers/${driverId}?season=${season.id}`,
      cells: {
        year: { v: year, badge: season.status === "in_progress" ? "In progress" : undefined },
        team: { v: mine.map((t) => t.name).join(", "), color: mine.at(-1)?.color ?? null },
        pos: driverStandings(facts).find((s) => s.key === driverId)?.position ?? null,
        starts: stats.starts,
        wins: stats.wins,
        podiums: stats.podiums,
        poles: stats.poles ?? (gamePoles == null ? null : { v: gamePoles, title: "From the game's record; qualifying of this season is not in the save" }),
        p1: stats.startsFromP1,
        laps: stats.fastestLaps,
        avg: stats.avgFinish,
        out: stats.dnfs,
        points: stats.points,
        pps: stats.pointsPerStart,
        source: "Results",
      },
    };
  });
  const first = Math.min(...f1.map((r) => r.r.season!), ...raced.map((s) => s.year));
  // Formula 1 before the career stands above, season by season, where the real results are known.
  const totals = records.filter((r) => r.r.scope === "before_game" && !(earlier?.real && r.r.series === 1));
  const main = computeDriverStats(driverId, results, qualifying);
  const poles = rows.filter((r) => r.cells.source === "Results").map((r) => { const c = r.cells.poles; return typeof c === "object" ? (c?.v ?? null) : c; });
  const champion = raced.filter((s) => s.completedRaces >= s.totalRaces && driverStandings(results.filter((r) => r.seasonId === s.id))[0]?.key === driverId).length;
  const career: Counts | null = main.starts ? { starts: main.starts, wins: main.wins, podiums: main.podiums, poles: poles.every((p) => typeof p === "number") ? poles.reduce<number>((a, p) => a + (p as number), 0) : null, fastestLaps: main.fastestLaps, points: main.points, titles: champion } : null;

  return (
    <div className="space-y-14">
      <StatTable
        id="driver-seasons"
        level="primary"
        title="Formula 1 seasons"
        noun={["season", "seasons"]}
        columns={[
          { key: "year", label: "Season", strong: true },
          { key: "team", label: "Constructor" },
          { key: "pos", label: "Championship", format: "pos" },
          { key: "starts", label: "Starts", format: "int" },
          { key: "wins", label: "Wins", format: "int" },
          { key: "podiums", label: "Podiums", format: "int" },
          { key: "poles", label: "Poles", format: "int", title: "Empty when neither qualifying nor a matching game record exists" },
          { key: "p1", label: "Started P1", format: "int", hidden: true, title: "Grid position 1, after penalties" },
          { key: "laps", label: "Fastest laps", format: "int", priority: 2 },
          { key: "avg", label: "Avg. finish", format: "dec1", mute: true, priority: 2 },
          { key: "out", label: "Retired", format: "int", mute: true, priority: 2 },
          { key: "pps", label: "Per start", title: "Race points per start", format: "dec1", mute: true, priority: 3 },
          { key: "points", label: "Points", format: "points", strong: true },
          { key: "source", label: "Source", mute: true, priority: 3, title: "Results: calculated from stored race results. Real results: what happened before the career (F1DB). Game's record: career statistics kept by the game. Final table: only the place and the points are stored." },
        ]}
        rows={rows}
        empty="No Formula 1 season stored."
      />
      <ReachTable id="driver-reach" career={career} before={earlier} />
      {totals.length > 0 && (
        <div className="past-only">
        <StatTable
          id="driver-before"
          title={earlier?.real ? "Other series before the career" : `Before ${Number.isFinite(first) ? first : "this career"}`}
          noun={["series", "series"]}
          source="The game's own career statistics. They continue the real record of a driver up to the start of the career, and seasons between then and the first stored one are not separated."
          columns={[
            { key: "series", label: "Series" },
            { key: "starts", label: "Starts", format: "int" },
            { key: "wins", label: "Wins", format: "int" },
            { key: "podiums", label: "Podiums", format: "int" },
            { key: "poles", label: "Poles", format: "int" },
            { key: "laps", label: "Fastest laps", format: "int", priority: 2 },
            { key: "titles", label: "Titles", format: "int" },
            { key: "best", label: "Best finish", format: "int", priority: 2 },
            { key: "firstRace", label: "First race", align: "right", mute: true, priority: 3 },
            { key: "firstWin", label: "First win", align: "right", mute: true, priority: 3 },
            { key: "points", label: "Points", format: "points", strong: true },
          ]}
          rows={totals.map(({ r }) => ({
            id: r.id,
            cells: {
              series: SERIES_LABEL[r.series] ?? `Series ${r.series}`,
              starts: r.starts,
              wins: r.wins,
              podiums: r.podiums,
              poles: r.poles,
              laps: r.fastestLaps,
              titles: r.championships,
              best: r.bestFinish ? { v: r.bestFinish, t: `P${r.bestFinish}` } : null,
              firstRace: r.firstRaceYear || null,
              firstWin: r.firstWinYear || null,
              points: r.points,
            },
          }))}
        />
        </div>
      )}
    </div>
  );
}
