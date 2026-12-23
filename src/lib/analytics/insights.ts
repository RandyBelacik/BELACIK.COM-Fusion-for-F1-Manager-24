/**
 * Season insights: short, rule-based findings computed from one season's results, each with the
 * formula and the sample it rests on. They describe what happened; none of them predicts anything.
 * A finding is only produced when its minimum sample is met, so a thin season shows fewer cards
 * rather than misleading ones. Definitions are mirrored in docs/ANALYTICS_METHODOLOGY.md.
 */
import { formDelta, finishDistribution, gridAdjustedGain, bandGains } from "./driver-metrics";
import type { ParameterId } from "./parameters";
import { poleGaps, medianGap, QUALIFYING_MIN, teammateGaps, stagesOf } from "./qualifying";
import type { QualifyingFact, ResultFact, StageFact } from "./types";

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

const fixed = (x: number, d = 1) => x.toFixed(d).replace("-", "−");

export function seasonInsights(results: ResultFact[], qualifying: QualifyingFact[], stages: StageFact[] = []): Insight[] {
  const main = results.filter((r) => r.session === "race");
  const rounds = new Set(main.map((r) => r.round)).size;
  if (!rounds) return [];
  const drivers = [...new Set(main.map((r) => r.driverId))].sort((a, b) => a - b);
  const out: Insight[] = [];
  /** Best driver by a metric; drivers without a value are left out, ties go to the second key, then the lower id. */
  const first = <T,>(value: (driver: number) => T | null, order: (a: T, b: T) => number) =>
    drivers.flatMap((d) => { const v = value(d); return v == null ? [] : [{ d, v }]; }).sort((a, b) => order(a.v, b.v) || a.d - b.d)[0];

  const pace = first((d) => { const gaps = poleGaps(d, qualifying); const m = medianGap(gaps); return m == null ? null : { m, n: gaps.length }; }, (a, b) => a.m - b.m);
  if (pace)
    out.push({
      id: "pace",
      title: "Fastest over one lap",
      driverId: pace.d,
      value: pace.v.m,
      unit: "%",
      basis: `median gap to pole over ${pace.v.n} qualifying sessions`,
      formula: `Median gap to the pole lap, drivers with at least ${QUALIFYING_MIN} timed sessions.`,
      params: ["pole_gap_pct", "quali_pos"],
    });

  const bands = bandGains(results);
  const gain = first((d) => gridAdjustedGain(d, results, bands), (a, b) => b.value - a.value);
  if (gain && gain.v.value > 0)
    out.push({
      id: "gainer",
      title: "Gains most for the grid slot",
      driverId: gain.d,
      value: gain.v.value,
      unit: "places",
      basis: `per race above drivers starting nearby, ${gain.v.n} finishes`,
      formula: "Places gained minus the season's average gain from the same part of the grid (1–3, 4–6, 7–10, 11–15, 16 and lower). At least five finishes.",
      params: ["grid", "finish", "gained"],
    });

  // Rare finishes can look tidy, so a driver must have finished most races and started at least half of them.
  const steady = first((d) => {
    const f = finishDistribution(d, results);
    return f && f.classified / f.starts >= 0.8 && f.starts >= rounds / 2 ? f : null;
  }, (a, b) => a.iqr - b.iqr || a.median - b.median);
  if (steady)
    out.push({
      id: "consistent",
      title: "Most consistent finisher",
      driverId: steady.d,
      value: steady.v.iqr,
      unit: "pos",
      basis: `middle half of finishes P${fixed(steady.v.q1, 1)} to P${fixed(steady.v.q3, 1)}, classified ${steady.v.classified} of ${steady.v.starts}`,
      formula: "Smallest interquartile range of classified finishes, then the better median. Drivers classified in at least 80 % of their starts who started at least half of the rounds.",
      params: ["finish", "finish_avg3"],
    });

  const form = first((d) => formDelta(d, results), (a, b) => b.delta - a.delta);
  if (form && form.v.delta > 0)
    out.push({
      id: "form",
      title: "Most improved on the season",
      driverId: form.d,
      value: form.v.delta,
      unit: "pts",
      basis: `per race in the last five starts, ${fixed(form.v.recent)} against ${fixed(form.v.earlier)} before`,
      formula: "Mean race points of the last five starts minus the mean of all earlier starts of the season (at least three). It compares a driver with their own season and predicts nothing.",
      params: ["points_round", "champ_pos"],
    });

  // Teammates by the last common qualifying stage.
  const mainStages = stagesOf(stages, "race");
  const pairs = new Map<string, [number, number]>();
  for (const x of mainStages) for (const y of mainStages) if (x.raceId === y.raceId && x.teamId === y.teamId && x.driverId < y.driverId) pairs.set(`${x.driverId}|${y.driverId}`, [x.driverId, y.driverId]);
  const mates = [...pairs.values()]
    .flatMap(([a, b]) => { const gaps = teammateGaps(a, b, stages); const m = medianGap(gaps); return m == null ? [] : [{ a, b, m, n: gaps.length }]; })
    .sort((x, y) => Math.abs(x.m) - Math.abs(y.m) || x.a - y.a)[0];
  if (mates) {
    const [faster, slower] = mates.m <= 0 ? [mates.a, mates.b] : [mates.b, mates.a];
    out.push({
      id: "teammates",
      title: "Closest teammate battle",
      driverId: faster,
      otherDriverId: slower,
      value: Math.abs(mates.m),
      unit: "%",
      basis: `median qualifying gap over ${mates.n} shared sessions`,
      formula: `Smallest median gap between teammates, laps from the last stage both reached, at least ${QUALIFYING_MIN} sessions. The first driver is the faster one.`,
      params: ["teammate_gap_pct", "quali_pos"],
    });
  }

  const starts = main.filter((r) => r.status !== "dns");
  const retired = first((d) => {
    const own = starts.filter((r) => r.driverId === d);
    const k = own.filter((r) => r.status === "dnf").length;
    return k ? { k, n: own.length } : null;
  }, (a, b) => b.k - a.k || a.n - b.n);
  if (retired)
    out.push({
      id: "reliability",
      title: "Most retirements",
      driverId: retired.d,
      value: retired.v.k,
      unit: "retirements",
      basis: `of ${retired.v.n} starts`,
      formula: "Main races with the status retired. The save does not record the cause.",
      params: ["finish", "laps_share"],
    });
  return out;
}
