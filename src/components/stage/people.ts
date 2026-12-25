import type { ResultFact } from "@/lib/analytics";
import type { Earlier } from "@/lib/analytics/earlier";
import type { SkyBar, SkyRace } from "./skyline";

/**
 * What the pictures of drivers and constructors are drawn from: short lists of stored results in the order of the races.
 * Nothing is counted here that a function of `lib/analytics` does not count too.
 */
type Colour = string | null;
type ColourOf = (teamId: number) => Colour;
type NameOf = (id: number) => string;

const mainOf = (results: readonly ResultFact[]) => results.filter((r) => r.session === "race");
/** Races in the order they arrive, which is that of the calendar. */
const orderOf = (main: readonly ResultFact[]) => [...new Set(main.map((r) => r.raceId))];
const placeOf = (r: ResultFact) => (r.status === "finished" ? r.finishPosition : null);
/** The last place anybody was classified in: the bottom of a picture. */
const lastOf = (main: readonly ResultFact[]) => Math.max(20, ...main.map((r) => r.finishPosition ?? 0));

/** The seasons something spans, for the line above a title. */
export const spanText = (years: Iterable<number>) => { const y = [...years]; const [a, b] = [Math.min(...y), Math.max(...y)]; return !y.length ? "" : a === b ? String(a) : `${a} to ${b}`; };

/** The strongest first. `marks`: race, place (0: not classified) and colour of every main race started. */
export type SpectraData = { races: number; last: number; colors: Colour[]; drivers: { id: number; name: string; short: string; marks: [race: number, place: number, color: number][] }[] };
export function spectraOf(results: readonly ResultFact[], people: { id: number; name: string; short: string }[], color: ColourOf): SpectraData | null {
  const main = mainOf(results);
  const order = new Map(orderOf(main).map((r, i) => [r, i]));
  const teams = [...new Set(main.map((r) => r.teamId))];
  const own = Map.groupBy(main.filter((r) => r.status !== "dns"), (r) => r.driverId);
  const points = new Map<number, number>();
  for (const r of results) points.set(r.driverId, (points.get(r.driverId) ?? 0) + r.points);
  const drivers = people.toSorted((a, b) => (points.get(b.id) ?? 0) - (points.get(a.id) ?? 0)).flatMap((d) => (own.has(d.id) ? [{ ...d, marks: own.get(d.id)!.map((r): [number, number, number] => [order.get(r.raceId)!, placeOf(r) ?? 0, teams.indexOf(r.teamId)]) }] : []));
  return drivers.length ? { races: order.size, last: lastOf(main), colors: teams.map(color), drivers } : null;
}

export type Trace = { races: number; last: number; marks: [race: number, place: number][] };
/** Every main race of each driver or constructor in its order, 0 for one that was not finished. For a constructor its better car counts. */
export function tracesOf(results: readonly ResultFact[], by: "driverId" | "teamId"): Map<number, Trace> {
  const main = mainOf(results).filter((r) => r.status !== "dns");
  const order = new Map(orderOf(main).map((r, i) => [r, i]));
  const last = lastOf(main);
  return new Map([...Map.groupBy(main, (r) => r[by])].map(([id, own]) => {
    const best = new Map<number, number>();
    for (const r of own) { const [at, p] = [order.get(r.raceId)!, placeOf(r) ?? 0]; const was = best.get(at); if (!was || (p && p < was)) best.set(at, p); }
    return [id, { races: order.size, last, marks: [...best].sort((a, b) => a[0] - b[0]) }];
  }));
}
/** The same in words. */
export const traceText = (name: string, t: Trace, span: string) => {
  const [done, wins] = [t.marks.filter(([, p]) => p).length, t.marks.filter(([, p]) => p === 1).length];
  return `${name}, ${span}: ${t.marks.length} of ${t.races} ${t.races === 1 ? "race" : "races"}, ${done} finished, ${wins} won`;
};

export type WheelRay = { race: number; says: string; place: number | null; /** 1 for a win, 0 for the last place. */ q: number | null; color: Colour };
export type WheelData = { rays: WheelRay[]; arcs: { year: number; from: number; to: number; place: number | null; champion: boolean }[] };
/** Every main race one driver started, as a ray of the wheel. */
export function wheelOf(results: readonly ResultFact[], driverId: number, race: NameOf, years: ReadonlyMap<number, number>, finals: ReadonlyMap<number, number | null>, color: ColourOf): WheelData | null {
  const main = mainOf(results);
  const own = main.filter((r) => r.driverId === driverId && r.status !== "dns");
  if (!own.length) return null;
  const last = lastOf(main);
  const arcs = [...new Set(own.map((r) => r.seasonId))].map((s) => ({ year: years.get(s) ?? 0, from: own.findIndex((r) => r.seasonId === s), to: own.findLastIndex((r) => r.seasonId === s), place: finals.get(s) ?? null, champion: finals.get(s) === 1 }));
  return {
    arcs,
    rays: own.map((r) => {
      const p = placeOf(r);
      return { race: r.raceId, place: p, q: p == null ? null : 1 - (p - 1) / (last - 1), color: color(r.teamId), says: `${years.get(r.seasonId) ?? ""} ${race(r.raceId)}: ${p != null ? `P${p}` : r.status === "dsq" ? "disqualified" : "retired"}${r.gridPosition ? ` from P${r.gridPosition}` : ""}` };
    }),
  };
}

