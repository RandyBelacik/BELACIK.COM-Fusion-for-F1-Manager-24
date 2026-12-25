import { circuitOf, results, type CoreResult } from "./facts";
import { sums } from "./forms";
import type { FormationId, Layout } from "./layout";
import { placer } from "./placer";
import { col, day, isoDay, ofKind, recordDay, type Core } from "./model";
import { ranks } from "./shapes";

/**
 * Eight shapes whose form is an argument: steps of places, a ladder of the championship, a web of who finished behind whom, a sun of shares,
 * a funnel from the grid to the wins, a balance of teammates, a lattice of circuits and constructors, a pulse of places gained and lost.
 * A shape says in `of` which values of a result it uses and in `put` where these values stand. Between two races the values glide, not
 * the place, so that a line stays on the form it belongs to.
 */
type V3 = [number, number, number];
type Placed = Pick<Layout, "count" | "nodeCount" | "positions" | "time" | "team" | "first" | "threads"> & { /** The places are known already: only what they are read against is worked out. */ filled?: boolean };
export const LOGIC = ["pyramid", "ladder", "web", "sun", "funnel", "balance", "lattice", "pulse"] as const satisfies readonly FormationId[];
type Id = (typeof LOGIC)[number];
export type Logic = Record<Id, { lines: V3[][]; labels: { p: V3; text: string; head?: boolean }[] }>;

const TAU = Math.PI * 2;
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const ease = (u: number) => u * u * (3 - 2 * u);
/** Once around by date; a gap parts the last day from the first. */
const disc = (u: number, r: number, y: number): V3 => [Math.cos(TAU * (0.02 + 0.96 * u)) * r, y, Math.sin(TAU * (0.02 + 0.96 * u)) * r];
/** Once around a square with sides of 2. */
const square = (u: number, r: number, y: number): V3 => {
  const v = (((0.01 + 0.98 * u) % 1) + 1) % 1 * 4;
  const [side, k] = [Math.floor(v), (v % 1) * 2 - 1];
  const [x, z] = side === 0 ? [k, 1] : side === 1 ? [1, -k] : side === 2 ? [-k, -1] : [-1, k];
  return [x * r, y, z * r];
};
/** A place in the field as 0 (the win) to 1 (the 22nd), a little more without a place. */
const low = (p: number | null) => (p != null ? Math.min(1, (p - 1) / 21) : 1.07);

type Shape = {
  of: (r: CoreResult) => number[];
  put: (v: number[]) => V3;
  dated: (t: number, slot: number, deep: number, n1: number, n2: number, n3: number) => V3;
  state: (slot: number, n1: number, n2: number, n3: number) => V3;
  old: (u: number, q: number, n: number) => V3;
  mark: (t: number, out: number) => V3;
  team: (slot: number) => V3;
  edge: (u: number, n: number) => V3;
};

/** How far a result got, from the grid to the win: 0 retired, 1 at the flag, 2 in the points, 3 on the podium, 4 won. */
export const reachedStep = (r: Pick<CoreResult, "finishPosition" | "points" | "status">) => (r.finishPosition == null || r.status === "dnf" ? 0 : r.finishPosition === 1 ? 4 : r.finishPosition <= 3 ? 3 : r.points > 0 ? 2 : 1);

