/**
 * Qualifying pace from the laps of every stage. Percentages, because circuits differ in length. Sprint shootouts
 * are separate sessions and never mixed in.
 */
import { median, theilSen } from "./statistics";
import type { QualifyingFact, StageFact } from "./types";

/** Fewest sessions before a median gap is shown. */
export const QUALIFYING_MIN = 3;

const gap = (lap: number, reference: number) => (lap / reference - 1) * 100;

function groupByRace<T extends { raceId: number }>(rows: T[]): Map<number, T[]> {
  const out = new Map<number, T[]>();
  for (const r of rows) (out.get(r.raceId) ?? out.set(r.raceId, []).get(r.raceId)!).push(r);
  return out;
}
const main = (stages: StageFact[]) => stages.filter((s) => !s.shootout);

/**
 * Gap to the pole lap per race: the driver's lap in the last stage reached against the pole sitter's lap. Can be negative
 * when a lap in an earlier stage was faster than pole. No lap in the last stage: no value.
 */
export function poleGaps(driverId: number, qualifying: QualifyingFact[]): { round: number; gapPct: number }[] {
  return [...groupByRace(qualifying).values()].flatMap((session) => {
    const pole = session.find((q) => q.position === 1)?.bestLapMs;
    const mine = session.find((q) => q.driverId === driverId);
    return pole && mine?.bestLapMs ? [{ round: mine.round, gapPct: gap(mine.bestLapMs, pole) }] : [];
  });
}

/** Gap to the best lap of the same stage: equal track conditions, but the reference is not always pole. */
export function stageGaps(driverId: number, stages: StageFact[]): { round: number; stage: number; gapPct: number }[] {
  return [...groupByRace(main(stages)).values()].flatMap((session) => {
    const mine = session.filter((s) => s.driverId === driverId).sort((a, b) => b.stage - a.stage)[0];
    if (!mine?.lapMs) return [];
    const best = Math.min(...session.filter((s) => s.stage === mine.stage && s.lapMs).map((s) => s.lapMs!));
    return [{ round: mine.round, stage: mine.stage, gapPct: gap(mine.lapMs, best) }];
  });
}

/**
 * Driver a against teammate b, per race: laps of the last stage in which both set one, so both drove in the same
 * conditions. Negative = a faster. Only races in which the two were their team's only drivers.
 */
export function teammateGaps(a: number, b: number, stages: StageFact[]): { round: number; stage: number; gapPct: number }[] {
  return [...groupByRace(main(stages)).values()].flatMap((session) => {
    const mine = session.filter((s) => s.driverId === a);
    const theirs = session.filter((s) => s.driverId === b);
    if (!mine.length || mine[0].teamId !== theirs[0]?.teamId) return [];
    if (new Set(session.filter((s) => s.teamId === mine[0].teamId).map((s) => s.driverId)).size !== 2) return [];
    for (const stage of [3, 2, 1]) {
      const x = mine.find((s) => s.stage === stage)?.lapMs;
      const y = theirs.find((s) => s.stage === stage)?.lapMs;
      if (x && y) return [{ round: mine[0].round, stage, gapPct: gap(x, y) }];
    }
    return [];
  });
}

export const medianGap = (gaps: { gapPct: number }[]): number | null => (gaps.length < QUALIFYING_MIN ? null : median(gaps.map((g) => g.gapPct)));

/** Sessions by the last stage a driver took part in: [out in Q1, out in Q2, reached Q3]. */
export function stageRates(driverId: number, stages: StageFact[]): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0];
  for (const session of groupByRace(main(stages).filter((s) => s.driverId === driverId)).values()) out[Math.max(...session.map((s) => s.stage)) - 1]++;
  return out;
}

export type QualifyingTrend = { rounds: { round: number; gapPct: number }[]; change: number | null; slope: number | null };

/**
 * A team's one-lap pace against the field: its best Q1 lap over the median of all teams' best Q1 laps. Q1, because
 * every car runs in it. Change = median of the last five rounds − median of the first five, from eight rounds on.
 */
export function qualifyingTrend(teamId: number, stages: StageFact[]): QualifyingTrend {
  const rounds = [...groupByRace(main(stages).filter((s) => s.stage === 1 && s.lapMs)).values()]
    .flatMap((session) => {
      const best = new Map<number, number>();
      for (const s of session) best.set(s.teamId, Math.min(best.get(s.teamId) ?? Infinity, s.lapMs!));
      const mine = best.get(teamId);
      return mine ? [{ round: session[0].round, gapPct: gap(mine, median([...best.values()])!) }] : [];
    })
    .sort((a, b) => a.round - b.round);
  const values = rounds.map((r) => r.gapPct);
  return {
    rounds,
    change: values.length < 8 ? null : median(values.slice(-5))! - median(values.slice(0, 5))!,
    slope: theilSen(rounds.map((r) => ({ x: r.round, y: r.gapPct }))),
  };
}
