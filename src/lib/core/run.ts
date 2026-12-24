import { driverStandings } from "@/lib/analytics/standings";
import { results, type CoreResult } from "./facts";
import type { Core, RecordRef } from "./model";
import { brief, yearOf } from "./screens/base";

/** One race weekend of a duel: what both had after it, and the records it happened at. */
export type Step = {
  race: number;
  label: string;
  /** The day of the weekend for each side, 0 to 1 on the axis of the career. The same for both unless two seasons are compared. */
  t: [number, number];
  /** The result each side is at: the better one of a constructor, the winner of a season. Null when it did not take part. */
  at: [RecordRef | null, RecordRef | null];
  place: [number | null, number | null];
  /** Points added up since the first step, sprints included. */
  points: [number, number];
  /** Which side won the race: 0, 1, or -1 for somebody else. */
  won: -1 | 0 | 1;
  /** Written at the two heads when points say nothing: who won, for two seasons. */
  say?: [string, string];
};
/** Two sides on their way through the same races, or two seasons round by round. */
export type Run = { kind: "driver" | "team" | "season"; sides: [number, number]; names: [string, string]; /** As it is written at the lights: surnames, and constructors without what follows their name. */ short: [string, string]; steps: Step[]; /** The season it is about; without one the whole career. */ season?: number; /** The step after which nobody could catch up any more. */ decided: number | null };

const tidy = (x: number) => Math.round(x * 10) / 10;
const best = (l: CoreResult[]) => [...l].sort((a, b) => (a.finishPosition ?? 99) - (b.finishPosition ?? 99) || a.ref[1] - b.ref[1])[0] as CoreResult | undefined;
const when = (c: Core, day: number) => Math.min(1, Math.max(0, (day - c.span[0]) / Math.max(1, c.span[1] - c.span[0])));

/** "Red Bull Racing" is Red Bull, "Mercedes AMG Petronas F1" is Mercedes. The first word always stays. */
export const shortOf = (c: Core, i: number) => {
  if (c.nodes[i].k !== "team") return brief(c, i);
  const words = c.nodes[i].n.split(/\s+/);
  while (words.length > 1 && /^(racing|f1|formula|one|1|team|cars|gp|grand|prix|petronas|amg|aramco)$/i.test(words.at(-1)!)) words.pop();
  while (words.length > 1 && words.join(" ").length > 18) words.pop();
  return words.join(" ");
};

/** Two drivers or two constructors through every weekend at which one of them raced. `list` decides which races count. */
export function runOf(c: Core, kind: "driver" | "team", sides: [number, number], list: readonly CoreResult[], decided: number | null = null, season?: number): Run | null {
  const key = kind === "team" ? ("teamId" as const) : ("driverId" as const);
  if (sides[0] === sides[1]) return null;
  const weekends = [...Map.groupBy(list.filter((r) => sides.includes(r[key])), (r) => r.raceId)].sort((a, b) => a[1][0].day - b[1][0].day);
  const sum: [number, number] = [0, 0];
  const steps = weekends.map(([race, l]): Step => {
    const main = sides.map((s) => best(l.filter((r) => r[key] === s && r.session === "race")));
    sides.forEach((s, i) => { sum[i] = tidy(sum[i] + l.reduce((n, r) => n + (r[key] === s ? r.points : 0), 0)); });
    const t = when(c, Math.max(...l.map((r) => r.day)));
    const place = main.map((r) => r?.finishPosition ?? null) as [number | null, number | null];
    return { race, label: c.nodes[race].n, t: [t, t], at: main.map((r) => r?.ref ?? null) as Step["at"], place, points: [...sum], won: place[0] === 1 ? 0 : place[1] === 1 ? 1 : -1 };
  });
  return steps.length > 1 ? { kind, sides, names: sides.map((s) => c.nodes[s].n) as [string, string], short: sides.map((s) => shortOf(c, s)) as [string, string], steps, season, decided } : null;
}

/** Two seasons round by round: each side is at the winner of its round, with the points its leader had by then. Only rounds that both have run. */
export function runOfSeasons(c: Core, a: number, b: number): Run | null {
  const won = [a, b].map((s) => new Map(results(c).filter((r) => r.seasonId === s && r.session === "race" && r.finishPosition === 1).map((r) => [r.round, r])));
  const steps = [...won[0].keys()].filter((round) => won[1].has(round)).sort((x, y) => x - y).map((round): Step => {
    const [p, q] = won.map((w) => w.get(round)!);
    const lead = [a, b].map((s) => driverStandings(results(c).filter((r) => r.seasonId === s && r.round <= round))[0]?.points ?? 0) as [number, number];
    return { race: p.raceId, label: `Round ${round}`, t: [when(c, p.day), when(c, q.day)], at: [p.ref, q.ref], place: [1, 1], points: lead, won: -1, say: [c.nodes[p.driverId].n, c.nodes[q.driverId].n] };
  });
  return steps.length > 1 ? { kind: "season", sides: [a, b], names: [yearOf(c, a), yearOf(c, b)], short: [yearOf(c, a), yearOf(c, b)], steps, decided: null } : null;
}

/** Seconds a run takes: a season is told in a few breaths, a career does not go on for ever. */
export const lengthOf = (run: Run) => Math.min(run.kind === "season" ? 9 : 15, Math.max(4, run.steps.length * 0.43));

/** Where the run is after `u` steps (0 to their number): between which two, how far, and what has been added up. */
export function runAt(run: Run, u: number) {
  const n = run.steps.length;
  const x = Math.min(n, Math.max(0, u));
  const done = Math.floor(x + 1e-9);
  const part = x - done;
  const [from, to] = [run.steps[done - 1] ?? null, run.steps[Math.min(done, n - 1)]];
  // The points of a race come in with the flag: over the last third of the way to it.
  const late = done >= n ? 0 : Math.max(0, (part - 0.66) / 0.34);
  const points = ([0, 1] as const).map((k) => { const p = from?.points[k] ?? 0; return p + (to.points[k] - p) * late; }) as [number, number];
  const t = ([0, 1] as const).map((k) => { const a = from?.t[k] ?? to.t[k] - 0.002; return a + (to.t[k] - a) * part; }) as [number, number];
  return { done, part, from, to, points, t };
}
