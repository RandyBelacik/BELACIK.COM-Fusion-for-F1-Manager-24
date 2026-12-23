/**
 * The field of one thing: the ring of the reactor, with one loop per main race. Pages carry it in their head, so a driver,
 * a constructor, a race and a season each have a shape of their own, drawn from stored results only.
 */
export type Loop = {
  key: string;
  /** Place around the ring, 0 to 1, clockwise from the front. */
  at: number;
  /** 0 to 1, width of the loop. */
  size: number;
  color: string | null;
  title: string;
  /** Not classified: drawn as a broken line at the smallest size. */
  out: boolean;
  /** Stands in front: the season in view, the winner. */
  strong: boolean;
};

export const SMALLEST = 0.16;
/** First place fills the ring, last place is about a quarter of it; in between the steps are larger at the top. */
export const loopSize = (place: number | null, field: number): number => (place == null ? SMALLEST : 0.24 + 0.76 * (1 - (Math.min(place, field) - 1) / Math.max(1, field - 1)) ** 1.35);

type Result = { raceId: number; seasonId: number; round: number; session: string; driverId: number; teamId: number; finishPosition: number | null; gridPosition: number | null; status: string };
const said = (r: Result) => (r.finishPosition != null ? `P${r.finishPosition}` : r.status === "dns" ? "did not start" : r.status === "dsq" ? "disqualified" : "retired");

/** Every main race of a career is a place on the ring, so races somebody did not drive stay a gap. */
export function careerLoops(results: readonly Result[], mine: (r: Result) => boolean, years: ReadonlyMap<number, number>, inView: number | null, color: (teamId: number) => string | null): Loop[] {
  const main = results.filter((r) => r.session === "race");
  const order = [...new Map(main.map((r) => [r.raceId, r])).values()].sort((a, b) => (years.get(a.seasonId) ?? 0) - (years.get(b.seasonId) ?? 0) || a.round - b.round).map((r) => r.raceId);
  const last = new Map<number, number>();
  for (const r of main) last.set(r.raceId, Math.max(last.get(r.raceId) ?? 0, r.finishPosition ?? 0));
  return main.filter(mine).map((r) => ({
    key: `${r.raceId}-${r.driverId}`,
    at: (order.indexOf(r.raceId) + 0.5) / order.length,
    size: loopSize(r.finishPosition, last.get(r.raceId)!),
    color: color(r.teamId),
    title: `${years.get(r.seasonId) ?? ""} R${r.round}: ${said(r)}`,
    out: r.finishPosition == null,
    strong: inView == null || r.seasonId === inView,
  }));
}

/** One race: around the ring the starting grid, the size is the finish. A race in which nobody moved is an even spiral. */
export function raceLoops(results: readonly { key: number; name: string; color: string | null; grid: number | null; place: number | null }[]): Loop[] {
  const n = Math.max(0, ...results.map((r) => r.place ?? 0));
  // Without a stored grid place (a start from the pit lane) a car stands behind the others.
  const order = [...results].sort((a, b) => (a.grid || 99) - (b.grid || 99) || (a.place ?? 99) - (b.place ?? 99));
  return order.map((r, i) => ({ key: String(r.key), at: (i + 0.5) / order.length, size: loopSize(r.place, n), color: r.color, title: `${r.name}: ${r.grid ? `from P${r.grid}` : "no grid place"}, ${r.place != null ? `P${r.place}` : "not classified"}`, out: r.place == null, strong: r.place != null && r.place <= 3 }));
}

/** One season: a place on the ring per round of the calendar, with a loop for each car on the podium. */
export function seasonLoops(results: readonly Result[], rounds: readonly number[], name: (driverId: number) => string, color: (teamId: number) => string | null): Loop[] {
  return results.filter((r) => r.session === "race" && r.finishPosition != null && r.finishPosition <= 3).map((r) => ({ key: `${r.raceId}-${r.driverId}`, at: (rounds.indexOf(r.round) + 0.5) / rounds.length, size: [1, 0.78, 0.58][r.finishPosition! - 1], color: color(r.teamId), title: `R${r.round}: ${name(r.driverId)}, P${r.finishPosition}`, out: false, strong: r.finishPosition === 1 }));
}
