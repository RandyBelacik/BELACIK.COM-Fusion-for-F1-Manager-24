/**
 * What drivers and constructors had really done before the career.
 *
 * A save keeps that time only as totals which the game shortens (Verstappen: 164 starts and no list of them), so nothing in it
 * says when somebody won for the first time. The real results do, and most people of a save are real. They are taken from
 * F1DB (`lib/reference`), under two rules: a person is the same when the birthday and the name are; and a season of the save
 * counts as the real one only when its final table agrees with the real table. A season that was played, or changed by a mod,
 * keeps the data of the save. Without a match nothing is added, so an invented driver stays what the save says.
 */
import { COUNTS, type Earlier, type EarlierSeason, type Marked, type Moment } from "./earlier";

/** Year, starts, wins, podiums, poles, fastest laps, points, final place, title; then first and last race with a start, win, podium, pole and points. */
export type RealTuple = (number | null)[];
export type Reference = {
  source: string; version: string; /** Last season with every race held. */ until: number;
  races: (string | number)[][];
  /** Names of the races of a season in their order, without "Grand Prix". */
  calendar: Record<string, string[]>;
  /** Older constructors the game counts under a later one. */
  before?: Record<string, string[]>;
  /** Name, family name, birthday, constructor of each season, letters of each season, seasons. */
  drivers: Record<string, (string | string[] | RealTuple[])[]>;
  /** Name, engine of each season, letters of each season, seasons. */
  teams: Record<string, (string | string[] | RealTuple[])[]>;
};
export type Person<K> = { key: K; name: string; last: string; born: string | null };
export type FinalRow<K> = { season: number; key: K | null; place: number | null; points: number | null };
/** One driver, or the constructors one team of the save stands for, up to the career. */
export type RealLife = { name: string; seasons: RealTuple[]; /** Constructor of a driver in each of them. */ teams?: string[]; /** Engine of a constructor, by season. */ engines?: Record<number, string>; /** Every race of a season as letters (`readLetters`). */ letters: Record<number, string>; firsts: Partial<Record<Marked, Moment>>; lasts: Partial<Record<Marked, Moment>> };
export type RealHistory<K> = { /** Seasons that are the real ones. */ years: number[]; /** Names of the races of those seasons. */ calendar: Record<number, string[]>; drivers: [K, RealLife][]; teams: [K, RealLife][]; /** Two entries of the save for one person, the one that is known by name only first. */ same: [K, K][] };

/** The game begins in 2024: an older season without a table in the save cannot have been played. */
const GAME = 2024;
const ORDER: Marked[] = ["starts", "wins", "podiums", "poles", "points"];
export const plain = (s: string) => s.normalize("NFD").replace(/[^a-zA-Z]/g, "").toLowerCase();
/** The reference tells fathers from sons, the game does not. */
const fullName = (s: string) => plain(s.replace(/\s+(Jr|Sr)\.?$/, ""));
const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/** The person of the reference with this birthday and family name; a birthday typed wrongly is forgiven when the full name fits. */
export function matchDriver(ref: Reference, p: { name: string; last: string; born: string | null }): string | null {
  const last = plain(p.last);
  const full = fullName(p.name);
  const hits = Object.entries(ref.drivers).filter(([, d]) => {
    const [name, theirs, born] = [fullName(d[0] as string), plain(d[1] as string), d[2] as string];
    if (p.born == null) return name === full;
    return (p.born === born && last.length > 1 && (theirs.startsWith(last) || last.startsWith(theirs))) || (name === full && days(p.born, born) < 400);
  });
  return hits.length === 1 ? hits[0][0] : null;
}

/** A real race of a season: null where nobody started, a place of null when not classified. */
export type RealRace = { round: number; place: number | null; scored: boolean } | null;
export const readLetters = (s: string): RealRace[] =>
  [...s].map((ch, i) => (ch === "." ? null : ch === "x" ? { round: i + 1, place: null, scored: false } : { round: i + 1, place: ch.toUpperCase().charCodeAt(0) - 64, scored: ch < "a" }));
