/** One season in figures that can be put beside those of another, whatever the number of rounds. */
import { orderChange, raceOrderChange, classified } from "./patterns";
import { constructorStandings, driverStandings } from "./standings";
import { effectiveNumber, mean, median } from "./statistics";
import { rulesFromResults, titleHistory, type CalendarRound } from "./title";
import type { ResultFact } from "./types";

export type SeasonProfile = {
  rounds: number;
  sprints: number;
  champion: { key: number; points: number; wins: number; /** Share of the starts won. */ rate: number } | null;
  topTeam: { key: number; points: number; share: number } | null;
  /** Points between first and second, and the same counted in wins of that season. */
  margin: number | null;
  marginInWins: number | null;
  leadChanges: number;
  /** Round after which nobody could catch the leader; the last one when it went to the end. Null: still open. */
  decided: number | null;
  winners: number;
  winningTeams: number;
  podiums: number;
  scorers: number;
  /** Equal winners that would share the wins like this. */
  effectiveWinners: number | null;
  effectiveTeams: number | null;
  fromFirst: { hit: number; of: number };
  orderChange: number | null;
  retired: number | null;
  winMargin: number | null;
  overtakes: number | null;
};

/** `overtakes`: per result of a main race, when the save holds them. */
export function seasonProfile(results: ResultFact[], calendar: CalendarRound[], overtakes: (r: ResultFact) => number | null = () => null): SeasonProfile | null {
  const races = results.filter((r) => r.session === "race");
  if (!races.length) return null;
  const by = [...Map.groupBy(races, (r) => r.raceId).values()];
  const wins = races.filter((r) => classified(r) && r.finishPosition === 1);
  const [table, teams] = [driverStandings(results), constructorStandings(results)];
  const rules = rulesFromResults(results);
  const history = rules ? titleHistory(results, calendar, rules, "driver", driverStandings) : null;
  const all = teams.reduce((a, t) => a + t.points, 0);
  const count = (key: (r: ResultFact) => number, l: ResultFact[]) => [...Map.groupBy(l, key).values()].map((x) => x.length);
  const starts = (d: number) => races.filter((r) => r.driverId === d && r.status !== "dns").length;
  const gaps = by.flatMap((l) => {
    const [a, b] = [1, 2].map((p) => l.find((r) => classified(r) && r.finishPosition === p));
    return a?.totalTimeMs && b?.totalTimeMs && a.lapsCompleted === b.lapsCompleted && b.totalTimeMs >= a.totalTimeMs ? [b.totalTimeMs - a.totalTimeMs] : [];
  });
  const passed = by.flatMap((l) => { const v = l.map(overtakes).filter((x): x is number => x != null); return v.length ? [v.reduce((a, b) => a + b, 0)] : []; });
  const grid = by.flatMap((l) => { const pole = l.find((r) => r.gridPosition === 1); const win = l.find((r) => classified(r) && r.finishPosition === 1); return pole && win ? [pole.driverId === win.driverId] : []; });
  const lead = table[0];
  const margin = lead && table[1] ? lead.points - table[1].points : null;
  return {
    rounds: by.length,
    sprints: new Set(results.filter((r) => r.session === "sprint").map((r) => r.raceId)).size,
    champion: lead ? { key: lead.key, points: lead.points, wins: lead.wins, rate: lead.wins / (starts(lead.key) || 1) } : null,
    topTeam: teams[0] ? { key: teams[0].key, points: teams[0].points, share: all ? teams[0].points / all : 0 } : null,
    margin,
    marginInWins: margin != null && rules?.racePoints[0] ? margin / rules.racePoints[0] : null,
    leadChanges: history?.leadChanges ?? 0,
    decided: history?.clinchRound ?? null,
    winners: new Set(wins.map((r) => r.driverId)).size,
    winningTeams: new Set(wins.map((r) => r.teamId)).size,
    podiums: new Set(races.filter((r) => classified(r) && r.finishPosition! <= 3).map((r) => r.driverId)).size,
    scorers: table.filter((r) => r.points > 0).length,
    effectiveWinners: effectiveNumber(count((r) => r.driverId, wins)),
    effectiveTeams: effectiveNumber(teams.map((t) => t.points)),
    fromFirst: { hit: grid.filter(Boolean).length, of: grid.length },
    orderChange: mean(by.flatMap((l) => raceOrderChange(l) ?? [])),
    retired: mean(by.map((l) => l.filter((r) => r.status === "dnf").length)),
    winMargin: median(gaps),
    overtakes: mean(passed),
  };
}

/** The first rounds of a season, so that a season still running can stand beside a finished one. */
export const firstRounds = <T extends { round: number }>(list: T[], n: number): T[] => list.filter((r) => r.round <= n);

/** How much the order of one championship differs from that of another, over those in both. */
export function tableChange(a: { key: number; position: number }[], b: { key: number; position: number }[], same: (key: number) => number = (k) => k): number | null {
  const to = new Map(b.map((r) => [r.key, r.position]));
  return orderChange(a.flatMap((r) => { const p = to.get(same(r.key)); return p == null ? [] : [{ from: r.position, to: p }]; }));
}
