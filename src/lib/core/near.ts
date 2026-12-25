import { shortOf } from "./captions";
import { results } from "./facts";
import type { Layout } from "./layout";
import { recordsUnder, type Core } from "./model";
import type { Cell, NodeKind, RecordSet } from "./types";

/**
 * What the picture says from close up. One thing is in focus: the driver, constructor, race, season or circuit nearest to
 * where the camera came closer. Its records stay in full light and get a value, a few other things keep their names, and
 * the rest steps back. The choice holds until something else is clearly nearer, so that words do not jump about.
 */
export type Detail = "calm" | "more" | "all";
export const DETAILS: { id: Detail; label: string; says: string }[] = [
  { id: "calm", label: "Calm", says: "One thing in focus, a few names, the values of its nearest records" },
  { id: "more", label: "More", says: "More names and values, the surroundings brighter" },
  { id: "all", label: "Everything", says: "Names and values of all points near the pointer, nothing dimmed" },
];
/** For each step closer (1 to 3): names of other things, values of records, and how much light the surroundings keep. */
export const ROOM: Record<Detail, { names: number[]; values: number[]; rest: number[] }> = {
  calm: { names: [0, 6, 4, 3], values: [0, 0, 8, 12], rest: [1, 0.7, 0.46, 0.42] },
  more: { names: [0, 10, 8, 6], values: [0, 6, 18, 26], rest: [1, 0.8, 0.6, 0.45] },
  all: { names: [0, 16, 12, 9], values: [0, 0, 48, 48], rest: [1, 1, 1, 1] },
};

/** Things a career is told by. Staff, part designs, drivers without a race and tables of the save are named when they are pointed at. */
const MAIN: ReadonlySet<NodeKind> = new Set(["driver", "team", "race", "season", "circuit", "past"]);
export function mainThings(c: Core, tables: boolean): number[] {
  const raced = new Set(results(c).map((r) => r.driverId));
  return c.nodes.flatMap((n, i) => ((tables ? n.k === "table" : MAIN.has(n.k) && (n.k !== "driver" || raced.has(i))) ? [i] : []));
}

/** How many times closer than usual the camera stands where more begins to be written. */
export const EDGE = [1.45, 2.3, 4] as const;
/** From here on one record stands alone. */
export const ALONE = 16;
/** 0 at the usual distance, then 1 to 3. A step already taken is kept until the camera is clearly outside of it. */
export function stepAt(close: number, was: number): number {
  let step = 0;
  for (const [k, e] of EDGE.entries()) if (close >= e * (was > k ? 0.94 : 1)) step = k + 1;
  return step;
}

/** The distances that are heard and written at the gauge: those of `stepAt` and one more. */
export const depthOf = (close: number, was: number) => (close >= ALONE * (was > 3 ? 0.94 : 1) ? 4 : stepAt(close, was));

/** The thing in focus: the nearest, unless the present one is still in view and not much further away. */
export function holdFocus(sorted: { i: number; d: number }[], now: number): number {
  if (!sorted.length) return -1;
  const mine = sorted.find((x) => x.i === now);
  return mine && mine.d < sorted[0].d * 1.7 + 60 ? now : sorted[0].i;
}

/** Names that stay: those written last time come first as long as they are not much further away than the new ones. */
export function holdNames(sorted: { i: number; d: number }[], before: readonly number[], most: number): number[] {
  const had = new Set(before);
  return sorted.map((x) => ({ i: x.i, d: had.has(x.i) ? x.d * 0.6 - 40 : x.d })).sort((a, b) => a.d - b.d).slice(0, most).map((x) => x.i);
}

/** The points that belong to a thing: itself and its records. */
export const pointsOf = (c: Core, l: Layout, i: number): number[] => [i, ...recordsUnder(c, i).map(([s, r]) => l.first[s] + r)];

/** Results say more about a career than a payment or a part: they are written first at the same distance. */
export const weightOf = (s: RecordSet): number => (s.family === "track" ? (s.fields.some((f) => f.k === "position") ? 0.55 : 0.85) : 1.25);

/** Which threads belong to a thing: a driver's own, those of a constructor, those through a race or season. */
export function threadsOf(c: Core, l: Layout, i: number): (t: number) => boolean {
  const k = c.nodes[i].k;
  if (k === "driver") return (t) => l.threads.driver[t] === i;
  if (k === "team") return (t) => l.threads.team[t] === i;
  if (k !== "race" && k !== "season" && k !== "circuit") return () => false;
  const races = new Set(k === "race" ? [i] : c.below[i]);
  const at = (p: number) => { if (p < l.nodeCount) return -1; const s = c.sets[l.set[p]]; const col = s.links.indexOf("race"); return col < 0 ? -1 : (s.rows[l.row[p]][col] as number); };
  return (t) => l.threads.driver[t] >= 0 && races.has(at(l.threads.to[t]));
}

/** "2026 Monaco Grand Prix" is "Monaco" beside a point of 2026, "Max Verstappen" is "Verstappen". */
function brief(c: Core, i: number, year: boolean): string {
  const n = c.nodes[i];
  if (n.k === "driver") return n.a?.[0] ?? n.n;
  if (n.k !== "race") return n.n;
  const m = /^(\d{4}) (.+?)(?: Grand Prix)?$/.exec(n.n);
  return m ? (year ? `${m[2]} ${m[1]}` : m[2]) : n.n;
}

/** What a record says beside its point while a thing is in focus: who or where, then the value. Without a thing: both. */
export function besideOf(c: Core, s: RecordSet, row: Cell[], focus: number): [who: string, value: string] {
  const k = focus >= 0 ? c.nodes[focus].k : null;
  const names: string[] = [];
  s.links.forEach((kind, col) => {
    const n = row[col];
    if (typeof n !== "number" || n < 0 || n === focus || names.length > 1) return;
    if (kind === "driver" || kind === "former") names.push(brief(c, n, false));
    else if (kind === "race" && k !== "race") names.push(k === "circuit" ? c.nodes[n].n.slice(0, 4) : brief(c, n, k !== "season"));
    else if (kind === "past" || kind === "design" || kind === "staff") names.push(c.nodes[n].n);
  });
  const value = shortOf(s, row);
  const head = names.join(", ") || s.label;
  return [head.length > 30 ? `${head.slice(0, 29)}…` : head, value === s.label ? "" : value];
}