/** Two constructors of one season under one name: the better car of each race. */
const better = (a: string, b: string) => [...a].map((ch, i) => { const [p, q] = [readLetters(ch)[0], readLetters(b[i])[0]]; return !p ? b[i] : !q ? ch : (q.place ?? 99) < (p.place ?? 99) ? b[i] : ch; }).join("");

function lifeOf(ref: Reference, name: string, list: RealTuple[], letters: Record<number, string>): RealLife {
  const seasons = [...list].sort((a, b) => a[0]! - b[0]!);
  const ends = (from: 0 | 1) => Object.fromEntries(ORDER.flatMap((k, i) => {
    const at = seasons.map((s) => s[9 + 2 * i + from]!).filter((n) => n >= 0);
    if (!at.length) return [];
    const [date, race] = ref.races[from ? Math.max(...at) : Math.min(...at)] as [string, string];
    return [[k, { year: Number(date.slice(0, 4)), date, race }]];
  }));
  // A title is given the day of the last race of its season: the day it was decided is not in the tables.
  const crowned = seasons.filter((s) => s[8]).map((s): Moment => { const [date, race] = ref.races[s[10]!] as [string, string]; return { year: s[0]!, date, race }; });
  const title = (m: Moment | undefined) => (m ? { titles: m } : {});
  return { name, letters, seasons: seasons.map((s) => s.slice(0, 9)), firsts: { ...ends(0), ...title(crowned[0]) }, lasts: { ...ends(1), ...title(crowned.at(-1)) } };
}

/** Matches the people and the final tables of a save with the reference. `began`: first season of the career. */
export function realHistory<K>(ref: Reference, people: Person<K>[], drivers: FinalRow<K>[], teams: FinalRow<K>[], began: number): RealHistory<K> {
  const known = new Map(people.flatMap((p) => { const id = matchDriver(ref, p); return id ? [[p.key, id] as const] : []; }));
  // Old tables name some people whom the save also holds with a birthday: one person, listed twice. Two with a birthday cannot be one, so neither is taken.
  const same: [K, K][] = [];
  const born = new Set(people.flatMap((p) => (p.born == null ? [] : [p.key])));
  for (const [, l] of Map.groupBy(known, ([, id]) => id)) {
    if (l.length < 2) continue;
    const [dated, named] = [l.filter(([k]) => born.has(k)), l.filter(([k]) => !born.has(k))];
    if (dated.length === 1) same.push(...named.map(([k]): [K, K] => [k, dated[0][0]]));
    else for (const [k] of l) known.delete(k);
  }
  const tuples = (id: string, of: "drivers" | "teams") => ref[of][id].at(-1) as RealTuple[];
  const tables = Map.groupBy(drivers, (r) => r.season);
  const first = Math.min(GAME, ...tables.keys());
  const real = (y: number) => {
    if (y >= began || y > ref.until) return false;
    if (!tables.has(y)) return known.size > 0 && y < first;
    const rows = tables.get(y)!.filter((r) => r.key != null && known.has(r.key));
    const same = rows.filter((r) => { const t = tuples(known.get(r.key!)!, "drivers").find((s) => s[0] === y); return t ? t[7] === r.place || Math.abs((t[6] ?? 0) - (r.points ?? 0)) <= 1 : !r.points; });
    return rows.length > 2 && same.length / rows.length >= 2 / 3;
  };
  const years: number[] = [];
  for (let y = 1950; y < Math.min(began, ref.until + 1); y++) if (real(y)) years.push(y);
  const ok = new Set(years);
  const lettersOf = (id: string, of: "drivers" | "teams") => tuples(id, of).flatMap((s, i) => (ok.has(s[0]!) ? [[s[0]!, (ref[of][id].at(-2) as string[])[i]] as const] : []));
  const part = (id: string, of: "drivers" | "teams") => tuples(id, of).filter((s) => ok.has(s[0]!));

  // A constructor changes its name and the save does not follow, so it is recognised by its place and points in the final tables.
  const stood = new Map<K, Set<string>>();
  for (const r of teams) {
    if (r.key == null || !ok.has(r.season)) continue;
    const id = Object.keys(ref.teams).find((t) => tuples(t, "teams").some((s) => s[0] === r.season && s[7] === r.place && Math.abs((s[6] ?? 0) - (r.points ?? 0)) <= 2));
    if (id) stood.set(r.key, new Set([...(ref.before?.[id] ?? []), ...(stood.get(r.key) ?? []), id]));
  }
  const twin = new Set(same.map(([k]) => k));
  return {
    years, same, calendar: Object.fromEntries(years.flatMap((y) => (ref.calendar[y] ? [[y, ref.calendar[y]]] : []))),
    drivers: [...known].filter(([k]) => !twin.has(k)).map(([k, id]) => [k, { ...lifeOf(ref, ref.drivers[id][0] as string, part(id, "drivers"), Object.fromEntries(lettersOf(id, "drivers"))), teams: (ref.drivers[id][3] as string[]).filter((_, i) => ok.has(tuples(id, "drivers")[i][0]!)) }]),
    teams: [...stood].map(([k, ids]) => [k, { ...lifeOf(ref, [...ids].map((t) => ref.teams[t][0]).join(", "), [...ids].flatMap((t) => part(t, "teams")), [...ids].flatMap((t) => lettersOf(t, "teams")).reduce<Record<number, string>>((o, [y, l]) => ({ ...o, [y]: o[y] ? better(o[y], l) : l }), {})), engines: Object.fromEntries([...ids].flatMap((t) => tuples(t, "teams").map((s, i) => [s[0]!, (ref.teams[t][1] as string[])[i]] as const).filter(([y]) => ok.has(y)))) }]),
  };
}

