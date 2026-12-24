import { finished, results, standings } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import { seasonsRun, yearOf } from "@/lib/core/screens/base";

/** A race of a card: finishing places of its cars, best first (0: not classified), and the points of the weekend, sprint included. */
export type CardRace = { places: number[]; points: number };
export type CardSeason = { year: number; /** Place in the final or present table. */ place: number | null; done: boolean; rounds: number; /** How many races of the card belong to it. */ races: number };
/**
 * What a person shares of a career: one constructor or driver, race by race, and nothing else of the save. It travels in a link or inside
 * a picture and is never stored by Fusion. Whoever receives it cannot know whether it is true, and neither can Fusion.
 */
export type ShareCard = {
  /** Name of the career. */
  career: string;
  /** The constructor or driver the card is about. */
  name: string;
  kind: "team" | "driver";
  color: string | null;
  demo: boolean;
  asOf: string | null;
  /** Records in the Core of the career. */
  records: number;
  seasons: CardSeason[];
  /** Main races it started, in order. */
  races: CardRace[];
};

export type CardStats = {
  races: number;
  wins: number;
  podiums: number;
  points: number;
  perRace: number | null;
  /** Best classified finish and how often. */
  best: number | null;
  bestTimes: number;
  /** Which race of the career brought the first win, podium and points; null while there was none. */
  firstWin: number | null;
  firstPodium: number | null;
  firstPoints: number | null;
  /** Longest run of races in the points. */
  streak: number;
  /** Seasons that are over and were won, and the best place in any table. Of whole seasons only. */
  titles: number;
  bestSeason: CardSeason | null;
};

const round = (n: number) => Math.round(n * 100) / 100;

/** The card of a constructor or driver; without one, of the own constructor, else of whoever leads the newest season. Null before the first race. */
export function cardOf(c: Core, node?: number): ShareCard | null {
  const run = seasonsRun(c);
  if (!run.length) return null;
  const own = node ?? c.career.playerTeam ?? standings(c, run.at(-1)!, "team")[0]?.key;
  if (own == null || own < 0) return null;
  const kind = c.nodes[own].k === "driver" ? "driver" : "team";
  const mine = results(c).filter((r) => (kind === "driver" ? r.driverId : r.teamId) === own);
  const seasons: CardSeason[] = [];
  const races: CardRace[] = [];
  let color: string | null = null;
  for (const s of run) {
    const rows = mine.filter((r) => r.seasonId === s);
    const weekends = [...Map.groupBy(rows, (r) => r.raceId).values()].filter((w) => w.some((r) => r.session === "race" && r.status !== "dns")).sort((a, b) => a[0].day - b[0].day);
    if (!weekends.length) continue;
    for (const w of weekends) {
      const main = w.filter((r) => r.session === "race" && r.status !== "dns");
      races.push({ places: main.map((r) => r.finishPosition ?? 0).sort((a, b) => (a || 99) - (b || 99)).slice(0, 2), points: round(w.reduce((n, r) => n + r.points, 0)) });
    }
    color = c.nodes[kind === "driver" ? rows.at(-1)!.teamId : own].c ?? color;
    const at = standings(c, s, kind).findIndex((x) => x.key === own);
    seasons.push({ year: Number(yearOf(c, s)), place: at < 0 ? null : at + 1, done: finished(c, s), rounds: c.below[s].filter((n) => c.nodes[n].k === "race").length, races: weekends.length });
  }
  if (!races.length) return null;
  return { career: clean(c.career.name), name: clean(c.nodes[own].n), kind, color: hex(color), demo: c.career.demo, asOf: c.career.asOf, records: c.total, seasons, races };
}

/** The figures of a card, all of it or its first `n` races, so that a short career can be set against a long one. */
export function statsOf(card: ShareCard, n = card.races.length): CardStats {
  const list = card.races.slice(0, n);
  const classified = list.flatMap((r) => r.places.filter((p) => p > 0));
  const best = classified.length ? Math.min(...classified) : null;
  const points = round(list.reduce((a, r) => a + r.points, 0));
  const first = (ok: (r: CardRace) => boolean) => { const i = list.findIndex(ok); return i < 0 ? null : i + 1; };
  let [streak, now] = [0, 0];
  for (const r of list) { now = r.points > 0 ? now + 1 : 0; streak = Math.max(streak, now); }
  // Only seasons that lie inside the races counted.
  let seen = 0;
  const seasons = card.seasons.filter((s) => (seen += s.races) <= list.length && s.done && s.place != null);
  return {
    races: list.length, points, streak, best,
    wins: list.filter((r) => r.places[0] === 1).length,
    podiums: classified.filter((p) => p <= 3).length,
    perRace: list.length ? round(points / list.length) : null,
    bestTimes: classified.filter((p) => p === best).length,
    firstWin: first((r) => r.places[0] === 1),
    firstPodium: first((r) => r.places.some((p) => p > 0 && p <= 3)),
    firstPoints: first((r) => r.points > 0),
    titles: seasons.filter((s) => s.place === 1).length,
    bestSeason: seasons.toSorted((a, b) => a.place! - b.place!)[0] ?? null,
  };
}

