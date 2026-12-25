import { nowAt, weekendOf, type CoreResult } from "./facts";
import type { FormationId, Layout } from "./layout";
import { col, day, isoDay, ofKind, recordDay, type Core } from "./model";
import { placer } from "./placer";

/**
 * Fills shapes that are written down as a few formulas: `of` says which values of a result a shape uses, `put` where these values stand,
 * the others where everything else of the career has its place. Between two races the values glide, not the place, so that a line stays on
 * the form it belongs to.
 */
export type V3 = [number, number, number];
export type ToFill = Pick<Layout, "count" | "nodeCount" | "positions" | "time" | "team" | "first" | "threads"> & { /** The places are known already: only what they are read against is worked out. */ filled?: boolean };
export type FilledShape = {
  of: (r: CoreResult) => number[];
  /** The first value of `of` moves evenly between two races, the others start and end softly. */
  put: (v: number[]) => V3;
  /** Something with a date and a constructor (-1: none), not a result. */
  dated: (t: number, slot: number, deep: number, n1: number, n2: number, n3: number) => V3;
  /** The present state. */
  state: (slot: number, n1: number, n2: number, n3: number) => V3;
  /** Before the career: moment, place and a random number, 0 to 1. */
  old: (u: number, q: number, n: number) => V3;
  /** A date, and how far outside it is written. */
  mark: (t: number, out: number) => V3;
  team: (slot: number) => V3;
  edge: (u: number, n: number) => V3;
};

export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
export const ease = (u: number) => u * u * (3 - 2 * u);
/** A place in the field as 0 (the win) to 1 (the 22nd), a little more without a place. */
export const low = (p: number | null) => (p != null ? Math.min(1, (p - 1) / 21) : 1.07);

/** Finds the race weekend nearest to a moment. */
export function weekendsOf(byRace: Map<number, CoreResult[]>, share: (d: number) => number) {
  const list = [...byRace].map(([race, own]) => ({ race, t: share(own[0].day), season: own[0].seasonId })).sort((a, b) => a.t - b.t);
  return (t: number): (typeof list)[number] | undefined => {
    let [a, b] = [0, list.length - 1];
    while (b - a > 1) { const x = (a + b) >> 1; if (list[x].t <= t) a = x; else b = x; }
    return list[b] && Math.abs(list[b].t - t) < Math.abs(list[a].t - t) ? list[b] : list[a];
  };
}