const season = (t: RealTuple, team?: string, engine?: string): EarlierSeason => ({ season: t[0]!, starts: t[1], wins: t[2], podiums: t[3], poles: t[4], fastestLaps: t[5], points: t[6] ?? 0, place: t[7], titles: t[8], real: true, ...(team ? { team } : {}), ...(engine ? { engine } : {}) });

/**
 * The past of one entrant with the real results in place of what the save says about the same seasons. Seasons that are not
 * the real ones keep the data of the save. `since`: first season the save holds one by one; what is older counts only when
 * everything is asked for.
 */
export function withReal(own: Earlier | undefined, life: RealLife | undefined, years: ReadonlySet<number>, since: number, began: number): Earlier | undefined {
  if (!life) return own;
  const kept = (own?.seasons ?? []).filter((s) => !years.has(s.season));
  const seasons = [...life.seasons.map((t, i) => season(t, life.teams?.[i], life.engines?.[t[0]!])), ...kept].sort((a, b) => a.season - b.season).map((s): EarlierSeason => (s.season < since ? { ...s, old: true } : s));
  // Seasons between the real ones and the career about which nothing is known.
  const last = Math.max(0, ...years);
  const gap = Array.from({ length: Math.max(0, began - last - 1) }, (_, i) => last + 1 + i).filter((y) => !kept.some((s) => s.season === y));
  const later = (k: Marked) => gap.length > 0 || kept.some((s) => s.season > (life.lasts[k]?.year ?? 0) && s[k] !== 0);
  // The save counts more than was found: something of this life is missing here, so its own total stays as the lower limit.
  const more = COUNTS.some((k) => (own?.total?.[k] ?? 0) > seasons.reduce((a, s) => a + (s[k] ?? 0), 0) + 1);
  return {
    seasons, total: more ? own!.total : null, real: life.name, ...(gap.length ? { gap } : {}), firsts: life.firsts,
    lasts: Object.fromEntries(Object.entries(life.lasts).filter(([k]) => !later(k as Marked))),
  };
}