/** "2026 to 2028" */
export const yearsOf = (card: ShareCard) => { const [a, b] = [card.seasons[0].year, card.seasons.at(-1)!.year]; return a === b ? String(a) : `${a} to ${b}`; };

const LIMIT = { code: 24_000, text: 160_000, name: 60, races: 3000, seasons: 80 };
/** Text of somebody else: no control or direction signs, one line, not endless. */
const clean = (s: string) => s.replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/gu, "").replace(/\s+/g, " ").trim().slice(0, LIMIT.name);
const hex = (s: unknown) => (typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : null);

const VERSION = 1;
/** As short lists, so that a link stays short enough for a chat. */
const flat = (c: ShareCard) => [
  VERSION, c.career, c.name, c.kind === "driver" ? 1 : 0, c.color ?? 0, c.demo ? 1 : 0, c.asOf ?? 0, c.records,
  c.seasons.map((s) => [s.year, s.place ?? 0, s.done ? 1 : 0, s.rounds, s.races]),
  c.races.map((r) => r.places[0] ?? 0), c.races.map((r) => r.places[1] ?? -1), c.races.map((r) => r.points),
];

const whole = (x: unknown, lo: number, hi: number): x is number => Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
/** Reads what somebody sent. Anything that is not exactly a card is refused as a whole. */
export function readCard(raw: unknown): ShareCard | null {
  if (!Array.isArray(raw) || raw.length !== 12 || raw[0] !== VERSION) return null;
  const [, career, name, kind, color, demo, asOf, records, seasons, first, second, points] = raw as unknown[];
  if (typeof career !== "string" || typeof name !== "string" || !clean(name)) return null;
  if (!whole(kind, 0, 1) || !whole(demo, 0, 1) || !whole(records, 0, 1e8) || !(asOf === 0 || (typeof asOf === "string" && /^\d{4}-\d{2}-\d{2}$/.test(asOf)))) return null;
  if (![seasons, first, second, points].every(Array.isArray)) return null;
  const [S, A, B, P] = [seasons, first, second, points] as unknown[][];
  if (!S.length || S.length > LIMIT.seasons || !A.length || A.length > LIMIT.races || B.length !== A.length || P.length !== A.length) return null;
  if (!S.every((s) => Array.isArray(s) && s.length === 5 && whole(s[0], 1900, 2200) && whole(s[1], 0, 200) && whole(s[2], 0, 1) && whole(s[3], 1, 100) && whole(s[4], 1, 100))) return null;
  if (!A.every((x) => whole(x, 0, 99)) || !B.every((x) => whole(x, -1, 99)) || !P.every((x) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 500)) return null;
  const years = (S as number[][]).map(([year, place, done, rounds, races]) => ({ year, place: place || null, done: done === 1, rounds, races }));
  if (years.reduce((n, s) => n + s.races, 0) !== A.length || years.some((s, i) => i > 0 && s.year <= years[i - 1].year)) return null;
  return {
    career: clean(career), name: clean(name), kind: kind ? "driver" : "team", color: hex(color), demo: demo === 1, asOf: asOf || null, records, seasons: years,
    races: (A as number[]).map((a, i) => ({ places: (B as number[])[i] < 0 ? [a] : [a, (B as number[])[i]], points: round((P as number[])[i]) })),
  };
}

/** Bytes through a stream, with an end: a few bytes can unpack to gigabytes. */
async function through(bytes: Uint8Array<ArrayBuffer>, by: GenericTransformStream, most: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = (new Blob([bytes]).stream().pipeThrough(by) as ReadableStream<Uint8Array>).getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((n += value.length) > most) { await reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** A card as text for the end of a link. */
export async function pack(card: ShareCard): Promise<string> {
  const bytes = (await through(new TextEncoder().encode(JSON.stringify(flat(card))), new CompressionStream("deflate-raw"), LIMIT.text))!;
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
/** Null when it is not a card: cut off on its way, changed, or something else. */
export async function unpack(code: string): Promise<ShareCard | null> {
  const text = code.trim();
  if (!/^[\w-]+$/.test(text) || text.length > LIMIT.code) return null;
  try {
    const bytes = Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (x) => x.charCodeAt(0));
    const plain = await through(bytes, new DecompressionStream("deflate-raw"), LIMIT.text);
    return plain && readCard(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plain)));
  } catch { return null; }
}
/** The code inside what somebody pasted: a whole link, or the code alone. */
export const codeIn = (pasted: string) => { const s = pasted.trim(); const i = s.lastIndexOf("#"); return (i < 0 ? s : s.slice(i + 1)).split(/\s/)[0]; };
export const linkOf = (origin: string, code: string) => `${origin}/share#${code}`;
