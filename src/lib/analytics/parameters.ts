/**
 * Round-by-round parameters ("channels") for the analysis workspace, in the spirit of the calculated
 * parameters of engineering telemetry tools: every value is either recorded in the save (measured) or
 * calculated from recorded values with the formula given here. Nothing is estimated or imputed: a
 * value that cannot be calculated is null and is drawn as a gap.
 *
 * The x axis is the championship round. A round's main race decides the race parameters; sprint
 * points count towards round points (they are scored at that weekend).
 * Definitions are mirrored in docs/ANALYTICS_METHODOLOGY.md and on /docs/methodology.
 */
import { bestLapGaps, raceGaps } from "./driver-metrics";
import { orderFromStages, poleGaps, stageGaps, stagesOf, teammateGaps } from "./qualifying";
import { driverStandings } from "./standings";
import { mean, round1, stdDev } from "./statistics";
import type { QualifyingFact, ResultFact, StageFact } from "./types";

/** measured = recorded by the game in the save; calculated = derived by Fusion with a stated formula. */
export type Provenance = "measured" | "calculated";

export type ParameterId =
  | "points_round"
  | "points_cum"
  | "champ_pos"
  | "gap_leader"
  | "quali_pos"
  | "pole_gap_pct"
  | "stage_gap_pct"
  | "teammate_gap_pct"
  | "quali_stage"
  | "sprint_quali_pos"
  | "sprint_stage_gap_pct"
  | "sprint_finish"
  | "grid"
  | "finish"
  | "gained"
  | "quali_to_finish"
  | "race_gap_pct"
  | "best_lap_gap_pct"
  | "laps_share"
  | "finish_avg3"
  | "target"
  | "vs_target";

export type ParameterDef = {
  id: ParameterId;
  label: string;
  short: string;
  unit: "pts" | "pos" | "%" | "places" | "stage";
  group: "Championship" | "Qualifying" | "Race" | "Sprint";
  provenance: Provenance;
  /** Positions: lower is better and the axis is drawn inverted (P1 at the top). */
  better: "high" | "low";
  decimals: number;
  formula: string;
};

