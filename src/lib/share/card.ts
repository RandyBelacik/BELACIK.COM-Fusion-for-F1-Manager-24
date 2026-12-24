import { finished, results, standings } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import { seasonsRun, yearOf } from "@/lib/core/screens/base";
import { clean, hex, round, type CardRace, type CardSeason, type ShareCard } from "./code";

/** What can be done with a card once it is made needs no career, and stands in `code.ts`: whoever is sent one loads only that. */
export { codeIn, linkOf, pack, readCard, statsOf, unpack, yearsOf, type CardRace, type CardSeason, type CardStats, type ShareCard } from "./code";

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
