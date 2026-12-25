import { pointStream } from "@/lib/analytics";
import type { ResultFact } from "@/lib/analytics";
import type { StreamLine, StreamRace } from "./point-stream";

/** The bands of `PointStream`: the ones with the most points by name, everybody else together. */
export function streamOf(results: readonly ResultFact[], by: "teamId" | "driverId", who: ReadonlyMap<number, { name: string; color: string | null }>, years: ReadonlyMap<number, number>, page: string, most: number): { lines: StreamLine[]; races: StreamRace[]; rest: number } | null {
  const { lines, races } = pointStream(results, by);
  if (races.length < 3) return null;
  const named = lines.slice(0, lines.length > most + 1 ? most : lines.length);
  const rest = lines.slice(named.length);
  return {
    races: races.map((r) => ({ year: years.get(r.seasonId) ?? 0, round: r.round, href: `/races/${r.raceId}` })),
    lines: [
      ...named.map((l) => ({ id: l.id, name: who.get(l.id)?.name ?? "—", href: `${page}/${l.id}`, color: who.get(l.id)?.color ?? null, share: l.share })),
      ...(rest.length ? [{ id: -1, name: "Everyone else", href: null, color: null, share: races.map((_, i) => rest.reduce((a, l) => a + l.share[i], 0)) }] : []),
    ],
    rest: rest.length,
  };
}
