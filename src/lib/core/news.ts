import { nextMark, type MarkKind } from "@/lib/analytics/records";
import { kindOf } from "./earlier";
import { results, standings } from "./facts";
import type { Core } from "./model";
import { colour, placeText, seasonsRun, sum, teamOf, until, yearOf } from "./screens/base";
import { reached, reachedText } from "./screens/life";

/** Marks ahead of somebody, the nearest first: by the share of the mark that is still missing. A first is no mark that is near. */
export function marksAhead(c: Core, i: number, day = Infinity) {
  const got = reached(c, i, day);
  return got.kinds
    .flatMap((k) => { const n = nextMark(k, got.now[k]); return n && got.now[k] > 0 ? [{ who: i, kind: k as MarkKind, now: got.now[k], ...n, text: reachedText({ kind: k, n: n.mark }, got.within) }] : []; })
    .sort((a, b) => a.missing / a.mark - b.missing / b.mark);
}

export type News = {
  node: number; name: string; team: string | null; color: string | null; year: string;
  /** Place and points in the newest season they ran in, and what the last weekend added. */
  place: number | null; points: number; gained: number;
  /** Finishes of the last main races, oldest first; with two cars the better one. */
  last: { race: number; text: string }[];
  next: ReturnType<typeof marksAhead>[number] | null;
};
/** What is new about a driver or a constructor. Null without a race in the career. */
export function newsOf(c: Core, i: number, day = Infinity): News | null {
  const team = kindOf(c, i) === "team";
  const own = until(results(c), day).filter((r) => (team ? r.teamId : r.driverId) === i);
  const season = seasonsRun(c).filter((s) => own.some((r) => r.seasonId === s)).at(-1);
  if (season == null) return null;
  const main = [...Map.groupBy(own.filter((r) => r.session === "race"), (r) => r.raceId)].slice(-5);
  const row = standings(c, season, team ? "team" : "driver", day).find((r) => r.key === i);
  const weekend = own.at(-1)!.raceId;
  return {
    node: i, name: c.nodes[i].n, team: team ? null : (c.nodes[teamOf(c, i, season)]?.n ?? null), color: colour(c, i, season), year: yearOf(c, season),
    place: row?.position ?? null, points: row?.points ?? 0, gained: sum(own.filter((r) => r.raceId === weekend).map((r) => r.points)),
    last: main.map(([race, l]) => ({ race, text: placeText([...l].sort((a, b) => (a.finishPosition ?? 99) - (b.finishPosition ?? 99))[0]) })),
    next: marksAhead(c, i, day)[0] ?? null,
  };
}
