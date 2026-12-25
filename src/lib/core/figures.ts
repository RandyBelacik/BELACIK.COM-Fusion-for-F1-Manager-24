import { col, day, isoDay, ofKind, recordDay, type Core } from "./model";
import { nowAt, results, weekendOf, type CoreResult } from "./facts";
import { sums } from "./forms";
import type { FormationId, Layout } from "./layout";
import { placer } from "./placer";
import { ranks } from "./shapes";

/**
 * Seven more shapes: the galaxy, the tunnel, the bloom, the aurora, the nova, the knot and the fountain. They are made for the
 * eye first, but each keeps to the rule of the others: every place in them is a value of the record, and `reads` says which.
 */
type V3 = [number, number, number];
type Placed = Pick<Layout, "count" | "nodeCount" | "positions" | "time" | "team" | "first" | "threads"> & { /** The places are known already: only what they are read against is worked out. */ filled?: boolean };
export const FIGURES = ["galaxy", "tunnel", "bloom", "aurora", "nova", "knot", "fountain"] as const satisfies readonly FormationId[];
type Id = (typeof FIGURES)[number];
/** What a shape is read against: lines and words, in its own room. */
export type Figures = Record<Id, { lines: V3[][]; labels: { p: V3; text: string; head?: boolean }[] }>;

const TAU = Math.PI * 2;
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const ease = (u: number) => u * u * (3 - 2 * u);
const disc = (u: number, r: number, y: number): V3 => [Math.cos(TAU * u) * r, y, Math.sin(TAU * u) * r];
/** A wide ring that leans, for the time before the career. */
const halo = (u: number, r: number, y = 0): V3 => { const [x, z] = [Math.cos(TAU * u) * r, Math.sin(TAU * u) * r]; return [x, y * Math.cos(0.4) - z * Math.sin(0.4), z * Math.cos(0.4) + y * Math.sin(0.4)]; };

/** A moment in the life of a driver: the date, the place at the flag, the points and the car. Between two races everything glides. */
type At = { t: number; /** 0 for a win, 1 for the 22nd place, a little more without a place. */ q: number; /** Points of the race as a share of the most anybody took. */ won: number; /** Place of the constructor in the career, 0 for the best; between two of them on the way from one to the other. */ slot: number; petal: number };
type Shape = {
  /** Where a result stands; `v` runs from the grid (0) to the flag (1) where the shape shows the way there. */
  at: (x: At, v?: number) => V3;
  /** What else has a date: payments, contracts, parts. `slot` below zero belongs to nobody. */
  dated: (t: number, slot: number, deep: number, n1: number, n2: number, n3: number) => V3;
  /** The present state, which has no date. */
  state: (slot: number, n1: number, n2: number, n3: number) => V3;
  /** Before the career: moment and place, each 0 to 1. */
  old: (u: number, q: number, n: number) => V3;
  /** Race weekends and seasons, a little outside of what happened at them. */
  mark: (t: number, out: number) => V3;
  team: (slot: number) => V3;
  /** Circuits and what belongs to nothing else. */
  edge: (u: number, n: number) => V3;
  /** Lines of a constructor: `k` of nine beside each other, `end` 0 or 1 of a short piece, `won` the share of the points of the weekend. */
  field?: (t: number, slot: number, k: number, end: 0 | 1, won: number, ahead: number) => V3;
};

