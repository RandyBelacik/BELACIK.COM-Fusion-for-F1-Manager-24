import { classified } from "@/lib/analytics/patterns";
import { circuitOf, finished, once, results, standings, type CoreResult } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import { brief, colour, racesOf, seasonsRun, yearOf } from "@/lib/core/screens/base";
import { trunk } from "@/lib/core/versus";

/** A race of a sun: where it stands on the way round, and what every scorer brought home from the weekend. */
export type SunRace = { name: string; href: string | null; winner: string | null; at: number; rays: { points: number; color: string | null }[] };
export type Sun = { label: string; note: string | null; under: string | null; races: SunRace[]; /** Places on the way round, races to come included. */ of: number };
export type SunData = { suns: [Sun | null, Sun | null]; /** What stands in a disc that is still empty. */ empty?: string; /** Two races that belong together, by their place in the lists. Hot ones went the same way. */ links: { a: number; b: number; hot: boolean; color: string | null }[] };

const byRace = (c: Core) => once(c, "sun races", () => Map.groupBy(results(c), (r) => r.raceId));
const winnerOf = (l: CoreResult[]) => l.find((r) => r.session === "race" && classified(r) && r.finishPosition === 1) ?? null;

function raceOf(c: Core, race: number, at: number): SunRace {
  const list = byRace(c).get(race) ?? [];
  const won = winnerOf(list);
  const rays = [...Map.groupBy(list, (r) => r.driverId).values()].map((l) => ({ points: l.reduce((n, r) => n + r.points, 0), color: c.nodes[l[0].teamId]?.c ?? null })).filter((r) => r.points > 0).sort((x, y) => y.points - x.points);
  return { name: c.nodes[race].n, href: c.nodes[race].href ?? null, winner: won ? c.nodes[won.driverId].n : null, at, rays };
}

function sunOf(c: Core, s: number): { sun: Sun; ids: number[] } {
  const ran = byRace(c);
  const all = racesOf(c, s);
  const ids = all.filter((r) => ran.has(r));
  const top = standings(c, s)[0];
  return { ids, sun: { label: yearOf(c, s), note: top ? brief(c, top.key) : null, under: finished(c, s) ? "champion" : "leads", of: Math.max(all.length, ids.length), races: ids.map((r) => raceOf(c, r, all.indexOf(r))) } };
}

/** The only season of a career, and the place of the next one. */
export function firstSun(c: Core, s: number): SunData {
  const label = yearOf(c, s);
  return { suns: [sunOf(c, s).sun, null], empty: /^\d{4}$/.test(label) ? String(+label + 1) : "", links: [] };
}

/** Two seasons of one career. A thread joins the two races at one circuit, and is hot where the same driver won again. */
export function seasonSuns(c: Core, a: number, b: number): SunData {
  const ran = byRace(c);
  const [x, y] = [sunOf(c, a), sunOf(c, b)];
  const links = x.ids.flatMap((r, i) => {
    const j = y.ids.findIndex((q) => circuitOf(c, q) >= 0 && circuitOf(c, q) === circuitOf(c, r));
    if (j < 0) return [];
    const [p, q] = [winnerOf(ran.get(r)!), winnerOf(ran.get(y.ids[j])!)];
    return [{ a: i, b: j, hot: !!p && p.driverId === q?.driverId, color: q ? colour(c, q.driverId, b) : null }];
  });
  return { suns: [x.sun, y.sun], links };
}

/** Two careers, or one while the other is still to be chosen. A thread joins the same race in both, and is hot where it ended differently. */
export function saveSuns(a: { core: Core; label: string } | undefined, b: { core: Core; label: string } | undefined): SunData {
  const list = (c: Core) => seasonsRun(c).flatMap((s) => racesOf(c, s)).filter((r) => byRace(c).has(r));
  const [ia, ib] = [a ? list(a.core) : [], b ? list(b.core) : []];
  const of = Math.max(ia.length, ib.length, 1);
  const sun = (s: { core: Core; label: string } | undefined, ids: number[], letter: string): Sun | null => {
    if (!s) return null;
    const run = seasonsRun(s.core);
    const [first, last] = [run[0], run.at(-1)].map((x) => (x == null ? "" : yearOf(s.core, x)));
    return { label: letter, note: first === last ? first : `${first} to ${last}`, under: `${ids.length} ${ids.length === 1 ? "race" : "races"}`, of, races: ids.map((r, i) => raceOf(s.core, r, i)) };
  };
  const t = a && b ? trunk(a.core, b.core) : null;
  return {
    suns: [sun(a, ia, "A"), sun(b, ib, "B")],
    links: t ? t.common.map((r) => { const w = winnerOf(byRace(b!.core).get(r.b) ?? []); return { a: ia.indexOf(r.a), b: ib.indexOf(r.b), hot: !r.same, color: w ? (b!.core.nodes[w.teamId]?.c ?? null) : null }; }).filter((l) => l.a >= 0 && l.b >= 0) : [],
  };
}