export function fill<Id extends FormationId>(c: Core, l: ToFill, noise: (n: number) => number, { ids, shapes, list, share, slot, low, thing, row: ownRow, field }: {
  ids: readonly Id[]; shapes: Record<Id, FilledShape>; list: CoreResult[]; share: (d: number) => number; slot: Map<number, number>; low: (p: number | null) => number;
  /** A place of its own for a driver who raced or a circuit. */
  thing?: (id: Id, i: number, kind: "racer" | "circuit") => V3 | null;
  /** A place of its own for a record that is not the result of a race: its set and row, the race it stands at, its constructor and its day. */
  row?: (id: Id, si: number, ri: number, r: CoreResult | undefined, own: number, day: number | null, n: V3) => V3 | null;
  /** A point on one of the nine lines of a constructor: which line, the piece it belongs to (when it begins and what was scored there, 0 to 1) and the end of it, and the same at the point itself. */
  field?: (id: Id, team: number, k: number, piece: { t: number; won: number; end: 0 | 1 }, here: { t: number; won: number }) => V3 | null;
}): void {
  const [lo] = c.span;
  const pasts = ofKind(c, "past");
  const put = placer<Id>(l.positions, ids);
  const draw = placer<Id>(l.threads.positions, ids);
  const measured = Object.fromEntries(ids.map((id) => [id, new Map<CoreResult, number[]>()])) as Record<Id, Map<CoreResult, number[]>>;
  /** What a shape reads from a result, read once. */
  const known = (id: Id, r: CoreResult) => measured[id].get(r) ?? measured[id].set(r, shapes[id].of(r)).get(r)!;
  const place = (id: Id, r: CoreResult): V3 => shapes[id].put(known(id, r));

  // --- Things ---------------------------------------------------------------------------------------------------------------
  const last = new Map<number, CoreResult>();
  for (const r of list) if ((last.get(r.driverId)?.day ?? -Infinity) <= r.day) last.set(r.driverId, r);
  const at = new Map<number, number>();
  for (const own of Map.groupBy(c.nodes.map((_, i) => i), (i) => c.nodes[i].k).values()) own.forEach((i, k) => at.set(i, (k + 0.5) / own.length));
  if (!l.filled) c.nodes.forEach((x, i) => {
    if (x.k === "table") return;
    const u = at.get(i)!;
    const [n1, n2, n3] = [noise(i + 3), noise(i + 5), noise(i + 9)];
    const t = x.t ? share(day(x.t)) : null;
    const own = l.team[i] >= 0 ? (slot.get(l.team[i]) ?? -1) : -1;
    const r = x.k === "driver" ? last.get(i) : undefined;
    for (const id of ids) {
      const s = shapes[id];
      let own_: V3 | null | undefined;
      put(id, i,
        x.k === "past" || x.k === "former" ? s.old(u, x.k === "past" ? 0 : 1.1, n1)
        : x.k === "season" ? s.mark(share(day(`${x.n.match(/\d{4}/)?.[0] ?? isoDay(lo).slice(0, 4)}-01-01`)), 0.16)
        : x.k === "race" && t != null ? s.mark(t, 0)
        : x.k === "team" ? s.team(slot.get(i) ?? 0)
        : r && (own_ = thing?.(id, i, "racer")) ? own_
        : r ? place(id, r).map((v, k) => v + (k === 1 ? 0.045 : 0)) as V3
        : x.k === "circuit" && (own_ = thing?.(id, i, "circuit")) ? own_
        : x.k === "circuit" || own < 0 ? s.edge(u, n1)
        // What has no date belongs to the present state.
        : t == null ? s.state(own, n1, ...nowAt(own, slot.size, 0, n2, n3))
        : s.dated(t, own, 2, n1, n2, n3));
    }
  });

  // --- Records ----------------------------------------------------------------------------------------------------------------
  const held = weekendOf(c);
  if (!l.filled) c.sets.forEach((s, si) => {
    if (s.family === "archive") {
      const [a, z] = [l.first[si] * 3, (l.first[si] + s.rows.length) * 3];
      for (const id of ids) {
        l.positions[id].set(l.positions.reactor.subarray(a, z), a);
        for (const x of ofKind(c, "table")) put(id, x, [...l.positions.reactor.subarray(x * 3, x * 3 + 3)] as V3);
      }
      return;
    }
    const link = (k: string) => s.links.indexOf(k as never);
    const [P, M, Y] = [link("driver") >= 0 ? link("driver") : link("staff"), link("race"), link("past")];
    const placed = col(s, "position");
    const deep = s.family === "people" ? 0 : s.family === "money" ? 1 : 2;
    s.rows.forEach((row, ri) => {
      const i = l.first[si] + ri;
      const [n1, n2, n3] = [noise(i + 61), noise(i + 67), noise(i + 71)];
      const own = l.team[i] >= 0 ? (slot.get(l.team[i]) ?? -1) : -1;
      if (s.family === "before") {
        const k = Y >= 0 ? pasts.indexOf(row[Y] as number) : -1;
        const p = placed >= 0 ? (row[placed] as number | null) : null;
        for (const id of ids) put(id, i, shapes[id].old(((k < 0 ? n1 * pasts.length : k + n1) || 0) / Math.max(1, pasts.length), p != null ? low(p) : n2, n3));
        return;
      }
      const r = M >= 0 ? held(P >= 0 ? (row[P] as number) : -1, l.team[i], row[M] as number) : undefined;
      const main = r?.ref[0] === si && r.ref[1] === ri;
      const d = recordDay(c, s, row);
      for (const id of ids) {
        if (r && main) { put(id, i, place(id, r)); continue; }
        const own_ = ownRow?.(id, si, ri, r, own, d, [n1, n2, n3]);
        if (own_) put(id, i, own_);
        // Everything else of the weekend stands close to the result.
        else if (r) { const q = place(id, r); put(id, i, [q[0] + (n1 - 0.5) * 0.045, q[1] + (n2 - 0.5) * 0.045, q[2] + (n3 - 0.5) * 0.045]); }
        else put(id, i, d == null ? shapes[id].state(own, n1, ...nowAt(own, slot.size, deep, n2, n3)) : shapes[id].dated(share(d), own, deep, n1, n2, n3));
      }
    });
  });

  // --- Lines ------------------------------------------------------------------------------------------------------------------
  const { from, to, part, driver, team, time, heat } = l.threads;
  const count = l.filled ? 0 : l.threads.count;
  let k9 = 0;
  const byPoint = new Map(list.map((r) => [l.first[r.ref[0]] + r.ref[1], r]));
  for (let i = 0; i < count; i++) {
    if (driver[i] < 0) {
      const end = (i % 2) as 0 | 1;
      const pair = i - end;
      if (!end && time[i] < (time[i - 1] ?? 0)) k9++;
      const piece = { t: time[pair], won: heat[pair], end };
      const here = { t: time[i], won: heat[i] };
      // In the other shapes a constructor has no line of its own; what is not drawn rests on the ground.
      for (const id of ids) draw(id, i, field?.(id, team[i], k9 % 9, piece, here) ?? shapes[id].dated(time[i], slot.get(team[i]) ?? 0, 0, 0, 0, 0));
      continue;
    }
    const [a, b] = [byPoint.get(from[i]), byPoint.get(to[i])];
    if (!a || !b) continue;
    const [u, e] = [part[i], ease(part[i])];
    for (const id of ids) {
      const [x, y] = [known(id, a), known(id, b)];
      draw(id, i, shapes[id].put(x.map((v, k) => mix(v, y[k], k ? e : u))));
    }
  }

}