export const PARAMETERS: ParameterDef[] = [
  {
    id: "points_round",
    label: "Points in round",
    short: "Pts",
    unit: "pts",
    group: "Championship",
    provenance: "measured",
    better: "high",
    decimals: 1,
    formula: "Points the game awarded in the round's main race plus its sprint, if any.",
  },
  {
    id: "points_cum",
    label: "Cumulative points",
    short: "Total",
    unit: "pts",
    group: "Championship",
    provenance: "calculated",
    better: "high",
    decimals: 1,
    formula: "Running sum of points in round, from round 1 to this round.",
  },
  {
    id: "champ_pos",
    label: "Championship position",
    short: "Champ",
    unit: "pos",
    group: "Championship",
    provenance: "calculated",
    better: "low",
    decimals: 0,
    formula: "Position in the standings after this round: points, then countback on main-race finishes (most wins, then second places, and so on).",
  },
  {
    id: "gap_leader",
    label: "Gap to leader",
    short: "Gap",
    unit: "pts",
    group: "Championship",
    provenance: "calculated",
    better: "low",
    decimals: 1,
    formula: "Leader's cumulative points − driver's cumulative points after this round (0 for the leader).",
  },
  {
    id: "quali_pos",
    label: "Qualifying position",
    short: "Quali",
    unit: "pos",
    group: "Qualifying",
    provenance: "measured",
    better: "low",
    decimals: 0,
    formula: "Qualifying classification as stored by the game (before grid penalties).",
  },
  {
    id: "pole_gap_pct",
    label: "Gap to pole",
    short: "Δ pole",
    unit: "%",
    group: "Qualifying",
    provenance: "calculated",
    better: "low",
    decimals: 3,
    formula: "(lap in the driver's last qualifying stage ÷ pole sitter's lap − 1) × 100. Below zero when a lap in an earlier stage was faster than the pole lap.",
  },
  {
    id: "stage_gap_pct",
    label: "Gap to stage best",
    short: "Δ stage",
    unit: "%",
    group: "Qualifying",
    provenance: "calculated",
    better: "low",
    decimals: 3,
    formula: "(lap in the driver's last qualifying stage ÷ best lap of that same stage − 1) × 100. Same track conditions for both laps, unlike the gap to pole.",
  },
  {
    id: "teammate_gap_pct",
    label: "Gap to teammate",
    short: "Δ mate",
    unit: "%",
    group: "Qualifying",
    provenance: "calculated",
    better: "low",
    decimals: 3,
    formula: "(driver's lap ÷ teammate's lap − 1) × 100, both from the last stage in which the two set a lap. Below zero = faster than the teammate.",
  },
  {
    id: "quali_stage",
    label: "Qualifying stage reached",
    short: "Stage",
    unit: "stage",
    group: "Qualifying",
    provenance: "measured",
    better: "high",
    decimals: 0,
    formula: "Last qualifying stage the driver took part in: 1, 2 or 3.",
  },
  {
    id: "sprint_quali_pos",
    label: "Sprint qualifying position",
    short: "SQ",
    unit: "pos",
    group: "Sprint",
    provenance: "calculated",
    better: "low",
    decimals: 0,
    formula: "Place in the last stage of sprint qualifying the driver took part in. The save keeps the stages of this session, not a final list. Only rounds with a sprint have a value.",
  },
  {
    id: "sprint_stage_gap_pct",
    label: "Sprint qualifying gap",
    short: "Δ SQ",
    unit: "%",
    group: "Sprint",
    provenance: "calculated",
    better: "low",
    decimals: 3,
    formula: "(lap in the driver's last stage of sprint qualifying ÷ best lap of that same stage − 1) × 100. Only rounds with a sprint have a value.",
  },
  {
    id: "sprint_finish",
    label: "Sprint finish",
    short: "Sprint",
    unit: "pos",
    group: "Sprint",
    provenance: "measured",
    better: "low",
    decimals: 0,
    formula: "Classified finishing position of the sprint as stored by the game. Empty for a retirement and for a round without a sprint.",
  },
  {
    id: "grid",
    label: "Grid position",
    short: "Grid",
    unit: "pos",
    group: "Race",
    provenance: "measured",
    better: "low",
    decimals: 0,
    formula: "Main-race starting position as stored by the game (after penalties).",
  },
  {
    id: "finish",
    label: "Finishing position",
    short: "Finish",
    unit: "pos",
    group: "Race",
    provenance: "measured",
    better: "low",
    decimals: 0,
    formula: "Classified main-race finishing position. Retirements, disqualifications and non-starts have none (gap, shown as an event).",
  },
  {
    id: "gained",
    label: "Positions gained",
    short: "+/−",
    unit: "places",
    group: "Race",
    provenance: "calculated",
    better: "high",
    decimals: 0,
    formula: "Grid position − finishing position, for classified finishes with a recorded grid. Not an overtake count.",
  },
  {
    id: "quali_to_finish",
    label: "Qualifying to finish",
    short: "Q→F",
    unit: "places",
    group: "Race",
    provenance: "calculated",
    better: "high",
    decimals: 0,
    formula:
      "Qualifying position − finishing position, for classified finishes with a qualifying result. Unlike positions gained it starts from qualifying, so grid penalties count against the driver.",
  },
  {
    id: "race_gap_pct",
    label: "Average race lap gap",
    short: "Δ race",
    unit: "%",
    group: "Race",
    provenance: "calculated",
    better: "low",
    decimals: 3,
    formula: "(race time ÷ laps completed) against the same value of the winner, in %. Classified finishers, lapped cars included. Fuel, tyres, stops and safety cars are part of it, so it is not clean pace.",
  },
  {
    id: "best_lap_gap_pct",
    label: "Best race lap gap",
    short: "Δ best",
    unit: "%",
    group: "Race",
    provenance: "calculated",
    better: "low",
    decimals: 3,
    formula: "(driver's best race lap ÷ best lap of the race − 1) × 100, classified finishers. Fuel load and tyres of either lap are not known.",
  },
  {
    id: "laps_share",
    label: "Race distance completed",
    short: "Dist",
    unit: "%",
    group: "Race",
    provenance: "calculated",
    better: "high",
    decimals: 1,
    formula:
      "Laps completed ÷ laps completed by the race winner × 100, for every starter. Shows how far a retirement got; lapped finishers are below 100 as well.",
  },
  {
    id: "finish_avg3",
    label: "Finish, 3-round average",
    short: "Avg3",
    unit: "pos",
    group: "Race",
    provenance: "calculated",
    better: "low",
    decimals: 2,
    formula: "Mean of the driver's classified finishing positions in this round and the two before it; rounds without a classified finish are left out, not counted as zero.",
  },
  {
    id: "target",
    label: "Sponsor target",
    short: "Target",
    unit: "pos",
    group: "Race",
    provenance: "measured",
    better: "low",
    decimals: 0,
    formula: "Finishing position the driver's race sponsor asked for, at the difficulty that was chosen. The game sets it before each race, so it reads as its expectation of driver and car.",
  },
  {
    id: "vs_target",
    label: "Finish against the target",
    short: "vs tgt",
    unit: "places",
    group: "Race",
    provenance: "calculated",
    better: "high",
    decimals: 0,
    formula: "Sponsor target − finishing position, for classified finishes. Above zero = better than asked.",
  },
];

export const PARAMETER_BY_ID = new Map(PARAMETERS.map((p) => [p.id, p]));