export function layoutLogic(c: Core, l: Placed, noise: (n: number) => number): Logic {
  const list = results(c).filter((r) => r.session === "race");
  const [lo, hi] = c.span;
  const share = (d: number) => Math.min(1, Math.max(0, (d - lo) / Math.max(1, hi - lo)));
  const rank = ranks(c, "teamId");
  const teams = [...ofKind(c, "team")].sort((a, b) => (rank.get(a) ?? 99) - (rank.get(b) ?? 99) || a - b);
  const slot = new Map(teams.map((t, i) => [t, i]));
  const n = Math.max(1, teams.length);
  const at01 = (s: number) => (n > 1 ? s / (n - 1) : 0.5);
  const pasts = ofKind(c, "past");
  const byRace = Map.groupBy(list, (r) => r.raceId);
  const rand = (s: number, j: number) => (s < 0 ? j * (n - 1) : s);
  const slotOf = (r: CoreResult) => slot.get(r.teamId) ?? 0;

  // Place in the championship after every weekend: points, then the driver with the better results so far.
  const { who } = sums(c);
  const placeAfter = new Map<string, number>();
  for (const own of Map.groupBy(list, (r) => r.seasonId).values()) {
    const now = new Map<number, number>();
    for (const [race, rows] of Map.groupBy(own, (r) => r.raceId)) {
      for (const r of rows) now.set(r.driverId, who.get(`${r.driverId} ${race}`) ?? 0);
      [...now].sort((a, b) => b[1] - a[1] || a[0] - b[0]).forEach(([d], i) => placeAfter.set(`${d} ${race}`, i));
    }
  }

  // The ring of the web: every driver who raced, the best scorer first.
  const whoRank = ranks(c, "driverId");
  const racers = [...new Set(list.map((r) => r.driverId))].sort((a, b) => (whoRank.get(a) ?? 1e6) - (whoRank.get(b) ?? 1e6) || a - b);
  const seat = new Map(racers.map((d, i) => [d, i / racers.length]));
  const RIM = 1.55;
  const onRim = (d: number, r = RIM): [number, number] => { const a = TAU * (seat.get(d) ?? 0) - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r]; };
  const ahead = new Map<string, number>();
  for (const [race, rows] of byRace) { const done = rows.filter((r) => r.finishPosition != null).sort((a, b) => a.finishPosition! - b.finishPosition!); done.forEach((r, i) => { if (i) ahead.set(`${r.driverId} ${race}`, done[i - 1].driverId); }); }

  // The sun: a sector for every constructor of a season, as wide as its share of the points.
  const seasons = ofKind(c, "season").filter((s) => list.some((r) => r.seasonId === s)).sort((a, b) => c.nodes[a].n.localeCompare(c.nodes[b].n));
  type Sector = { from: number; to: number };
  const sectors = seasons.map((s) => {
    const own = list.filter((r) => r.seasonId === s);
    const got = [...Map.groupBy(own, (r) => r.teamId)].map(([t, x]) => ({ t, p: x.reduce((a, r) => a + r.points, 0) })).sort((a, b) => b.p - a.p || a.t - b.t);
    const all = Math.max(1, got.reduce((a, x) => a + x.p, 0));
    // Who scored nothing still gets a sliver: 0.8 % of the circle for each.
    const floor = 0.008;
    let sum = 0;
    const out = new Map<number, Sector>();
    for (const { t, p } of got) { const w = floor + (1 - floor * got.length) * (p / all); out.set(t, { from: sum, to: sum + w }); sum += w; }
    const days = own.map((r) => share(r.day));
    return { out, first: Math.min(...days), last: Math.max(...days) };
  });
  const seasonAt = new Map(seasons.map((s, i) => [s, i]));
  const ringOf = (i: number) => [0.34 + (1.42 * i) / seasons.length, 0.34 + (1.42 * (i + 0.88)) / seasons.length] as const;

  // The funnel: how many got as far as each step.
  const steps = [0, 0, 0, 0, 0];
  for (const r of list) for (let i = 0; i <= reachedStep(r); i++) steps[i]++;
  const wide = steps.map((x) => 0.1 + 1.5 * Math.sqrt(x / Math.max(1, steps[0])));
  const TOP = 1.05;
  const STEP = 0.5;
  const funnel = (t: number, v: number): V3 => { const i = Math.min(3, Math.floor(v)); return disc(t, v >= 4 ? mix(wide[4], 0.05, Math.min(1, v - 4)) : mix(wide[i], wide[i + 1], ease(v - i)), TOP - STEP * v); };

  // Teammates: whoever drove the other car of the constructor in the same race.
  const against = (r: CoreResult) => { const o = byRace.get(r.raceId)?.find((x) => x.teamId === r.teamId && x.driverId !== r.driverId); return o && r.finishPosition != null && o.finishPosition != null ? Math.max(-1, Math.min(1, (o.finishPosition - r.finishPosition) / 19)) : 0; };

  // Circuits in the order in which the career first came to them.
  const circuits = [...new Set(list.map((r) => circuitOf(c, r.raceId)))].filter((x) => x >= 0);
  const plot = new Map(circuits.map((x, i) => [x, i]));
  const m = Math.max(1, circuits.length);
  const visit = new Map<number, number>();
  for (const own of Map.groupBy([...byRace.keys()], (r) => circuitOf(c, r)).values()) own.forEach((r, i) => visit.set(r, own.length > 1 ? i / (own.length - 1) - 0.5 : 0));
  const LAT = { w: 3.7, d: 2.3, h: 1.7 };
  const cross = (x: number) => (m > 1 ? (x / (m - 1) - 0.5) * LAT.w : 0);

  const long = (t: number) => (t - 0.5) * 3.9;
  const deepBy = (s: number, d: number) => (at01(s) - 0.5) * d;

  const shapes: Record<Id, Shape> = {
    pyramid: {
      of: (r) => [share(r.day), low(r.finishPosition)],
      put: ([t, q]) => square(t, 0.07 + 1.3 * q, 1.12 - 1.86 * q),
      dated: (t, s, deep, n1, n2) => square(t, 1.62 + 0.07 * deep + (s < 0 ? 0.1 : 0) + 0.05 * n1, -0.9 - 0.03 * n2),
      state: (_s, n1, n2, n3) => { const r = 0.05 + 0.6 * n1; return [(n2 - 0.5) * 2 * r, 0.2 - 1.05 * n1, (n3 - 0.5) * 2 * r]; },
      old: (u, q, j) => square(u, 2.02 + 0.16 * q, -1.02 - 0.03 * j),
      mark: (t, out) => square(t, 1.5 + out, -0.88),
      team: (s) => square((s + 0.5) / n, 1.9, -0.92),
      edge: (u, j) => square(u, 2.3 + 0.04 * j, -1.04),
    },
    ladder: {
      of: (r) => [share(r.day), placeAfter.get(`${r.driverId} ${r.raceId}`) ?? 21, slotOf(r)],
      put: ([t, p, s]) => [long(t), 1.05 - (1.95 * Math.min(24, p)) / 21, deepBy(s, -1)],
      dated: (t, s, deep, n1, n2) => [long(t), -1.2 - 0.05 * deep - 0.05 * n1, deepBy(rand(s, n2), -1) * 1.15],
      state: (s, n1, n2, n3) => [2.06 + 0.24 * n1, 1.05 - 1.95 * n3, deepBy(rand(s, n2), -1)],
      old: (u, q, j) => [-2.05 - 0.7 * (1 - u), 1.05 - 1.95 * Math.min(1.1, q), (j - 0.5) * 1.1],
      mark: (t, out) => [long(t), -1.12 - out * 0.3, 0.66],
      team: (s) => [2.0, -1.2, deepBy(s, -1)],
      edge: (u, j) => [(u - 0.5) * 4.2, -1.4 - 0.04 * j, 0.7],
    },
    web: {
      of: (r) => {
        const own = onRim(r.driverId);
        const next = ahead.get(`${r.driverId} ${r.raceId}`);
        if (next == null) { const [x, z] = onRim(r.driverId, r.finishPosition === 1 ? RIM + 0.14 : RIM); return [share(r.day), x, z]; }
        const other = onRim(next);
        return [share(r.day), mix(own[0], other[0], 0.42), mix(own[1], other[1], 0.42)];
      },
      put: ([t, x, z]) => [x, (t - 0.5) * 1.5, z],
      dated: (t, s, deep, n1, n2) => { const a = TAU * ((rand(s, n1) + n2) / n); const r = 1.9 + 0.05 * deep; return [Math.cos(a) * r, (t - 0.5) * 1.5, Math.sin(a) * r]; },
      state: (_s, n1, n2, n3) => disc(n2, 0.16 * Math.sqrt(n3), (n1 - 0.5) * 1.5),
      old: (u, q, j) => disc(u, 1.75 + 0.35 * Math.min(1.1, q), -0.98 - 0.04 * j),
      mark: (t, out) => [0, (t - 0.5) * 1.5, out * 0.5],
      team: (s) => disc((s + 0.5) / n, 2.08, -0.8),
      edge: (u, j) => disc(u, 2.2 + 0.03 * j, -0.8),
    },
    sun: {
      of: (r) => {
        const i = seasonAt.get(r.seasonId) ?? 0;
        const { out, first, last } = sectors[i] ?? { out: new Map<number, Sector>(), first: 0, last: 1 };
        const a = out.get(r.teamId) ?? { from: 0, to: 0 };
        const [inner, outer] = ringOf(i);
        return [mix(a.from, a.to, 0.06 + 0.88 * ((share(r.day) - first) / Math.max(1e-4, last - first))), mix(outer, inner, Math.min(1, low(r.finishPosition))), r.points];
      },
      put: ([a, r, won]) => [Math.sin(TAU * a) * r, 0.012 * won, -Math.cos(TAU * a) * r],
      dated: (t, _s, deep, n1, n2) => disc(t, 1.9 + 0.06 * deep + 0.04 * n1, -0.05 - 0.05 * n2),
      state: (_s, n1, n2, n3) => { const y = 1 - 2 * n1; const w = Math.sqrt(1 - y * y); const d = 0.24 * Math.cbrt(n3); return [Math.cos(TAU * n2) * w * d, y * d, Math.sin(TAU * n2) * w * d]; },
      old: (u, q, j) => disc(u, 2.24 + 0.16 * q, -0.1 - 0.04 * j),
      mark: (t, out) => disc(t, 1.86 + out * 0.6, -0.06),
      team: (s) => { const a = sectors.at(-1)?.out.get(teams[s]); const [x, y] = a ? [(a.from + a.to) / 2, 1.8] : [(s + 0.5) / n, 2.12]; return [Math.sin(TAU * x) * y, 0.04, -Math.cos(TAU * x) * y]; },
      edge: (u, j) => disc(u, 2.12 + 0.04 * j, -0.12),
    },
    funnel: {
      of: (r) => {
        const s = reachedStep(r);
        const p = r.finishPosition ?? 22;
        // Within a step the better place stands lower, nearer to the next one.
        const part = s === 0 ? 0.1 : s === 1 ? 1 - Math.min(1, Math.max(0, p - 11) / 11) : s === 2 ? 1 - Math.min(1, Math.max(0, p - 4) / 7) : s === 3 ? (p === 2 ? 0.8 : 0.3) : 0.5;
        return [share(r.day), s + 0.05 + 0.85 * part];
      },
      put: ([t, v]) => funnel(t, v),
      dated: (t, s, deep, n1, n2) => disc(t, 1.78 + 0.06 * deep + 0.04 * n1, TOP + 0.05 + (s < 0 ? 0.06 : 0) - 0.03 * n2),
      state: (_s, n1, n2, n3) => disc(n2, 0.05 * Math.sqrt(n3), TOP - 0.2 - 1.9 * n1),
      old: (u, q, j) => disc(u, 2.05 + 0.15 * q, TOP + 0.14 + 0.04 * j),
      mark: (t, out) => disc(t, 1.68 + out, TOP),
      team: (s) => disc((s + 0.5) / n, 1.95, TOP),
      edge: (u, j) => disc(u, 1.0 + 0.04 * j, TOP - STEP * 4.9),
    },
    balance: {
      of: (r) => [share(r.day), against(r), slotOf(r)],
      put: ([t, x, s]) => [x * 2.1, 1.12 - 2.2 * at01(s), (0.5 - t) * 1.1],
      dated: (t, s, deep, n1, n2) => [(n1 - 0.5) * 0.05, 1.12 - 2.2 * at01(rand(s, n2)) - 0.05 - 0.02 * deep, (0.5 - t) * 1.1],
      state: (_s, n1, n2, n3) => [(n1 - 0.5) * 0.07, 1.3 - 2.7 * n2, -0.62 - 0.07 * n3],
      old: (u, q, j) => [(u - 0.5) * 4, -1.42 - 0.12 * q, -0.3 + 0.2 * j],
      mark: (t, out) => [0, -1.24 - out * 0.4, (0.5 - t) * 1.1],
      team: (s) => [0, 1.12 - 2.2 * at01(s), 0.62],
      edge: (u, j) => [(u - 0.5) * 4.2, -1.34 - 0.03 * j, 0.6],
    },
    lattice: {
      of: (r) => [plot.get(circuitOf(c, r.raceId)) ?? 0, low(r.finishPosition), slotOf(r), visit.get(r.raceId) ?? 0],
      put: ([x, q, s, v]) => [cross(x) + ((v * LAT.w) / m) * 0.6, -0.85 + LAT.h * (1 - q), deepBy(s, -LAT.d)],
      dated: (t, s, deep, n1, n2) => [long(t), -1.02 - 0.04 * deep - 0.03 * n1, deepBy(rand(s, n2), -LAT.d)],
      state: (s, n1, n2, n3) => [-LAT.w / 2 - 0.2 - 0.18 * n1, -0.85 + 0.5 * n3, deepBy(rand(s, n2), -LAT.d)],
      old: (u, q, j) => [(u - 0.5) * LAT.w, -1.2 - 0.05 * j, 1.35 + 0.15 * q],
      mark: (t, out) => [long(t), -0.98, 1.24 + out * 0.4],
      team: (s) => [LAT.w / 2 + 0.16, -0.85, deepBy(s, -LAT.d)],
      edge: (u, j) => [(u - 0.5) * LAT.w, -0.9 - 0.02 * j, -LAT.d / 2 - 0.12],
    },
    pulse: {
      of: (r) => [share(r.day), r.gridPosition != null && r.gridPosition > 0 && r.finishPosition != null ? Math.max(-20, Math.min(20, r.gridPosition - r.finishPosition)) : 0, slotOf(r)],
      put: ([t, g, s]) => [long(t), Math.sign(g) * 1.35 * (Math.abs(g) / 20) ** 0.8, deepBy(s, -1.7)],
      dated: (t, s, deep, n1, n2) => [long(t), -0.012 - 0.01 * deep - 0.02 * n1, deepBy(rand(s, n2), -1.7) + 0.06 * (n1 - 0.5)],
      state: (s, n1, n2, n3) => [2.05 + 0.3 * n1, 0.12 * (n3 - 0.5), deepBy(rand(s, n2), -1.7)],
      old: (u, q, j) => [-2.05 - 0.8 * (1 - u), 0.5 - Math.min(1, q), (j - 0.5) * 1.7],
      mark: (t, out) => [long(t), 0, 1 + out * 0.5],
      team: (s) => [2.0, 0, deepBy(s, -1.7)],
      edge: (u, j) => [(u - 0.5) * 4, -0.02 * j, 1.2],
    },
  };

  const put = placer<Id>(l.positions, LOGIC);
  const draw = placer<Id>(l.threads.positions, LOGIC);
  const measured = Object.fromEntries(LOGIC.map((id) => [id, new Map<CoreResult, number[]>()])) as Record<Id, Map<CoreResult, number[]>>;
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
    for (const id of LOGIC) {
      const s = shapes[id];
      put(id, i,
        x.k === "past" || x.k === "former" ? s.old(u, x.k === "past" ? 0 : 1.1, n1)
        : x.k === "season" ? s.mark(share(day(`${x.n.match(/\d{4}/)?.[0] ?? isoDay(lo).slice(0, 4)}-01-01`)), 0.16)
        : x.k === "race" && t != null ? s.mark(t, 0)
        : x.k === "team" ? s.team(slot.get(i) ?? 0)
        : r && id === "web" ? ((p) => [p[0], 0.86, p[1]] as V3)(onRim(i))
        : r ? place(id, r).map((v, k) => v + (k === 1 ? 0.045 : 0)) as V3
        : x.k === "circuit" && id === "lattice" && plot.has(i) ? [cross(plot.get(i)!), -0.93, LAT.d / 2 + 0.1]
        : x.k === "circuit" || own < 0 ? s.edge(u, n1)
        : s.dated(t ?? n2, own, 2, n1, n2, n3));
    }
  });

  // --- Records ----------------------------------------------------------------------------------------------------------------
  const held = new Map(list.map((r) => [`${r.driverId} ${r.raceId}`, r]));
  if (!l.filled) c.sets.forEach((s, si) => {
    if (s.family === "archive") {
      const [a, z] = [l.first[si] * 3, (l.first[si] + s.rows.length) * 3];
      for (const id of LOGIC) {
        l.positions[id].set(l.positions.reactor.subarray(a, z), a);
        for (const x of ofKind(c, "table")) put(id, x, [...l.positions.reactor.subarray(x * 3, x * 3 + 3)] as V3);
      }
      return;
    }
    const link = (k: string) => s.links.indexOf(k as never);
    const [P, M, Y] = [link("driver") >= 0 ? link("driver") : link("staff"), link("race"), link("past")];
    const [placed, session] = [col(s, "position"), col(s, "session")];
    const deep = s.family === "people" ? 0 : s.family === "money" ? 1 : 2;
    s.rows.forEach((row, ri) => {
      const i = l.first[si] + ri;
      const [n1, n2, n3] = [noise(i + 61), noise(i + 67), noise(i + 71)];
      const own = l.team[i] >= 0 ? (slot.get(l.team[i]) ?? -1) : -1;
      if (s.family === "before") {
        const k = Y >= 0 ? pasts.indexOf(row[Y] as number) : -1;
        const p = placed >= 0 ? (row[placed] as number | null) : null;
        for (const id of LOGIC) put(id, i, shapes[id].old(((k < 0 ? n1 * pasts.length : k + n1) || 0) / Math.max(1, pasts.length), p != null ? low(p) : n2, n3));
        return;
      }
      const r = P >= 0 && M >= 0 ? held.get(`${row[P]} ${row[M]}`) : undefined;
      const main = s.id === "results" && row[session] === "race";
      const d = recordDay(c, s, row);
      for (const id of LOGIC) {
        if (r && main) put(id, i, place(id, r));
        // Everything else of the weekend stands close to the result.
        else if (r) { const p = place(id, r); put(id, i, [p[0] + (n1 - 0.5) * 0.045, p[1] + (n2 - 0.5) * 0.045, p[2] + (n3 - 0.5) * 0.045]); }
        else put(id, i, d == null ? shapes[id].state(own, n1, n2, n3) : shapes[id].dated(share(d), own, deep, n1, n2, n3));
      }
    });
  });

  // --- Lines ------------------------------------------------------------------------------------------------------------------
  const { from, to, part, driver, team, time, heat } = l.threads;
  const count = l.filled ? 0 : l.threads.count;
  // Two shapes show what a constructor scored at a weekend: as a bar from the inner to the outer edge of its sector, and as one over its circuit.
  const weekends = [...byRace].map(([race, own]) => ({ race, t: share(own[0].day), season: own[0].seasonId })).sort((a, b) => a.t - b.t);
  const nearest = (t: number) => { let [a, b] = [0, weekends.length - 1]; while (b - a > 1) { const x = (a + b) >> 1; if (weekends[x].t <= t) a = x; else b = x; } return weekends[b] && Math.abs(weekends[b].t - t) < Math.abs(weekends[a].t - t) ? weekends[b] : weekends[a]; };
  const bar = (tm: number, t: number, k: number, end: 0 | 1, won: number): Pick<Record<Id, V3>, "sun" | "lattice"> => {
    const w = nearest(t);
    const s = slot.get(tm) ?? 0;
    const i = seasonAt.get(w.season) ?? 0;
    const sector = sectors[i].out.get(tm);
    const [inner, outer] = ringOf(i);
    const long_ = Math.max(1e-4, sectors[i].last - sectors[i].first);
    const near = sector ? mix(sector.from, sector.to, Math.min(1, 0.02 + 0.93 * ((w.t - sectors[i].first) / long_) + 0.03 * (k / 9))) : 0;
    const r = inner + (outer - inner) * (end ? won : 0);
    const x = cross(plot.get(circuitOf(c, w.race)) ?? 0) + ((visit.get(w.race) ?? 0) * LAT.w * 0.6) / m + (k / 8 - 0.5) * ((LAT.w * 0.14) / m);
    return { sun: sector ? [Math.sin(TAU * near) * r, 0, -Math.cos(TAU * near) * r] : [0, 0, 0], lattice: [x, won > 0 ? -0.85 + (end ? LAT.h * 0.62 * won : 0) : -1.4, deepBy(s, -LAT.d)] };
  };
  let k9 = 0;
  const byPoint = new Map(list.map((r) => [l.first[r.ref[0]] + r.ref[1], r]));
  for (let i = 0; i < count; i++) {
    if (driver[i] < 0) {
      const end = (i % 2) as 0 | 1;
      const pair = i - end;
      if (!end && time[i] < (time[i - 1] ?? 0)) k9++;
      const b = weekends.length ? bar(team[i], time[pair], k9 % 9, end, heat[pair]) : null;
      // In the other shapes a constructor has no line of its own; what is not drawn rests on the ground.
      for (const id of LOGIC) draw(id, i, (id === "sun" || id === "lattice") && b ? b[id] : shapes[id].dated(time[i], slot.get(team[i]) ?? 0, 0, 0, 0, 0));
      continue;
    }
    const [a, b] = [byPoint.get(from[i]), byPoint.get(to[i])];
    if (!a || !b) continue;
    const [u, e] = [part[i], ease(part[i])];
    for (const id of LOGIC) {
      const [x, y] = [known(id, a), known(id, b)];
      draw(id, i, shapes[id].put(x.map((v, k) => mix(v, y[k], k ? e : u))));
    }
  }

  // --- What they are read against ---------------------------------------------------------------------------------------------
  const years = seasons.map((s) => c.nodes[s].n.match(/\d{4}/)?.[0] ?? "").map((y) => ({ y, t: share(day(`${y || "2024"}-01-01`)) }));
  const loop = (f: (u: number) => V3, steps = 96) => Array.from({ length: steps + 1 }, (_, i) => f(i / steps));
  const byYear = (id: Id, out = 0.12) => years.map(({ y, t }) => ({ p: shapes[id].mark(t, out), text: y, head: true }));
  const ringed = (f: (u: number) => V3) => { const x = loop(f); x.push(x[0]); return x; };
  const count_ = (x: number) => x.toLocaleString("en-GB");
  const says = [`${count_(steps[0])} starts`, `${count_(steps[1])} finished`, `${count_(steps[2])} in the points`, `${count_(steps[3])} podiums`, `${count_(steps[4])} wins`];
  return {
    pyramid: { lines: [1, 3, 10, 20].map((p) => ringed((u) => shapes.pyramid.put([u, low(p)]))), labels: [...byYear("pyramid"), ...[1, 3, 10, 20].map((p) => ({ p: shapes.pyramid.put([0.125, low(p) + 0.02]), text: `P${p}` }))] },
    ladder: {
      lines: [1, 5, 10, 15, 20].map((p): V3[] => [[-1.98, shapes.ladder.put([0, p - 1, 0])[1], 0.55], [1.98, shapes.ladder.put([0, p - 1, 0])[1], 0.55]]).concat(years.map(({ t }): V3[] => [[long(t), 1.12, 0.55], [long(t), -1.12, 0.55]])),
      labels: [...years.map(({ y, t }) => ({ p: [long(t) + 0.04, 1.2, 0.55] as V3, text: y, head: true })), ...[1, 5, 10, 15, 20].map((p) => ({ p: [-2.08, shapes.ladder.put([0, p - 1, 0])[1], 0.55] as V3, text: `P${p}` }))],
    },
    web: { lines: [-0.75, 0.75].map((y) => ringed((u) => { const a = TAU * u; return [Math.cos(a) * RIM, y, Math.sin(a) * RIM]; })), labels: years.map(({ y, t }) => ({ p: [0, (t - 0.5) * 1.5, 0] as V3, text: y, head: true })) },
    sun: {
      lines: [...seasons.flatMap((_, i) => ringOf(i).map((r) => ringed((u) => [Math.sin(TAU * u) * r, 0, -Math.cos(TAU * u) * r]))), ...sectors.flatMap(({ out }, i) => { const [a, b] = ringOf(i); return [...out.values()].map((x): V3[] => [a, b].map((r) => [Math.sin(TAU * x.from) * r, 0, -Math.cos(TAU * x.from) * r])); })],
      labels: seasons.map((_, i) => ({ p: [0, 0.03, -ringOf(i)[1]] as V3, text: years[i].y, head: true })),
    },
    funnel: { lines: [0, 1, 2, 3, 4].map((v) => ringed((u) => funnel(u, v))), labels: [...byYear("funnel"), ...says.map((text, v) => { const p = funnel(0.985, v); return { p: [p[0] + 0.12, p[1], p[2]] as V3, text }; })] },
    balance: {
      lines: [...teams.map((_, s): V3[] => [[-2, 1.12 - 2.2 * at01(s), 0.55], [2, 1.12 - 2.2 * at01(s), 0.55]]), [[0, 1.3, 0.55], [0, -1.26, 0.55]] as V3[]],
      labels: [{ p: [1.2, 1.36, 0.55], text: "Ahead of the teammate", head: true }, { p: [-1.2, 1.36, 0.55], text: "Behind", head: true }, ...[-10, 10].map((d) => ({ p: [(d / 19) * 2.1, -1.24, 0.55] as V3, text: `${Math.abs(d)} places` }))],
    },
    lattice: {
      lines: [...circuits.map((_, i): V3[] => [[cross(i), -0.87, LAT.d / 2], [cross(i), -0.87, -LAT.d / 2]]), ...teams.map((_, s): V3[] => [[-LAT.w / 2, -0.87, deepBy(s, -LAT.d)], [LAT.w / 2, -0.87, deepBy(s, -LAT.d)]]), ...[1, 10].map((p): V3[] => { const y = -0.85 + LAT.h * (1 - low(p)); return [[-LAT.w / 2, y, -LAT.d / 2], [LAT.w / 2, y, -LAT.d / 2]]; })],
      labels: [1, 10].map((p) => ({ p: [-LAT.w / 2 - 0.1, -0.85 + LAT.h * (1 - low(p)), -LAT.d / 2] as V3, text: `P${p}` })),
    },
    pulse: {
      lines: [...teams.map((_, s): V3[] => [[-1.95, 0, deepBy(s, -1.7)], [1.95, 0, deepBy(s, -1.7)]]), ...[-10, 10].map((g): V3[] => { const y = shapes.pulse.put([0, g, 0])[1]; return [[-1.95, y, -0.85], [1.95, y, -0.85]]; })],
      labels: [...years.map(({ y, t }) => ({ p: [long(t) + 0.03, -0.04, 1.06] as V3, text: y, head: true })), { p: [-2.1, shapes.pulse.put([0, 10, 0])[1], -0.85], text: "10 gained" }, { p: [-2.1, shapes.pulse.put([0, -10, 0])[1], -0.85], text: "10 lost" }],
    },
  };
}