export function layoutFigures(c: Core, l: Placed, noise: (n: number) => number): Figures {
  const list = results(c).filter((r) => r.session === "race");
  const [lo, hi] = c.span;
  const share = (d: number) => Math.min(1, Math.max(0, (d - lo) / Math.max(1, hi - lo)));
  const rank = ranks(c, "teamId");
  const teams = [...ofKind(c, "team")].sort((a, b) => (rank.get(a) ?? 99) - (rank.get(b) ?? 99) || a - b);
  const slot = new Map(teams.map((t, i) => [t, i]));
  const n = Math.max(1, teams.length);
  const pasts = ofKind(c, "past");
  const seasons = ofKind(c, "season").filter((s) => list.some((r) => r.seasonId === s)).sort((a, b) => c.nodes[a].n.localeCompare(c.nodes[b].n));
  const most = Math.max(1, ...list.map((r) => r.points));

  // The petals: one for every driver of every season, the champion first.
  const { who } = sums(c);
  type Petal = { angle: number; long: number; lift: number; season: number; wide: number; first: number; last: number };
  const petals: Petal[] = [];
  const petalOf = new Map<string, number>();
  const top = Math.max(1, ...who.values());
  seasons.forEach((s, si) => {
    const own = [...Map.groupBy(list.filter((r) => r.seasonId === s), (r) => r.driverId)].map(([d, x]) => ({ d, x, sum: who.get(`${d} ${x.reduce((a, r) => (r.day > a.day ? r : a)).raceId}`) ?? 0 })).sort((a, b) => b.sum - a.sum || a.d - b.d);
    const days = list.filter((r) => r.seasonId === s).map((r) => share(r.day));
    const [first, last] = [Math.min(...days), Math.max(...days)];
    own.forEach(({ d, sum }, i) => {
      petalOf.set(`${s} ${d}`, petals.length);
      petals.push({ angle: 0.25 - (i + 0.5 * (si % 2)) / own.length, long: 0.62 + 1.02 * (sum / top), lift: seasons.length > 1 ? 0.1 + 0.78 * (si / (seasons.length - 1)) : 0.42, season: si, wide: Math.min(0.3, 2.9 / own.length), first, last: Math.max(first + 1e-4, last) });
    });
  });
  const FOOT = -0.62;
  /** A place on a petal: along it 0 to 1, across it -1 to 1. */
  const onPetal = (p: Petal, u: number, side: number): V3 => {
    const d = 0.1 + p.long * u;
    const w = side * p.wide * (0.75 + 0.35 * p.long) * Math.sin(Math.PI * Math.min(1, 0.04 + 0.96 * u) ** 0.85) ** 0.8;
    const [r, y] = [d * Math.cos(p.lift) + 0.12 * d * d * Math.sin(p.lift), FOOT + d * Math.sin(p.lift) + 0.26 * d - 0.3 * d * d * Math.cos(p.lift) + 0.07 * side * side * u];
    const [a, b] = [Math.cos(TAU * p.angle), Math.sin(TAU * p.angle)];
    return [a * r - b * w, y, b * r + a * w];
  };

  const R = 1.28;
  const deepAt = (t: number) => 1.5 - 6.1 * t;
  const round = (part: number, r: number, z: number): V3 => [Math.sin(TAU * part) * r, Math.cos(TAU * part) * r, z];

  const arm = (t: number, s: number, across: number, y: number, out = 0): V3 => {
    const r = 0.3 + 1.5 * t ** 0.9 + out;
    const a = TAU * ((s + 0.5 + across * 0.62) / n) + 3.9 * t ** 0.75;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };

  const GROUND = -0.78;
  const drape = (t: number, s: number, y: number, z = 0): V3 => {
    const x = (t - 0.5) * 4;
    return [x, y, -1.15 + (n > 1 ? (2.3 * s) / (n - 1) : 1.15) + 0.16 * Math.sin(x * 1.9 + s * 1.3) + 0.06 * Math.sin(x * 4.3 + s * 2.1) + z];
  };

  /** Around by date, up and down by constructor, outwards as far as it is told. */
  const beam = (t: number, s: number, r: number): V3 => {
    const y = 0.94 * (1 - (2 * (s + 0.5)) / n);
    const w = Math.sqrt(1 - y * y);
    const a = TAU * (0.02 + 0.96 * t);
    return [Math.cos(a) * w * r, y * r, Math.sin(a) * w * r];
  };

  const TUBE = 0.25;
  const line = (a: number): V3 => { const r = 1 + 0.5 * Math.cos(3 * a); return [r * Math.cos(2 * a), 0.62 * Math.sin(3 * a), r * Math.sin(2 * a)]; };
  /** Around the line of the knot: a part of a turn, and how far from its middle. */
  const cable = (t: number, part: number, r: number): V3 => {
    const a = TAU * (0.02 + 0.96 * t);
    const [p, q] = [line(a), line(a + 1e-3)];
    const T = [0, 1, 2].map((i) => q[i] - p[i]);
    const N = [p[0] - Math.cos(2 * a), p[1], p[2] - Math.sin(2 * a)];
    const along = (N[0] * T[0] + N[1] * T[1] + N[2] * T[2]) / (T[0] ** 2 + T[1] ** 2 + T[2] ** 2);
    const M = N.map((v, i) => v - along * T[i]);
    const [m, tl] = [Math.hypot(...M), Math.hypot(...T)];
    const B = [T[1] * M[2] - T[2] * M[1], T[2] * M[0] - T[0] * M[2], T[0] * M[1] - T[1] * M[0]].map((v) => v / (m * tl));
    const w = TAU * part + 4 * a;
    return [0, 1, 2].map((i) => p[i] + (Math.cos(w) * (M[i] / m) + Math.sin(w) * B[i]) * r) as V3;
  };

  const BASIN = -0.86;
  const jet = (t: number, q: number, v: number): V3 => {
    const good = 1 - Math.min(1, q);
    const r = 0.34 + (0.16 + 1.28 * good) * v;
    return [...disc(0.02 + 0.96 * t, r, 0)].map((x, i) => (i === 1 ? BASIN + 4 * v * (1 - v) * (0.28 + 1.65 * good ** 1.35) : x)) as V3;
  };

  const bulge = (n1: number, n2: number, n3: number, r: number, flat = 1): V3 => { const y = 1 - 2 * n1; const w = Math.sqrt(1 - y * y); const d = r * Math.cbrt(n3); return [Math.cos(TAU * n2) * w * d, y * d * flat, Math.sin(TAU * n2) * w * d]; };
  const rand = (s: number, j: number) => (s < 0 ? j * n : s);

  const shapes: Record<Id, Shape> = {
    galaxy: {
      at: (x) => arm(x.t, x.slot, x.q - 0.5, 0.03 + 0.34 * (1 - Math.min(1, x.q)) ** 2 * (0.35 + 0.65 * x.t)),
      dated: (t, s, deep, n1, n2, n3) => arm(t, rand(s, n1), s < 0 ? 0 : 0.9 * (n2 - 0.5), -0.03 - 0.035 * deep - 0.05 * n3),
      state: (_s, n1, n2, n3) => bulge(n1, n2, n3, 0.3, 0.72),
      old: (u, q, j) => halo(u, 2.06 + 0.16 * q, 0.03 * (j - 0.5)),
      mark: (t, out) => arm(t, n - 0.5, 0, 0.02 + out * 0.4),
      team: (s) => arm(1, s, 0, 0.05, 0.12),
      edge: (u, j) => disc(u, 1.98 + 0.04 * j, -0.02),
      field: (t, s, k, _e, won) => arm(t, s, (k + 0.5) / 9 - 0.5, 0.015 + 0.3 * won * (1 - (k + 0.5) / 9)),
    },
    tunnel: {
      at: (x) => round(0.02 + 0.9 * x.q, R - 0.36 * x.won, deepAt(x.t)),
      dated: (t, s, deep, n1, n2) => round((rand(s, n1) + 0.12 + 0.76 * n2) / n, R + 0.2 + 0.05 * deep, deepAt(t)),
      state: (_s, n1, n2, n3) => { const p = bulge(n1, n2, n3, 0.4); return [p[0], p[1], deepAt(1) - 0.7 + p[2]]; },
      old: (u, q, j) => round(u, R + 0.42 + 0.12 * q, deepAt(0) + 0.28 + 0.05 * j),
      mark: (t, out) => round(0, R + 0.12 + out, deepAt(t)),
      team: (s) => round((s + 0.5) / n, R + 0.16, deepAt(0) + 0.06),
      edge: (u, j) => round(u, R + 0.34, deepAt(0) + 0.1 * j),
      field: (t, s, k, _e, won) => round((s + 0.08 + (0.84 * (k + 0.5)) / 9) / n, R + 0.12 - 0.1 * won, deepAt(t)),
    },
    bloom: {
      at: (x) => { const p = petals[Math.max(0, x.petal)]; return p ? onPetal(p, Math.min(1, Math.max(0, 0.06 + 0.94 * ((x.t - p.first) / (p.last - p.first)))), Math.min(1, x.q)) : [0, FOOT, 0]; },
      dated: (t, s, deep, n1, n2) => disc(0.02 + 0.96 * t, 0.17 + 0.05 * deep + 0.1 * n1, FOOT - 0.06 - (s < 0 ? 0.12 : 0.02) - 0.05 * n2),
      state: (_s, n1, n2, n3) => { const v = n1 ** 0.8; return disc(n2, (0.02 + 0.09 * v ** 6) * Math.sqrt(n3) * 1.6, mix(FOOT, 0.42, v)); },
      old: (u, q, j) => disc(u, 0.12 + 0.95 * (0.15 + 0.85 * q), FOOT - 0.46 - 0.1 * q - 0.05 * j),
      mark: (t, out) => disc(0.02 + 0.96 * t, 0.36 + out, FOOT - 0.1),
      team: (s) => disc((s + 0.5) / n, 0.72, FOOT - 0.16),
      edge: (u, j) => disc(u, 0.9 + 0.06 * j, FOOT - 0.2),
    },
    aurora: {
      at: (x) => drape(x.t, x.slot, GROUND + 0.02 + 1.5 * (1 - Math.min(1, x.q))),
      dated: (t, s, deep, n1, n2, n3) => (s < 0 ? drape(t, n - 1, GROUND - 0.02 * n2, 0.34 + 0.2 * n1) : drape(t, s, GROUND - 0.015 * deep - 0.02 * n2, 0.05 * (n3 - 0.5))),
      state: (s, n1, n2, n3) => { const p = drape(1, rand(s, n1), GROUND + 0.02 * n2); return [p[0] + 0.1 + 0.5 * n3, p[1], p[2] + 0.1 * (n2 - 0.5)]; },
      old: (u, q, j) => { const p = drape(0, j * (n - 1), GROUND + 1.2 * (1 - Math.min(1, q))); return [p[0] - 0.2 - 0.75 * (1 - u), p[1], p[2]]; },
      mark: (t, out) => drape(t, n - 1, GROUND, 0.3 + out),
      team: (s) => { const p = drape(0, s, GROUND + 0.05); return [p[0] - 0.09, p[1], p[2]]; },
      edge: (u, j) => drape(u, n - 1, GROUND - 0.03, 0.62 + 0.06 * j),
      // Rays that stand on the ground: a curtain is as high as the constructor scored.
      field: (t, s, k, end, won, ahead) => drape(t + ahead * (k / 9), s, end ? GROUND + 0.03 + 1.62 * won : GROUND),
    },
    nova: {
      at: (x) => beam(x.t, x.slot, 0.42 + 1.5 * (1 - Math.min(1, x.q)) ** 1.6),
      dated: (t, s, deep, n1, n2) => beam(t, rand(s, n1), 0.33 + 0.025 * deep + 0.03 * n2),
      state: (_s, n1, n2, n3) => bulge(n1, n2, n3, 0.27),
      old: (u, q, j) => halo(u, 2.12 + 0.16 * q, 0.03 * (j - 0.5)),
      mark: (t, out) => disc(0.02 + 0.96 * t, 2.0 + out, 0),
      team: (s) => beam(0.985, s, 1.2),
      edge: (u, j) => halo(u, 2.42 + 0.04 * j),
      field: (t, s, k, end, won, ahead) => beam(t + ahead * (k / 9), s + (k / 8 - 0.5) * 0.5, end ? 0.36 + 1.5 * won : 0.34),
    },
    knot: {
      at: (x) => cable(x.t, (x.slot + 0.5) / n, TUBE * (0.12 + 0.8 * x.q)),
      dated: (t, s, deep, n1, n2) => cable(t, (rand(s, n1) + 0.1 + 0.8 * n2) / n, TUBE * (1.1 + 0.07 * deep)),
      state: (_s, n1, n2, n3) => disc(n2, 0.05 * Math.sqrt(n3) * (1 + 3 * Math.abs(n1 - 0.5)), (n1 - 0.5) * 1.5),
      old: (u, q, j) => halo(u, 2.06 + 0.16 * q, 0.03 * (j - 0.5)),
      mark: (t, out) => cable(t, 0, TUBE * 1.5 + out),
      team: (s) => cable(0.995, (s + 0.5) / n, TUBE * 1.5),
      edge: (u, j) => disc(u, 0.24 + 0.03 * j, 0),
      field: (t, s, k, _e, won) => cable(t, (s + 0.1 + (0.8 * (k + 0.5)) / 9) / n, TUBE * (1 + 0.2 * won)),
    },
    fountain: {
      at: (x, v = 1) => jet(x.t, x.q, v),
      dated: (t, s, deep, n1, n2) => disc(0.02 + 0.96 * t, 1.86 + 0.06 * deep + 0.04 * n1 + (s < 0 ? 0.14 : 0), BASIN - 0.02 * n2),
      state: (_s, n1, n2, n3) => disc(n2, 0.21 * Math.sqrt(n3), BASIN + 0.03 * n1),
      old: (u, q, j) => disc(u, 0.5 + 1.2 * q, BASIN - 0.34 - 0.04 * j),
      mark: (t, out) => disc(0.02 + 0.96 * t, 1.8 + out, BASIN),
      team: (s) => disc((s + 0.5) / n, 0.2, BASIN),
      edge: (u, j) => disc(u, 2.12 + 0.04 * j, BASIN),
    },
  };

  const put = placer<Id>(l.positions, FIGURES);
  const draw = placer<Id>(l.threads.positions, FIGURES);
  const petal = (r: CoreResult) => petalOf.get(`${r.seasonId} ${r.driverId}`) ?? -1;
  const of = (r: CoreResult): At => ({ t: share(r.day), q: r.finishPosition != null ? Math.min(1, (r.finishPosition - 1) / 21) : 1.05, won: r.points / most, slot: slot.get(r.teamId) ?? 0, petal: petal(r) });
  const place = (id: Id, r: CoreResult, v?: number): V3 => shapes[id].at(of(r), v);

  // --- Things ---------------------------------------------------------------------------------------------------------------
  const last = new Map<number, CoreResult>();
  for (const r of list) if ((last.get(r.driverId)?.day ?? -Infinity) <= r.day) last.set(r.driverId, r);
  const kinds = Map.groupBy(c.nodes.map((_, i) => i), (i) => c.nodes[i].k);
  const at = new Map<number, number>();
  for (const own of kinds.values()) own.forEach((i, k) => at.set(i, (k + 0.5) / own.length));
  if (!l.filled) c.nodes.forEach((x, i) => {
    if (x.k === "table") return;
    const u = at.get(i)!;
    const [n1, n2, n3] = [noise(i + 3), noise(i + 5), noise(i + 9)];
    const t = x.t ? share(day(x.t)) : null;
    const own = l.team[i] >= 0 ? (slot.get(l.team[i]) ?? -1) : -1;
    const r = x.k === "driver" ? last.get(i) : undefined;
    for (const id of FIGURES) {
      const s = shapes[id];
      put(id, i,
        x.k === "past" || x.k === "former" ? s.old(u, x.k === "past" ? -0.25 : 1.25, n1)
        : x.k === "season" ? s.mark(share(day(`${x.n.match(/\d{4}/)?.[0] ?? isoDay(lo).slice(0, 4)}-01-01`)), 0.16)
        : x.k === "race" && t != null ? s.mark(t, 0)
        : x.k === "team" ? s.team(slot.get(i) ?? 0)
        : r ? place(id, r).map((v, k) => v + (k === 1 ? 0.045 : 0)) as V3
        : x.k === "circuit" || own < 0 ? s.edge(u, n1)
        : t == null ? s.state(own, n1, ...nowAt(own, n, 0, n2, n3))
        : s.dated(t, own, 2, n1, n2, n3));
    }
  });

  // --- Records ----------------------------------------------------------------------------------------------------------------
  const held = weekendOf(c);
  if (!l.filled) c.sets.forEach((s, si) => {
    if (s.family === "archive") {
      // What the save holds beyond the career stays the wide shell around these shapes too.
      const [a, z] = [l.first[si] * 3, (l.first[si] + s.rows.length) * 3];
      for (const id of FIGURES) {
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
        for (const id of FIGURES) put(id, i, shapes[id].old(((k < 0 ? n1 * pasts.length : k + n1) || 0) / Math.max(1, pasts.length), p != null ? Math.min(1, (p - 1) / 21) : n2, n3));
        return;
      }
      const r = M >= 0 ? held(P >= 0 ? (row[P] as number) : -1, l.team[i], row[M] as number) : undefined;
      const main = r?.ref[0] === si && r.ref[1] === ri;
      const d = recordDay(c, s, row);
      for (const id of FIGURES) {
        if (r && main) put(id, i, place(id, r));
        else if (r) {
          // Everything else of the weekend stands close to the result; in the fountain it is on the way there.
          const p = id === "bloom" ? onPetal(petals[petal(r)], Math.min(1, Math.max(0.02, 0.06 + 0.94 * ((share(r.day) - petals[petal(r)].first) / (petals[petal(r)].last - petals[petal(r)].first)) + (n1 - 0.5) * 0.05)), 2 * n2 - 1) : place(id, r, 0.06 + 0.9 * n1);
          const z = id === "bloom" ? 0.012 : id === "fountain" ? 0.018 : id === "knot" ? 0.05 : 0.06;
          put(id, i, [p[0] + (n1 - 0.5) * z, p[1] + (n2 - 0.5) * z, p[2] + (n3 - 0.5) * z]);
        } else put(id, i, d == null ? shapes[id].state(own, n1, ...nowAt(own, n, deep, n2, n3)) : shapes[id].dated(share(d), own, deep, n1, n2, n3));
      }
    });
  });

  // The two drivers a constructor had most of a season; its lines are the veins of their petals.
  const crews = new Map([...Map.groupBy(list, (r) => `${r.seasonId} ${r.teamId}`)].map(([key, own]) => [key, [...Map.groupBy(own, (r) => r.driverId)].sort((p, q) => q[1].length - p[1].length).slice(0, 2).map(([d]) => petals[petalOf.get(`${own[0].seasonId} ${d}`)!])]));
  const seasonOf = (t: number) => { let at = 0; seasons.forEach((_, i) => { if (t >= starts[i] - 1e-6) at = i; }); return at; };
  const starts = seasons.map((s) => Math.min(...list.filter((r) => r.seasonId === s).map((r) => share(r.day))));
  const vein = (tm: number, t0: number, t: number, k: number): V3 => {
    const crew = crews.get(`${seasons[seasonOf(t0)]} ${tm}`);
    const p = crew?.[k % 2] ?? crew?.[0];
    return p ? onPetal(p, Math.min(1, Math.max(0, (t - p.first) / (p.last - p.first))), [-1, -0.6, 0, 0.6, 1][k >> 1]) : [0, FOOT, 0];
  };

  // --- Lines ------------------------------------------------------------------------------------------------------------------
  const { from, to, part, driver, team, time, heat } = l.threads;
  const count = l.filled ? 0 : l.threads.count;
  const byPoint = new Map(list.map((r) => [l.first[r.ref[0]] + r.ref[1], r]));
  const arrives = new Set<number>();
  for (let i = 0; i < count; i++) if (driver[i] >= 0) arrives.add(to[i]);
  let k = 0;
  for (let i = 0; i < count; i++) {
    const end = (i % 2) as 0 | 1;
    const pair = i - end;
    if (driver[i] < 0) {
      if (!end && time[i] < (time[i - 1] ?? 0)) k++;
      const s = slot.get(team[i]) ?? 0;
      const ray = time[pair + 1] - time[pair];
      for (const id of FIGURES) {
        const f = shapes[id].field;
        // A ray stands on one moment: both its ends are at the time of the first.
        const upright = id === "aurora" || id === "nova";
        draw(id, i, f ? f(upright ? time[pair] : time[i], s, k % 9, end, heat[upright ? pair : i], upright ? ray : 0) : id === "bloom" ? vein(team[i], time[pair], time[i], k % 9) : [0, BASIN, 0]);
      }
      continue;
    }
    const [a, b] = [byPoint.get(from[i]), byPoint.get(to[i])];
    if (!a || !b) continue;
    const [x, y] = [of(a), of(b)];
    const u = part[i];
    const e = ease(u);
    const way: At = { t: mix(x.t, y.t, u), q: mix(x.q, y.q, e), won: mix(x.won, y.won, e), slot: mix(x.slot, y.slot, e), petal: x.petal };
    for (const id of FIGURES) {
      let p: V3;
      if (id === "bloom") {
        const own = petals[x.petal];
        // Each season is a petal of its own: the line ends with it and begins again on the next.
        const along = (t: number) => Math.min(1, Math.max(0, 0.06 + 0.94 * ((t - own.first) / (own.last - own.first))));
        p = a.seasonId === b.seasonId ? onPetal(own, along(way.t), Math.min(1, way.q)) : place(id, a);
      } else if (id === "fountain") {
        const opens = !arrives.has(from[i]);
        const early = opens && part[pair] < 0.5;
        p = place(id, early ? a : b, opens ? (early ? u * 2 : u * 2 - 1) : u);
      } else p = shapes[id].at(way);
      draw(id, i, p);
    }
  }

  // --- What they are read against ---------------------------------------------------------------------------------------------
  const years = seasons.map((s) => c.nodes[s].n.match(/\d{4}/)?.[0] ?? "").map((y) => ({ y, t: share(day(`${y || "2024"}-01-01`)) }));
  const loop = (f: (u: number) => V3, steps = 96) => Array.from({ length: steps + 1 }, (_, i) => f(i / steps));
  const q = (p: number) => (p - 1) / 21;
  const x = (t: number, p: number): At => ({ t, q: q(p), won: 0, slot: 0, petal: 0 });
  return {
    galaxy: { lines: [loop((u) => disc(u, 1.9, -0.02))], labels: years.map(({ y, t }) => ({ p: arm(t, n - 0.5, 0, 0.1), text: y, head: true })) },
    tunnel: {
      lines: years.map(({ t }) => loop((u) => round(u, R + 0.02, deepAt(t)))).concat([loop((u) => round(u, R + 0.02, deepAt(1)))]),
      labels: [...years.map(({ y, t }) => ({ p: round(0.5, R + 0.1, deepAt(t)), text: y, head: true })), ...[1, 6, 11, 16].map((p) => ({ p: round(0.02 + 0.9 * q(p), R + 0.09, deepAt(0)), text: `P${p}` }))],
    },
    bloom: {
      lines: petals.length <= 120 ? petals.map((p) => [...Array.from({ length: 13 }, (_, i) => onPetal(p, i / 12, 1)), ...Array.from({ length: 13 }, (_, i) => onPetal(p, 1 - i / 12, -1))]) : [],
      labels: seasons.flatMap((_, si) => { const p = petals.find((v) => v.season === si); return p ? [{ p: onPetal(p, 1.07, 0), text: years[si].y, head: true }] : []; }),
    },
    aurora: {
      lines: [...teams.map((_, s) => loop((u) => drape(u, s, GROUND), 60)), ...years.map(({ t }): V3[] => [drape(t, 0, GROUND), drape(t, n - 1, GROUND, 0.3)])],
      labels: [...years.map(({ y, t }) => ({ p: drape(t + 0.02, n - 1, GROUND - 0.06, 0.4), text: y, head: true })), ...[1, 10].map((p) => { const v = drape(1, 0, 0); return { p: [v[0] + 0.12, shapes.aurora.at(x(1, p))[1], v[2]] as V3, text: `P${p}` }; })],
    },
    nova: { lines: [loop((u) => disc(0.02 + 0.96 * u, 2, 0))], labels: years.map(({ y, t }) => ({ p: disc(0.02 + 0.96 * t, 2.12, 0), text: y, head: true })) },
    knot: { lines: [], labels: years.map(({ y, t }) => ({ p: cable(t, 0, TUBE * 1.75), text: y, head: true })) },
    fountain: {
      lines: [1, 10].map((p) => loop((u) => jet(u, q(p), 1))).concat([loop((u) => disc(0.02 + 0.96 * u, 1.8, BASIN))]),
      labels: [...years.map(({ y, t }) => ({ p: disc(0.02 + 0.96 * t, 1.96, BASIN), text: y, head: true })), ...[1, 10].map((p) => ({ p: jet(1.02, q(p), 1), text: `P${p}` }))],
    },
  };
}
