import { classified } from "@/lib/analytics/patterns";
import { results, standings } from "./facts";
import type { Core, RecordRef } from "./model";
import { shortOf } from "./run";
import { ARRIVES, entrance, toneOf, type Entry } from "./score";
import type { Scene } from "./story";

/** The championship of the constructors as one picture: the points of every one of them after every round that has been run. */
export type Field = {
  /** The rounds in their order, each with the result the leader of the table took its points with. */
  rounds: { round: number; label: string; ref: RecordRef | null }[];
  /** In the order of the table. `points[i]` after round `i`, sprints included; `won[i]`: whether it won the race of that round. */
  sides: { node: number; short: string; points: number[]; won: boolean[] }[];
};
const tidy = (x: number) => Math.round(x * 10) / 10;

export function fieldOf(c: Core, season: number): Field | null {
  const list = results(c).filter((r) => r.seasonId === season);
  const held = [...Map.groupBy(list, (r) => r.round)].sort((a, b) => a[0] - b[0]);
  const table = standings(c, season, "team");
  if (held.length < 2 || table.length < 2) return null;
  const sides = table.map(({ key }) => {
    let sum = 0;
    return {
      node: key, short: shortOf(c, key),
      points: held.map(([, l]) => (sum = tidy(sum + l.reduce((n, r) => n + (r.teamId === key ? r.points : 0), 0)))),
      won: held.map(([, l]) => l.some((r) => r.teamId === key && r.session === "race" && classified(r) && r.finishPosition === 1)),
    };
  });
  return {
    sides,
    rounds: held.map(([round, l]) => {
      const own = l.filter((r) => r.teamId === table[0].key).sort((a, b) => b.points - a.points || (a.finishPosition ?? 99) - (b.finishPosition ?? 99));
      return { round, label: c.nodes[(l.find((r) => r.session === "race") ?? l[0]).raceId].n, ref: own[0]?.ref ?? null };
    }),
  };
}

/** Seconds the field needs from its first round to its last: slow enough to follow, and never a wait. */
export const fieldTakes = (f: Field) => Math.min(10, Math.max(4.5, f.rounds.length * 0.42));
/** The second at which so many rounds are in, and the rounds that are in at a second. */
export const fieldSecond = (f: Field, rounds: number) => ARRIVES + (rounds / f.rounds.length) * fieldTakes(f);
export const fieldRound = (f: Field, s: number) => Math.min(f.rounds.length, Math.max(0, ((s - ARRIVES) / fieldTakes(f)) * f.rounds.length));
/** The points of a side between two rounds. */
export function fieldPoints(points: readonly number[], u: number): number {
  const i = Math.floor(u);
  const at = (k: number) => (k <= 0 ? 0 : points[Math.min(points.length, k) - 1]);
  return at(i) + (at(i + 1) - at(i)) * (u - i);
}
/** A tone for every round: the more points the winner of the table took in it, the higher. */
function heard(f: Field): Entry[] {
  const { points, won } = f.sides[0];
  const got = points.map((x, i) => x - (points[i - 1] ?? 0));
  const most = Math.max(1, ...got);
  return f.rounds.map(({ ref }, i) => ({ ref, at: fieldSecond(f, i + 1), note: { hz: toneOf(got[i] / most), side: (i / Math.max(1, got.length - 1) - 0.5) * 1.2, won: won[i] } }));
}
/** What of a scene comes on at which second: the picture and the sound both go by this list. */
export const entriesOf = (c: Core, s: Scene): Entry[] => (s.field ? heard(s.field) : entrance(c, s.refs, s.listen));
