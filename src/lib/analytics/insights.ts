/**
 * Season insights: short, rule-based findings computed from one season's results, each with the
 * formula and the sample it rests on. They describe what happened; none of them predicts anything.
 * A finding is only produced when its minimum sample is met, so a thin season shows fewer cards
 * rather than misleading ones. Definitions are mirrored in docs/ANALYTICS_METHODOLOGY.md.
 */
import { buildChannels, stdDev, type ParameterId } from "./parameters";
import type { QualifyingFact, ResultFact } from "./types";
import { median } from "./extended";

export type Insight = {
  id: "pace" | "gainer" | "consistent" | "form" | "teammates" | "reliability";
  title: string;
  driverId: number;
  /** Second driver for pairings (teammate battle). */
  otherDriverId?: number;
  value: number;
  unit: "%" | "places" | "pos" | "pts" | "retirements";
  /** What the value is, in a few words, including its sample. */
  basis: string;
  formula: string;
  /** Workspace parameters that show the finding round by round. */
  params: ParameterId[];
};

export const INSIGHT_MIN = { pace: 3, gainer: 3, consistent: 4, teammates: 3 } as const;

const nonNull = (xs: (number | null)[]) => xs.filter((v): v is number => v != null);

export function seasonInsights(results: ResultFact[], qualifying: QualifyingFact[]): Insight[] {
  const set = buildChannels(results, qualifying);
  if (!set.rounds.length) return [];
  const drivers = Object.keys(set.channels.finish).map(Number);
  const out: Insight[] = [];

  // Qualifying pace: lowest median gap to pole.
  const pace = drivers
    .map((d) => ({ d, xs: nonNull(set.channels.pole_gap_pct[d]) }))
    .filter((x) => x.xs.length >= INSIGHT_MIN.pace)
    .map((x) => ({ ...x, m: median(x.xs)! }))
    .sort((a, b) => a.m - b.m || a.d - b.d);
  if (pace[0])
    out.push({
      id: "pace",
      title: "Fastest over one lap",
      driverId: pace[0].d,
      value: pace[0].m,
      unit: "%",
      basis: `median gap to pole over ${pace[0].xs.length} qualifying sessions`,
      formula: `Median of the per-session gap to pole (%), drivers with at least ${INSIGHT_MIN.pace} sessions with a lap time.`,
      params: ["pole_gap_pct", "quali_pos"],
    });

  // Race-day gainer: highest mean positions gained.
  const gain = drivers
    .map((d) => ({ d, xs: nonNull(set.channels.gained[d]) }))
    .filter((x) => x.xs.length >= INSIGHT_MIN.gainer)
    .map((x) => ({ ...x, m: x.xs.reduce((a, b) => a + b, 0) / x.xs.length }))
    .sort((a, b) => b.m - a.m || a.d - b.d);
  if (gain[0] && gain[0].m > 0)
    out.push({
      id: "gainer",
      title: "Biggest race-day gainer",
      driverId: gain[0].d,
      value: gain[0].m,
      unit: "places",
      basis: `mean places gained over ${gain[0].xs.length} classified finishes`,
      formula: `Mean of grid − finish over classified finishes with a grid, at least ${INSIGHT_MIN.gainer}.`,
      params: ["grid", "finish", "gained"],
    });

  // Consistency: lowest spread of classified finishes.
  const cons = drivers
    .map((d) => ({ d, xs: nonNull(set.channels.finish[d]) }))
    .filter((x) => x.xs.length >= INSIGHT_MIN.consistent)
    .map((x) => ({ ...x, sd: stdDev(x.xs)!, mean: x.xs.reduce((a, b) => a + b, 0) / x.xs.length }))
    .sort((a, b) => a.sd - b.sd || a.mean - b.mean || a.d - b.d);
  if (cons[0])
    out.push({
      id: "consistent",
      title: "Most consistent finisher",
      driverId: cons[0].d,
      value: cons[0].sd,
      unit: "pos",
      basis: `spread of ±${cons[0].sd.toFixed(2)} around an average of P${cons[0].mean.toFixed(1)}, ${cons[0].xs.length} finishes`,
      formula: `Lowest standard deviation of classified finishing positions, at least ${INSIGHT_MIN.consistent} finishes. Low spread is not the same as good results: read it with the average.`,
      params: ["finish", "finish_avg3"],
    });

  // Form: most points over the last three rounds of the season so far.
  const last = set.rounds.length - Math.min(3, set.rounds.length);
  const form = drivers
    .map((d) => ({ d, p: nonNull(set.channels.points_round[d].slice(last)).reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.p - a.p || a.d - b.d);
  if (form[0] && form[0].p > 0)
    out.push({
      id: "form",
      title: "In form",
      driverId: form[0].d,
      value: Math.round(form[0].p * 10) / 10,
      unit: "pts",
      basis: `points in the last ${set.rounds.length - last} round${set.rounds.length - last === 1 ? "" : "s"} (R${set.rounds[last]}–R${set.rounds.at(-1)})`,
      formula: "Sum of points in round over the latest three completed rounds.",
      params: ["points_round", "champ_pos"],
    });

  // Closest teammate battle: smallest absolute median qualifying gap between two teammates.
  const pairs = new Map<string, { a: number; b: number; gaps: number[] }>();
  const qByRace = new Map<number, QualifyingFact[]>();
  for (const q of qualifying) (qByRace.get(q.raceId) ?? qByRace.set(q.raceId, []).get(q.raceId)!).push(q);
  for (const session of qByRace.values()) {
    const timed = session.filter((q) => q.bestLapMs != null && q.bestLapMs > 0);
    const teams = new Map<number, QualifyingFact[]>();
    for (const q of timed) (teams.get(q.teamId) ?? teams.set(q.teamId, []).get(q.teamId)!).push(q);
    for (const pair of teams.values()) {
      if (pair.length !== 2) continue;
      const [x, y] = [...pair].sort((m, n) => m.driverId - n.driverId);
      const key = `${x.driverId}|${y.driverId}`;
      const e = pairs.get(key) ?? pairs.set(key, { a: x.driverId, b: y.driverId, gaps: [] }).get(key)!;
      e.gaps.push(((x.bestLapMs! - y.bestLapMs!) / y.bestLapMs!) * 100);
    }
  }
  const mates = [...pairs.values()]
    .filter((p) => p.gaps.length >= INSIGHT_MIN.teammates)
    .map((p) => ({ ...p, m: median(p.gaps)! }))
    .sort((a, b) => Math.abs(a.m) - Math.abs(b.m) || a.a - b.a);
  if (mates[0]) {
    const p = mates[0];
    const faster = p.m <= 0 ? p.a : p.b;
    out.push({
      id: "teammates",
      title: "Closest teammate battle",
      driverId: faster,
      otherDriverId: faster === p.a ? p.b : p.a,
      value: Math.abs(p.m),
      unit: "%",
      basis: `median qualifying gap over ${p.gaps.length} shared sessions`,
      formula: `Pairs of teammates with lap times in the same session, at least ${INSIGHT_MIN.teammates}; the smallest absolute median gap. The named driver is the faster one on that median.`,
      params: ["teammate_gap_pct", "quali_pos"],
    });
  }

  // Reliability: most retirements (only if anyone retired).
  const dnf = new Map<number, number>();
  for (const e of set.events) if (e.type === "dnf") dnf.set(e.driverId, (dnf.get(e.driverId) ?? 0) + 1);
  const worst = [...dnf.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  if (worst)
    out.push({
      id: "reliability",
      title: "Most retirements",
      driverId: worst[0],
      value: worst[1],
      unit: "retirements",
      basis: `of ${nonNull(set.channels.grid[worst[0]]).length || set.rounds.length} main races`,
      formula: "Count of main races with status 'retired' (DNF). The save does not record the cause.",
      params: ["finish", "champ_pos"],
    });

  return out;
}
