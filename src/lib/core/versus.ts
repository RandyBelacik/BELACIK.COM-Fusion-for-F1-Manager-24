import { plain } from "./ask";
import { once, results, type CoreResult } from "./facts";
import { ofKind, type Core } from "./model";
import type { NodeKind } from "./types";

/**
 * Two careers side by side. Nothing in a save says that two of them belong together, and their ids mean nothing to each
 * other, so things are matched by name: seasons by their year, races by year, name and date, people by name and birthday,
 * constructors by name. What has no counterpart stays on its own side.
 */
export type Side = { key: string; core: Core; /** The career, or the name of the file it was read from. */ label: string; /** Career of the workspace. Null: a file that was only opened in this browser. */ career: number | null };

/** The careers that were read for a comparison, by the key a window names them with. Only the last few are kept. */
const sides = new Map<string, Side>();
export function keepSide(s: Side) {
  sides.delete(s.key);
  sides.set(s.key, s);
  while (sides.size > 4) sides.delete(sides.keys().next().value!);
}
/** After an import the stored careers are read again; a file that was only opened stays as it is. */
export const forgetSides = () => { for (const [k, s] of sides) if (s.career != null) sides.delete(k); };
export const sideOf = (key: string | undefined) => (key ? sides.get(key) : undefined);

export type Pairs = {
  /** From a thing of the first career to the same thing of the second. */
  to: Map<number, number>;
  from: Map<number, number>;
};
const MATCHED: NodeKind[] = ["season", "race", "circuit", "team", "driver", "staff"];
const kept = new WeakMap<Core, WeakMap<Core, Map<string, unknown>>>();
/** Works something out once per pair of careers. */
function both<T>(a: Core, b: Core, key: string, make: () => T): T {
  const of = kept.get(a) ?? kept.set(a, new WeakMap()).get(a)!;
  const mine = of.get(b) ?? of.set(b, new Map()).get(b)!;
  if (!mine.has(key)) mine.set(key, make());
  return mine.get(key) as T;
}

const bornOf = (c: Core, i: number) => c.nodes[i].facts?.find(([l]) => l === "Born")?.[1];
const nearly = (x: string, y: string) => { const [p, q] = [x.split(" "), y.split(" ")]; return p.length > 1 && q.length > 1 && p.at(-1) === q.at(-1) && p[0].length > 1 && q[0].length > 1 && (p[0].startsWith(q[0]) || q[0].startsWith(p[0])); };

/** Names that one career holds twice are only matched when the birthday or the day of the race tells them apart; a guess would mix two people. */
const names = (c: Core, k: NodeKind) => once(c, `names ${k}`, () => {
  const [byName, exact] = [new Map<string, number>(), new Map<string, number>()];
  const put = (m: Map<string, number>, key: string, i: number) => m.set(key, m.has(key) ? -1 : i);
  for (const i of ofKind(c, k)) {
    const born = k === "race" ? c.nodes[i].t : bornOf(c, i);
    put(byName, plain(c.nodes[i].n), i);
    if (born) put(exact, `${plain(c.nodes[i].n)} ${born}`, i);
  }
  return { byName, exact };
});
export const pairs = (a: Core, b: Core): Pairs => both(a, b, "pairs", () => {
  const [to, from] = [new Map<number, number>(), new Map<number, number>()];
  const join = (i: number, j: number | undefined) => { if (i >= 0 && j != null && j >= 0 && !to.has(i) && !from.has(j)) { to.set(i, j); from.set(j, i); } };
  for (const k of MATCHED) {
    const [x, y] = [names(a, k), names(b, k)];
    for (const [key, i] of x.exact) join(i, y.exact.get(key));
    for (const [key, i] of x.byName) join(i, y.byName.get(key));
    if (k !== "driver" && k !== "staff") continue;
    // "Alex" in one save is "Alexander" in the other: the same surname and birthday, and one first name begins the other.
    const left = ofKind(b, k).filter((j) => !from.has(j));
    for (const i of ofKind(a, k)) {
      if (to.has(i) || !bornOf(a, i)) continue;
      const alike = left.filter((j) => bornOf(b, j) === bornOf(a, i) && nearly(plain(a.nodes[i].n), plain(b.nodes[j].n)));
      if (alike.length === 1) join(i, alike[0]);
    }
  }
  return { to, from };
});

/** A result as text that means the same in both careers. */
const lineOf = (who: string, r: CoreResult) => `${r.session} ${who} ${r.finishPosition ?? r.status} ${r.points}`;
const byRace = (c: Core) => once(c, "results by race", () => Map.groupBy(results(c), (r) => r.raceId));
/** Whether a race ended the same in both: the same drivers in the same places with the same points. */
export function sameRace(a: Core, b: Core, race: number, other: number): boolean {
  const { from } = pairs(a, b);
  // The second career is told with the names of the first, so that a driver who is written differently is still the same.
  const said = (c: Core, i: number, who: (d: number) => string) => (byRace(c).get(i) ?? []).map((r) => lineOf(who(r.driverId), r)).sort().join("|");
  return said(a, race, (d) => plain(a.nodes[d].n)) === said(b, other, (d) => { const same = from.get(d); return plain(same != null ? a.nodes[same].n : b.nodes[d].n); });
}

export type Trunk = {
  /** Races with a result in both, by date. */
  common: { a: number; b: number; same: boolean }[];
  /** How many of them ended the same before the first that did not. */
  alike: number;
  onlyA: number[];
  onlyB: number[];
};
/** Where the two careers run together, and where they part. */
export const trunk = (a: Core, b: Core): Trunk => both(a, b, "trunk", () => {
  const { to, from } = pairs(a, b);
  const run = (c: Core) => [...byRace(c)].sort((x, y) => x[1][0].day - y[1][0].day).map(([i]) => i);
  const [inA, inB] = [run(a), run(b)];
  const has = new Set(inB);
  const mine = new Set(inA);
  const common = inA.flatMap((i) => { const j = to.get(i); return j != null && has.has(j) ? [{ a: i, b: j, same: sameRace(a, b, i, j) }] : []; });
  const part = common.findIndex((r) => !r.same);
  return { common, alike: part < 0 ? common.length : part, onlyA: inA.filter((i) => !has.has(to.get(i) ?? -1)), onlyB: inB.filter((j) => !mine.has(from.get(j) ?? -1)) };
});

const races = (n: number) => `${n} ${n === 1 ? "race" : "races"}`;
/** What the races say about the two, in one sentence. It is read from the results, never from the file. */
export function kinship(a: Core, b: Core): string {
  const t = trunk(a, b);
  const more = (n: number, of: string) => (n ? `${of} holds ${races(n)} more` : "");
  if (!t.common.length) return "The two have no race in common.";
  if (t.alike === t.common.length) {
    const rest = [more(t.onlyA.length, "A"), more(t.onlyB.length, "B")].filter(Boolean).join(", ");
    return `${t.common.length === 1 ? "The one race" : `All ${races(t.common.length)}`} they share ended the same: one career${rest ? `. ${rest}` : " at the same point"}.`;
  }
  const first = a.nodes[t.common[t.alike].a].n;
  const later = t.common.slice(t.alike).filter((r) => r.same).length;
  return t.alike ? `The same career for ${races(t.alike)}, then ${first} ended differently.` : `Two different careers: of ${races(t.common.length)} in both, ${later ? `${later} ended the same` : "none ended the same"}.`;
}