export type EventType = "win" | "podium" | "pole" | "fastest_lap" | "sprint_win" | "dnf" | "dsq" | "dns";

export const EVENT_LABELS: Record<EventType, string> = {
  win: "Win",
  podium: "Podium",
  pole: "Pole position",
  fastest_lap: "Fastest lap",
  sprint_win: "Sprint win",
  dnf: "Retired",
  dsq: "Disqualified",
  dns: "Did not start",
};

export type RoundEvent = { round: number; driverId: number; type: EventType };

export type ChannelSet = {
  rounds: number[];
  /** parameter → driver → one value per round (null = not available for that round). */
  channels: Record<ParameterId, Record<number, (number | null)[]>>;
  events: RoundEvent[];
};

/**
 * Builds every parameter for every driver of one season. `results` and `qualifying` must belong to a
 * single season (rounds are the x axis).
 */
export function buildChannels(results: ResultFact[], qualifying: QualifyingFact[], stages: StageFact[] = []): ChannelSet {
  const rounds = [...new Set(results.filter((r) => r.session === "race").map((r) => r.round))].sort((a, b) => a - b);
  const driverIds = [...new Set([...results.map((r) => r.driverId), ...qualifying.map((q) => q.driverId)])];
  const idx = new Map(rounds.map((r, i) => [r, i]));
  const empty = () => Object.fromEntries(driverIds.map((d) => [d, rounds.map(() => null as number | null)])) as Record<number, (number | null)[]>;
  const channels = Object.fromEntries(PARAMETERS.map((p) => [p.id, empty()])) as ChannelSet["channels"];
  const events: RoundEvent[] = [];

  // Measured race values and round points.
  const pts = new Map<number, number[]>(driverIds.map((d) => [d, rounds.map(() => 0)]));
  const tookPart = new Map<number, boolean[]>(driverIds.map((d) => [d, rounds.map(() => false)]));
  for (const r of results) {
    const i = idx.get(r.round);
    if (i === undefined) continue;
    pts.get(r.driverId)![i] += r.points;
    tookPart.get(r.driverId)![i] = true;
    if (r.session === "sprint") {
      channels.sprint_finish[r.driverId][i] = r.finishPosition;
      if (r.finishPosition === 1) events.push({ round: r.round, driverId: r.driverId, type: "sprint_win" });
      continue;
    }
    channels.grid[r.driverId][i] = r.gridPosition;
    channels.finish[r.driverId][i] = r.finishPosition;
    channels.target[r.driverId][i] = r.targetPosition ?? null;
    if (r.finishPosition != null && r.targetPosition != null) channels.vs_target[r.driverId][i] = r.targetPosition - r.finishPosition;
    if (r.finishPosition != null && r.gridPosition != null) channels.gained[r.driverId][i] = r.gridPosition - r.finishPosition;
    if (r.status !== "dns" && r.lapsCompleted != null) {
      const winner = results.find((w) => w.raceId === r.raceId && w.session === "race" && w.finishPosition === 1);
      if (winner?.lapsCompleted) channels.laps_share[r.driverId][i] = (r.lapsCompleted / winner.lapsCompleted) * 100;
    }
    if (r.finishPosition === 1) events.push({ round: r.round, driverId: r.driverId, type: "win" });
    else if (r.finishPosition != null && r.finishPosition <= 3) events.push({ round: r.round, driverId: r.driverId, type: "podium" });
    if (r.fastestLap) events.push({ round: r.round, driverId: r.driverId, type: "fastest_lap" });
    if (r.status !== "finished") events.push({ round: r.round, driverId: r.driverId, type: r.status });
  }

  // Championship: points carry forward through rounds a driver missed (as in the standings).
  const cum = new Map<number, number[]>();
  for (const d of driverIds) {
    let total = 0;
    cum.set(
      d,
      pts.get(d)!.map((p) => (total = round1(total + p))),
    );
    channels.points_round[d] = pts.get(d)!.map((p, i) => (tookPart.get(d)![i] ? round1(p) : null));
    channels.points_cum[d] = cum.get(d)!.map((v, i) => (rounds.slice(0, i + 1).some((_, j) => tookPart.get(d)![j]) ? v : null));
  }
  rounds.forEach((round, i) => {
    const table = driverStandings(results.filter((r) => r.round <= round));
    for (const row of table) {
      channels.champ_pos[row.key][i] = row.position;
      channels.gap_leader[row.key][i] = round1(table[0].points - row.points);
    }
  });

  // Qualifying.
  for (const q of qualifying) {
    const i = idx.get(q.round);
    if (i === undefined) continue;
    channels.quali_pos[q.driverId][i] = q.position;
    const fin = channels.finish[q.driverId]?.[i];
    if (fin != null) channels.quali_to_finish[q.driverId][i] = q.position - fin;
    if (q.position === 1) events.push({ round: q.round, driverId: q.driverId, type: "pole" });
  }
  const put = (id: ParameterId, driverId: number, rows: { round: number; gapPct: number }[]) => {
    for (const r of rows) if (idx.has(r.round)) channels[id][driverId][idx.get(r.round)!] = r.gapPct;
  };
  const mainStages = stagesOf(stages, "race");
  for (const q of orderFromStages(stages, "sprint")) if (idx.has(q.round) && channels.sprint_quali_pos[q.driverId]) channels.sprint_quali_pos[q.driverId][idx.get(q.round)!] = q.position;
  for (const d of driverIds) {
    put("pole_gap_pct", d, poleGaps(d, qualifying));
    put("stage_gap_pct", d, stageGaps(d, stages));
    put("sprint_stage_gap_pct", d, stageGaps(d, stages, "sprint"));
    put("race_gap_pct", d, raceGaps(d, results));
    put("best_lap_gap_pct", d, bestLapGaps(d, results));
    const own = mainStages.filter((s) => s.driverId === d);
    for (const s of own) {
      const i = idx.get(s.round);
      if (i !== undefined) channels.quali_stage[d][i] = Math.max(channels.quali_stage[d][i] ?? 0, s.stage);
    }
    const mates = new Set(own.flatMap((s) => mainStages.filter((m) => m.raceId === s.raceId && m.teamId === s.teamId && m.driverId !== d).map((m) => m.driverId)));
    for (const m of mates) put("teammate_gap_pct", d, teammateGaps(d, m, stages));
  }

  // Rolling mean of classified finishes.
  for (const d of driverIds) {
    const f = channels.finish[d];
    channels.finish_avg3[d] = f.map((_, i) => {
      const w = f.slice(Math.max(0, i - 2), i + 1).filter((v): v is number => v != null);
      return tookPart.get(d)![i] ? mean(w) : null;
    });
  }

  return { rounds, channels, events };
}