const shortOf = (name: string) => name.replace(/ Grand Prix$/, "");
const barOf = (r: ResultFact | undefined, last: number, color: ColourOf): SkyBar | null => {
  if (!r) return null;
  const q = (p: number | null) => (p == null ? null : Math.max(0, 1 - (p - 1) / (last - 1)));
  return { place: placeOf(r), q: q(placeOf(r)), color: color(r.teamId), from: q(r.gridPosition || null) };
};
const wordOf = (r: ResultFact) => `${r.status === "finished" && r.finishPosition ? `P${r.finishPosition}` : r.status === "dsq" ? "disqualified" : "retired"}${r.gridPosition ? ` from P${r.gridPosition}` : ""}`;
/** The races of one season as lights: one car for a driver, both cars for a constructor, the better placed one first. */
export function skyOf(results: readonly ResultFact[], of: { driver?: number; team?: number }, race: NameOf, color: ColourOf, who?: NameOf): SkyRace[] {
  const main = mainOf(results);
  const last = lastOf(main);
  const own = Map.groupBy(main.filter((r) => r.status !== "dns" && (of.driver ? r.driverId === of.driver : r.teamId === of.team)), (r) => r.raceId);
  return [...own].map(([id, cars]) => {
    const [a, b] = cars.toSorted((x, y) => (placeOf(x) ?? 99) - (placeOf(y) ?? 99));
    return { id, short: shortOf(race(id)), says: `${race(id)}: ${[a, b].flatMap((r) => (r ? [`${who ? `${who(r.driverId)} ` : ""}${wordOf(r)}`] : [])).join(", ")}`, up: barOf(a, last, color), ...(of.team ? { down: barOf(b, last, color) } : {}) };
  });
}

/** `sums`: points after every weekend. `won`: the weekends of a win. */
export type FieldData = { teams: { id: number; name: string; color: Colour; points: number; sums: number[]; won: number[] }[]; seasons: { year: number; at: number }[] };
export function fieldOf(results: readonly ResultFact[], teams: { id: number; name: string; color: Colour }[], years: ReadonlyMap<number, number>): FieldData | null {
  const races = [...new Set(results.map((r) => r.raceId))];
  const at = new Map(races.map((r, i) => [r, i]));
  const own = Map.groupBy(results, (r) => r.teamId);
  const list = teams.flatMap((t) => {
    const mine = own.get(t.id);
    if (!mine) return [];
    const each = races.map(() => 0);
    for (const r of mine) each[at.get(r.raceId)!] += r.points;
    let n = 0;
    return [{ ...t, sums: each.map((p) => Math.round((n += p) * 100) / 100), won: mine.filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => at.get(r.raceId)!), points: Math.round(n * 100) / 100 }];
  }).sort((a, b) => b.points - a.points);
  const first = [...new Set(results.map((r) => r.seasonId))].map((s) => ({ year: years.get(s) ?? 0, at: at.get(results.find((r) => r.seasonId === s)!.raceId)! }));
  return list.some((t) => t.points > 0) ? { teams: list, seasons: first } : null;
}

/** A car in a race: driver, place (0: not classified) and whether it scored. */
export type RopeCar = [driver: number, place: number, scored: 0 | 1] | null;
export type RopeData = { last: number; color: Colour; races: { id: number; name: string; cars: [RopeCar, RopeCar] }[]; seasons: { year: number; at: number }[]; drivers: string[] };
/** Both cars of a constructor through its races. A driver stays on the same strand as long as both race on; whoever comes in takes the free one. */
export function ropeOf(results: readonly ResultFact[], teamId: number, name: NameOf, race: NameOf, years: ReadonlyMap<number, number>, color: Colour): RopeData | null {
  const main = mainOf(results);
  const own = Map.groupBy(main.filter((r) => r.teamId === teamId && r.status !== "dns"), (r) => r.raceId);
  if (!own.size) return null;
  const drivers: number[] = [];
  const of = (id: number) => { const i = drivers.indexOf(id); return i >= 0 ? i : drivers.push(id) - 1; };
  let seat: [number | null, number | null] = [null, null];
  const races = [...own].map(([id, rows]) => {
    const here = rows.slice(0, 2);
    const next: [number | null, number | null] = [null, null];
    for (const r of here) { const k = seat.indexOf(r.driverId); if (k >= 0) next[k] = r.driverId; }
    for (const r of here) if (!next.includes(r.driverId)) next[next[0] == null ? 0 : 1] = r.driverId;
    seat = [next[0] ?? seat[0], next[1] ?? seat[1]];
    const car = (d: number | null): RopeCar => { const r = here.find((x) => x.driverId === d); return r ? [of(r.driverId), placeOf(r) ?? 0, r.points > 0 ? 1 : 0] : null; };
    return { id, name: race(id), season: here[0].seasonId, cars: [car(next[0]), car(next[1])] as [RopeCar, RopeCar] };
  });
  const seasons = [...new Set(races.map((r) => r.season))].map((s) => ({ year: years.get(s) ?? 0, at: races.findIndex((r) => r.season === s) }));
  return { last: lastOf(main), color, seasons, races: races.map(({ id, name: n, cars }) => ({ id, name: n, cars })), drivers: drivers.map(name) };
}