/** Summary of one channel over a range of rounds (the "summary display" of telemetry tools). */
export function channelSummary(values: (number | null)[]) {
  const xs = values.filter((v): v is number => v != null);
  if (!xs.length) return { n: 0, min: null, max: null, mean: null };
  return { n: xs.length, min: Math.min(...xs), max: Math.max(...xs), mean: xs.reduce((a, b) => a + b, 0) / xs.length };
}

/**
 * Statistics of one channel over a range of rounds, after the "summary" statistics of engineering telemetry tools
 * (min, max, mean, standard deviation, change and slope over a selected window). `values[k]` belongs to the k-th
 * round of the range; null is a gap and is left out, never read as zero.
 * - change: last value − first value present in the range (needs two values).
 * - slope: least-squares slope of value against round index, in units per round (needs three values, because a
 *   line through two points always fits exactly and says nothing about a trend).
 */
export function rangeStatistics(values: (number | null)[]) {
  const pts = values.flatMap((v, k) => (v == null ? [] : [[k, v] as const]));
  const xs = pts.map(([, v]) => v);
  const base = channelSummary(values);
  const sd = stdDev(xs);
  const change = pts.length >= 2 ? pts[pts.length - 1][1] - pts[0][1] : null;
  let slope: number | null = null;
  if (pts.length >= 3) {
    const mk = pts.reduce((a, [k]) => a + k, 0) / pts.length;
    const mv = base.mean!;
    const sxx = pts.reduce((a, [k]) => a + (k - mk) ** 2, 0);
    slope = pts.reduce((a, [k, v]) => a + (k - mk) * (v - mv), 0) / sxx;
  }
  return { ...base, sd, change, slope };
}

/**
 * The channels of several seasons one after the other, with the rounds counted through. Each season keeps its own table, so a
 * gap to the leader starts again with every season instead of growing over a career.
 */
export function joinChannels(sets: ChannelSet[]): ChannelSet {
  const start = sets.map((_, i) => sets.slice(0, i).reduce((n, s) => n + s.rounds.length, 0));
  const length = sets.reduce((n, s) => n + s.rounds.length, 0);
  const channels = {} as ChannelSet["channels"];
  for (const p of PARAMETERS) {
    channels[p.id] = {};
    sets.forEach((s, i) => Object.entries(s.channels[p.id]).forEach(([driver, values]) => {
      const line = (channels[p.id][Number(driver)] ??= Array.from({ length }, () => null));
      values.forEach((v, k) => (line[start[i] + k] = v));
    }));
  }
  return { rounds: Array.from({ length }, (_, i) => i + 1), channels, events: sets.flatMap((s, i) => s.events.map((e) => ({ ...e, round: start[i] + s.rounds.indexOf(e.round) + 1 }))) };
}