/** `push`: how far a race moved the front: above zero when the first of the two was ahead, below when the second was. */
export type DuelRow = { race: number; says: string; push: number };
export type DuelData = { a: { name: string; color: string }; b: { name: string; color: string }; rows: DuelRow[]; seasons: { year: number; at: number }[] };

type Side = { id: number; name: string; color: string };
const frontOf = (a: Side, b: Side, rows: (DuelRow & { season: number })[], years: ReadonlyMap<number, number>): DuelData | null => {
  if (!rows.some((r) => r.push)) return null;
  const seasons = [...new Set(rows.map((r) => r.season))].map((s) => ({ year: years.get(s) ?? 0, at: rows.findIndex((r) => r.season === s) }));
  return { a: { name: a.name, color: a.color }, b: { name: b.name, color: b.color }, seasons, rows: rows.map(({ race, says, push }) => ({ race, says, push })) };
};
/** Every main race two drivers both started, by the rule of `headToHead`: a classified finish beats none, and where neither has one nobody is ahead. */
export function driverDuel(results: readonly ResultFact[], a: Side, b: Side, race: NameOf, years: ReadonlyMap<number, number>): DuelData | null {
  const main = mainOf(results).filter((r) => r.status !== "dns");
  const other = new Map(main.filter((r) => r.driverId === b.id).map((r) => [r.raceId, r]));
  const said = (r: ResultFact) => (r.finishPosition != null ? `P${r.finishPosition}` : "not classified");
  return frontOf(a, b, main.filter((r) => r.driverId === a.id).flatMap((x) => {
    const y = other.get(x.raceId);
    if (!y) return [];
    const [p, q] = [x.finishPosition ?? Infinity, y.finishPosition ?? Infinity];
    return [{ race: x.raceId, season: x.seasonId, push: p === q ? 0 : p < q ? 1 : -1, says: `${years.get(x.seasonId) ?? ""} ${race(x.raceId)}: ${a.name} ${said(x)}, ${b.name} ${said(y)}` }];
  }), years);
}
/** Every weekend at least one of two constructors took part in: the front moves by the points one of them scored more. */
export function teamDuel(results: readonly ResultFact[], a: Side, b: Side, race: NameOf, years: ReadonlyMap<number, number>): DuelData | null {
  const own = results.filter((r) => r.teamId === a.id || r.teamId === b.id);
  return frontOf(a, b, [...Map.groupBy(own, (r) => r.raceId)].map(([id, rows]) => {
    const of = (t: number) => rows.filter((r) => r.teamId === t).reduce((n, r) => n + r.points, 0);
    const [p, q] = [of(a.id), of(b.id)];
    return { race: id, season: rows[0].seasonId, push: p - q, says: `${years.get(rows[0].seasonId) ?? ""} ${race(id)}: ${a.name} ${p}, ${b.name} ${q} points` };
  }), years);
}

/** One constructor before the career: a ring for every season. `n`: what the ring is as wide as; `won`: it was champion. */
export type RootsData = { of: "wins" | "points"; first: number; began: number; teams: { id: number; name: string; color: Colour; rings: [year: number, n: number, won: 0 | 1][] }[] };
/** Wins of every season where the real results are known, otherwise the points of the final tables the save holds. */
export function rootsOf(earlier: ReadonlyMap<number, Earlier>, teams: { id: number; name: string; color: Colour }[], began: number): RootsData | null {
  const lives = teams.flatMap((t) => { const e = earlier.get(t.id); return e?.seasons.length ? [{ t, seasons: e.seasons }] : []; });
  const of = lives.some((l) => l.seasons.some((s) => s.real && s.wins != null)) ? "wins" : "points";
  const list = lives.map(({ t, seasons }) => ({ id: t.id, name: t.name, color: t.color, rings: seasons.flatMap((s): [number, number, 0 | 1][] => (s[of] == null ? [] : [[s.season, s[of], s.place === 1 ? 1 : 0]])) })).filter((t) => t.rings.length);
  const years = list.flatMap((t) => t.rings.map((r) => r[0]));
  if (!years.length || !list.some((t) => t.rings.some((r) => r[1] > 0))) return null;
  const weight = (t: (typeof list)[number]) => t.rings.reduce((a, r) => a + r[1], 0);
  return { of, first: Math.min(...years), began, teams: list.sort((a, b) => weight(b) - weight(a)) };
}
