import { circuitOf, results, type CoreResult } from "./facts";
import { fill, low, mix, weekendsOf, type FilledShape, type ToFill, type V3 } from "./fill";
import { sums } from "./forms";
import type { FormationId } from "./layout";
import { day, ofKind, type Core } from "./model";
import { ranks } from "./shapes";

/**
 * Eight shapes that are built like a thing: the stands of a stadium, a pair of wings, a track that crosses itself, a bell with threads, a shell,
 * a rose window, a honeycomb and a cascade. Written as formulas for `fill.ts`.
 */
export const HALLS = ["shell", "wings", "colosseum", "eight", "medusa", "rosette", "hive", "cascade"] as const satisfies readonly FormationId[];
type Id = (typeof HALLS)[number];
export type Halls = Record<Id, { lines: V3[][]; labels: { p: V3; text: string; head?: boolean }[] }>;

const TAU = Math.PI * 2;
const disc = (u: number, r: number, y: number): V3 => [Math.cos(TAU * (0.02 + 0.96 * u)) * r, y, Math.sin(TAU * (0.02 + 0.96 * u)) * r];
/** A stadium is longer than it is wide. */
const oval = (u: number, r: number, y: number): V3 => { const [x, , z] = disc(u, r, y); return [x * 1.12, y, z * 0.86]; };

/** The shell grows by the same factor with every turn, as real ones do. */
const SHELL = { turns: 2.2, from: 0.17, to: 1.3, tube: 0.4 };
const shellAt = (t: number, phi: number, r: number): V3 => {
  const a = TAU * SHELL.turns * t - 0.5;
  const far = SHELL.from * (SHELL.to / SHELL.from) ** t;
  const out = far * (1 + SHELL.tube * r * Math.cos(phi));
  return [Math.cos(a) * out - 0.12, Math.sin(a) * out - 0.08, SHELL.tube * far * r * Math.sin(phi)];
};
/** A corner path once around a hexagon. */
const hexagon = (u: number, r: number): [number, number] => {
  const v = (((u % 1) + 1) % 1) * 6;
  const [i, k] = [Math.floor(v), v % 1];
  const at = (j: number) => [Math.cos((TAU * j) / 6), Math.sin((TAU * j) / 6)];
  const [a, b] = [at(i), at(i + 1)];
  return [mix(a[0], b[0], k) * r, mix(a[1], b[1], k) * r];
};
/** Cells of a honeycomb from the middle outwards. */
export function comb(n: number): [number, number][] {
  const out: [number, number][] = [[0, 0]];
  const steps = [[-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0], [0, 1]];
  for (let ring = 1; out.length < n; ring++) {
    let [q, r] = [ring, 0];
    for (const [dq, dr] of steps) for (let k = 0; k < ring; k++) { out.push([q, r]); q += dq; r += dr; }
  }
  return out.slice(0, n).map(([q, r]) => [1.5 * q, Math.sqrt(3) * (r + q / 2)]);
}

export function layoutHalls(c: Core, l: ToFill, noise: (n: number) => number): Halls {
  const list = results(c).filter((r) => r.session === "race");
  const [lo, hi] = c.span;
  const share = (d: number) => Math.min(1, Math.max(0, (d - lo) / Math.max(1, hi - lo)));
  const rank = ranks(c, "teamId");
  const teams = [...ofKind(c, "team")].sort((a, b) => (rank.get(a) ?? 99) - (rank.get(b) ?? 99) || a - b);
  const slot = new Map(teams.map((t, i) => [t, i]));
  const n = Math.max(1, teams.length);
  const at01 = (s: number) => (n > 1 ? s / (n - 1) : 0.5);
  const rand = (s: number, j: number) => (s < 0 ? j * (n - 1) : s);
  const slotOf = (r: CoreResult) => slot.get(r.teamId) ?? 0;
  const byRace = Map.groupBy(list, (r) => r.raceId);
  const seasons = ofKind(c, "season").filter((s) => list.some((r) => r.seasonId === s)).sort((a, b) => c.nodes[a].n.localeCompare(c.nodes[b].n));
  const years = seasons.map((s) => c.nodes[s].n.match(/\d{4}/)?.[0] ?? "").map((y) => ({ y, t: share(day(`${y || "2024"}-01-01`)) }));
  const firstYear = Number(years[0]?.y || 2024);

  // Wings: the driver who scored more for a constructor in a season is on the right, whoever else drove for it on the left.
  const best = new Map<string, number>();
  for (const [key, own] of Map.groupBy(results(c), (r) => `${r.seasonId} ${r.teamId}`)) {
    const got = [...Map.groupBy(own, (r) => r.driverId)].map(([d, x]) => ({ d, p: x.reduce((a, r) => a + r.points, 0), n: x.length }));
    best.set(key, got.sort((a, b) => b.p - a.p || b.n - a.n || a.d - b.d)[0].d);
  }
  const feather = (side: number, s: number, t: number, q: number, /** How far out instead of a place: 0 at the body, 1 at the tip. */ reach?: number): V3 => {
    const v = (s + 0.12 + 0.76 * t) / n;
    const a = mix(1.12, -0.82, v);
    // The upper feathers are the long ones, the last of them bend down.
    const long = mix(2.05, 1.05, v ** 1.3);
    const r = reach != null ? long * reach : 0.2 + (long - 0.2) * (1 - 0.92 * Math.min(1, q)) ** 0.8;
    return [side * Math.cos(a) * r, Math.sin(a) * r * 0.92 - 0.12 * (r / 2) ** 2 + 0.02, -0.5 * (r / 2) ** 2 + 0.03 * Math.sin(v * n * Math.PI)];
  };

  // The eight: a season is one lap from January back to December, and the laps rise.
  const rise = Math.min(0.46, 1.7 / Math.max(1, seasons.length));
  const lap = (d: number) => { const iso = new Date(d * 864e5); const y = iso.getUTCFullYear(); return y - firstYear + (d - Date.UTC(y, 0, 1) / 864e5) / 366; };
  const eight = (T: number, q: number, w = 0.44): V3 => {
    const u = TAU * T;
    const [x, z] = [1.62 * Math.sin(u), 0.86 * Math.sin(2 * u)];
    const [dx, dz] = [1.62 * Math.cos(u), 1.72 * Math.cos(2 * u)];
    const e = Math.hypot(dx, dz) || 1;
    // The winners run on the left edge of the track. Where it crosses itself one half passes over the other.
    const out = (0.5 - q) * w;
    return [x + (dz / e) * out, (T - seasons.length / 2) * rise + 0.13 * Math.cos(u), z - (dx / e) * out];
  };

  // Drivers by their points: the threads of the bell and the cells of the comb.
  const whoRank = ranks(c, "driverId");
  const racers = [...new Set(list.map((r) => r.driverId))].sort((a, b) => (whoRank.get(a) ?? 1e6) - (whoRank.get(b) ?? 1e6) || a - b);
  const seat = new Map(racers.map((d, i) => [d, i]));
  const who01 = (d: number) => (seat.get(d) ?? 0) / Math.max(1, racers.length);
  const medusa = (w: number, t: number, q: number): V3 => { const a = TAU * w - Math.PI / 2; const r = 0.42 + (0.18 + 0.62 * t) * Math.min(1.05, q); return [Math.cos(a) * r, 0.5 - 1.72 * t, Math.sin(a) * r]; };
  const dome = (t: number, turn: number, r: number): V3 => { const b = (0.04 + 0.9 * t) * (Math.PI / 2); return [Math.cos(turn) * Math.cos(b) * 1.18 * r, 0.56 + 0.78 * Math.sin(b) * r, Math.sin(turn) * Math.cos(b) * 1.18 * r]; };
  const cells = comb(Math.max(1, racers.length));
  const wide = Math.min(0.31, 1.75 / Math.max(1, ...cells.map(([x, z]) => Math.hypot(x, z) + 1)));
  /** Turns of a coil from the first race to the last. */
  const coils = Math.max(3, 3 * seasons.length);
  const cell = (i: number, u: number, y: number, r = 0.86): V3 => { const [x, z] = cells[Math.min(cells.length - 1, Math.max(0, Math.round(i)))]; const [a, b] = hexagon(u, wide * r); return [x * wide + a, y, z * wide + b]; };

  // The rose window: a sector for each circuit, in the order in which the career first came to them.
  const circuits = [...new Set(list.map((r) => circuitOf(c, r.raceId)))].filter((x) => x >= 0);
  const plot = new Map(circuits.map((x, i) => [x, i]));
  const m = Math.max(1, circuits.length);
  const visit = new Map<number, [number, number]>();
  for (const own of Map.groupBy([...byRace.keys()], (r) => circuitOf(c, r)).values()) own.forEach((r, i) => visit.set(r, [i, own.length]));
  /** Angle of a race as a share of the circle; `v` 0 to 1 within the part of the sector that belongs to it. */
  const sector = (race: number, v = 0.5) => { const [i, of] = visit.get(race) ?? [0, 1]; return ((plot.get(circuitOf(c, race)) ?? 0) + 0.07 + (0.86 * (i + v)) / of) / m; };
  const rose = (a: number, r: number, y = 0): V3 => [Math.sin(TAU * a) * r, y, -Math.cos(TAU * a) * r];

  // The cascade: points behind whoever led the championship after that weekend.
  const { who } = sums(c);
  const behind = new Map<string, number>();
  let most = 1;
  for (const own of Map.groupBy(list, (r) => r.seasonId).values()) {
    const now = new Map<number, number>();
    for (const [race, rows] of [...Map.groupBy(own, (r) => r.raceId)].sort((a, b) => a[1][0].day - b[1][0].day)) {
      for (const r of rows) now.set(r.driverId, who.get(`${r.driverId} ${race}`) ?? 0);
      const top = Math.max(...now.values());
      for (const r of rows) { const gap = top - now.get(r.driverId)!; behind.set(`${r.driverId} ${race}`, gap); most = Math.max(most, gap); }
    }
  }
  const long = (t: number) => (t - 0.5) * 3.9;
  const deepBy = (s: number, d: number) => (at01(s) - 0.5) * d;
  const fall = (gap: number) => 1.02 - 1.95 * (gap / most) ** 0.62;

  const shapes: Record<Id, FilledShape> = {
    shell: {
      of: (r) => [share(r.day), low(r.finishPosition), slotOf(r)],
      put: ([t, q, s]) => shellAt(t, (TAU * (s + 0.5)) / n, 1 - 0.8 * Math.min(1.05, q)),
      dated: (t, s, deep, n1, n2) => shellAt(t, TAU * ((rand(s, n2) + n1) / n), 0.12 + 0.05 * deep + 0.08 * n2),
      // What is so today lies at the mouth of the shell.
      state: (_s, n1, n2, n3) => shellAt(1 + 0.02 * n1, TAU * n2, 0.95 * Math.sqrt(n3)),
      old: (u, q, j) => shellAt(-0.55 * (1 - u) - 0.02, TAU * j, 0.25 + 0.7 * Math.min(1, q)),
      mark: (t, out) => shellAt(t, 0, 1.12 + out),
      team: (s) => shellAt(1.03, (TAU * (s + 0.5)) / n, 1.16),
      edge: (u, j) => shellAt(u, Math.PI / 2, 1.24 + 0.06 * j),
    },
    wings: {
      of: (r) => [share(r.day), low(r.finishPosition), best.get(`${r.seasonId} ${r.teamId}`) === r.driverId ? 1 : -1, slotOf(r)],
      put: ([t, q, side, s]) => feather(side, s, t, q),
      dated: (t, s, deep, n1, n2) => { const w = Math.sin(Math.PI * (0.08 + 0.84 * t)); const a = TAU * n1; return [Math.cos(a) * w * (0.05 + 0.03 * deep), 0.86 - 1.5 * t + 0.05 * (rand(s, n2) / n), Math.sin(a) * w * (0.05 + 0.03 * deep)]; },
      // The present state is the tail.
      state: (_s, n1, n2, n3) => { const a = (n2 - 0.5) * 1.7; const r = 0.1 + 0.62 * Math.sqrt(n1); return [Math.sin(a) * r, -0.58 - Math.cos(a) * r, -0.2 * r * r + 0.04 * (n3 - 0.5)]; },
      old: (u, q, j) => { const a = TAU * u; const r = 2.26 + 0.14 * q; return [Math.sin(a) * r, Math.cos(a) * r * 0.62, -0.8 + 0.04 * j]; },
      mark: (t, out) => [0, 0.86 - 1.5 * t, 0.16 + out * 0.4],
      team: (s) => feather(1, s, 0.5, -0.13),
      edge: (u, j) => [(u - 0.5) * 2.4, -1.5 - 0.03 * j, -0.2],
    },
    colosseum: {
      of: (r) => [share(r.day), low(r.finishPosition)],
      put: ([t, q]) => oval(t, 0.62 + 1.08 * q, -0.74 + 1.18 * q ** 1.45),
      // The wall outside of the stands: one storey each for people, money and factory.
      dated: (t, s, deep, n1, n2) => oval(t, 1.98 + 0.04 * n1, -0.72 + 0.5 * deep + 0.36 * (s < 0 ? n2 : (s + 0.5) / n)),
      state: (_s, n1, n2, n3) => { const r = 0.5 * Math.sqrt(n3); return [Math.cos(TAU * n2) * r * 1.12, -0.8 + 0.02 * n1, Math.sin(TAU * n2) * r * 0.86]; },
      old: (u, q, j) => oval(u, 2.24 + 0.12 * q, -0.84 - 0.03 * j),
      mark: (t, out) => oval(t, 1.86 + out, 0.66),
      team: (s) => oval((s + 0.5) / n, 2.1, 0.82),
      edge: (u, j) => oval(u, 2.12, -0.8 - 0.03 * j),
    },
    eight: {
      of: (r) => [lap(r.day), low(r.finishPosition)],
      put: ([T, q]) => eight(T, q),
      dated: (t, s, deep, n1, n2) => { const p = eight(lap(lo + t * (hi - lo)), 1.42 + 0.13 * deep + 0.1 * n1); return [p[0], p[1] - 0.05 - 0.04 * n2 - (s < 0 ? 0.04 : 0), p[2]]; },
      state: (_s, n1, n2, n3) => { const y = 1 - 2 * n1; const w = Math.sqrt(1 - y * y); const r = 0.17 * Math.cbrt(n3); return [Math.cos(TAU * n2) * w * r, y * r, Math.sin(TAU * n2) * w * r]; },
      old: (u, q, j) => { const p = eight(u, 0.5 - (0.5 - Math.min(1, q)) * 0.7); return [p[0], -(seasons.length / 2) * rise - 0.4 - 0.03 * j, p[2]]; },
      mark: (t, out) => eight(lap(lo + t * (hi - lo)), -0.22 - out),
      team: (s) => [2.12, (0.5 - at01(s)) * 1.3, 0],
      edge: (u, j) => [-2.12 - 0.03 * j, (0.5 - u) * 1.3, 0],
    },
    medusa: {
      of: (r) => [share(r.day), who01(r.driverId), low(r.finishPosition)],
      put: ([t, w, q]) => medusa(w, t, q),
      dated: (t, s, deep, n1, n2) => dome(t, TAU * ((rand(s, n1) + n2) / n), 1 - 0.07 * deep),
      state: (_s, n1, n2, n3) => { const r = 0.27 * Math.cbrt(n3); const y = 1 - 2 * n1; const e = Math.sqrt(1 - y * y); return [Math.cos(TAU * n2) * e * r, 0.82 + y * r, Math.sin(TAU * n2) * e * r]; },
      old: (u, q, j) => disc(u, 1.34 + 0.12 * q, 0.5 - 0.04 * j),
      mark: (t, out) => [0, 0.5 - 1.72 * t, out * 0.4],
      team: (s) => dome(0.06, TAU * ((s + 0.5) / n), 1.1),
      edge: (u, j) => disc(u, 1.24, 0.52 - 0.02 * j),
    },
    rosette: {
      of: (r) => [sector(r.raceId), low(r.finishPosition)],
      put: ([a, q]) => rose(a, 0.4 + 0.98 * q, 0.34 * (1 - Math.min(1, q)) ** 2),
      dated: (t, _s, deep, n1, n2) => rose(0.01 + 0.98 * t, 2.02 + 0.06 * deep + 0.04 * n1, -0.04 - 0.05 * n2),
      state: (_s, n1, n2, n3) => rose(n2, 0.3 * Math.sqrt(n3), 0.42 + 0.08 * (n1 - 0.5)),
      old: (u, q, j) => rose(u, 2.3 + 0.12 * q, -0.1 - 0.03 * j),
      mark: (t, out) => rose(0.01 + 0.98 * t, 1.98 + out * 0.6, -0.06),
      team: (s) => rose((s + 0.5) / n, 2.24, -0.02),
      edge: (u, j) => rose(u, 1.5 + 0.02 * j, 0.02),
    },
    hive: {
      of: (r) => [share(r.day), seat.get(r.driverId) ?? 0, low(r.finishPosition)],
      put: ([t, i, q]) => cell(i, t * coils, -0.6 + 1.5 * t, 0.1 + 0.84 * (1 - Math.min(1, q))),
      dated: (t, s, deep, n1, n2) => { const [x, z] = hexagon((rand(s, n1) + n2) / n, 1.92 + 0.42 * t); return [x, -0.7 - 0.04 * deep, z]; },
      state: (_s, n1, n2, n3) => { const [x, z] = hexagon(n2, 1.8 * Math.sqrt(n3)); return [x, -0.86 - 0.05 * n1, z]; },
      old: (u, q, j) => { const [x, z] = hexagon(u, 2.26 + 0.12 * q); return [x, -0.8 - 0.03 * j, z]; },
      mark: (t, out) => [-1.95 - out, -0.6 + 1.5 * t, 0],
      team: (s) => { const [x, z] = hexagon((s + 0.5) / n, 2.44); return [x, -0.62, z]; },
      edge: (u, j) => { const [x, z] = hexagon(u, 2.4); return [x, -0.84 - 0.02 * j, z]; },
    },
    cascade: {
      of: (r) => [share(r.day), behind.get(`${r.driverId} ${r.raceId}`) ?? most, slotOf(r)],
      put: ([t, gap, s]) => [long(t), fall(Math.min(most, Math.max(0, gap))), deepBy(s, -1.2)],
      dated: (t, s, deep, n1, n2) => [long(t), -1.12 - 0.05 * deep - 0.05 * n1, deepBy(rand(s, n2), -1.3)],
      // The present state lies as a pool where the water arrives.
      state: (_s, n1, n2, n3) => { const r = 0.5 * Math.sqrt(n1); return [2.45 + Math.cos(TAU * n2) * r, -1.17 + 0.03 * n3, Math.sin(TAU * n2) * r]; },
      old: (u, q, j) => [-2.05 - 0.7 * (1 - u), 1.02 - 1.9 * Math.min(1, q), (j - 0.5) * 1.1],
      mark: (t, out) => [long(t), 1.12 + out * 0.4, 0.66],
      team: (s) => [2.0, 1.12, deepBy(s, -1.2)],
      edge: (u, j) => [(u - 0.5) * 4.2, -1.34 - 0.04 * j, 0.7],
    },
  };

  const weekend = weekendsOf(byRace, share);
  fill<Id>(c, l, noise, {
    ids: HALLS, shapes, list, share, slot, low,
    thing: (id, i, kind) => {
      if (kind === "circuit") return id === "rosette" && plot.has(i) ? rose((plot.get(i)! + 0.5) / m, 1.46, 0) : null;
      return id === "medusa" ? medusa(who01(i), 0, 0.9) : id === "hive" && seat.has(i) ? cell(seat.get(i)!, 0, 1, 0) : null;
    },
    field: (id, tm, k, piece, here) => {
      const s = slot.get(tm) ?? 0;
      // The skin of the shell: a rib for each constructor that stands out where it scored.
      if (id === "shell") return shellAt(here.t, (TAU * (s + 0.06 + (0.88 * k) / 8)) / n, 1.04 + 0.16 * here.won * Math.sin((Math.PI * (k + 0.5)) / 9));
      // The cloth of a feather reaches as far out as the constructor scored that weekend, on both wings alike.
      if (id === "wings") return feather(k < 4 ? 1 : -1, s, here.t, 0, (Math.abs(k - 4) / 4) * (0.35 + 0.65 * here.won));
      // The bell: a panel for each constructor, from its first day at the rim to the last at the crown.
      if (id === "medusa") return dome(here.t, (TAU * (s + 0.04 + (0.92 * k) / 8)) / n, 1.02 + 0.2 * here.won * Math.sin((Math.PI * (k + 0.5)) / 9));
      // A wall of light on the left edge of the track, as high as the points.
      if (id === "eight") { const p = eight(lap(lo + here.t * (hi - lo)), -0.04 - 0.02 * s); return [p[0], p[1] + (k / 8) * 0.3 * here.won, p[2]]; }
      if (id === "colosseum") { const w = weekend(piece.t); if (!w) return null; return oval(w.t + (((s + 0.5) / n - 0.5 + (k / 8 - 0.5) * 0.06) * 0.7) / Math.max(1, byRace.size), 1.8, 0.56 + (piece.end ? 0.62 * piece.won : 0)); }
      if (id !== "rosette") return null;
      const w = weekend(piece.t);
      if (!w) return null;
      return rose(sector(w.race, (s + 0.15 + (0.7 * k) / 8) / n), piece.won > 0 ? 1.5 + (piece.end ? 0.42 * piece.won : 0) : 1.5, 0);
    },
  });

  // --- What they are read against ---------------------------------------------------------------------------------------------
  const loop = (f: (u: number) => V3, steps = 96) => Array.from({ length: steps + 1 }, (_, i) => f(i / steps));
  const ringed = (f: (u: number) => V3, steps?: number) => { const x = loop(f, steps); x.push(x[0]); return x; };
  const byYear = (id: Id, out = 0.12) => years.map(({ y, t }) => ({ p: shapes[id].mark(t, out), text: y, head: true }));
  const laps = Math.max(1, seasons.length);
  return {
    shell: { lines: years.map(({ t }) => ringed((u) => shellAt(t, TAU * u, 1.2), 32)), labels: byYear("shell", 0.3) },
    wings: {
      lines: [1, -1].flatMap((side) => teams.map((_, s) => loop((u) => feather(side, s, 0, u), 24))),
      labels: [{ p: [1.5, 1.28, -0.4], text: "Scored more for the constructor", head: true }, { p: [-1.5, 1.28, -0.4], text: "The other car", head: true }],
    },
    colosseum: { lines: [1, 3, 10, 20].map((p) => ringed((u) => shapes.colosseum.put([u, low(p)]))), labels: [...byYear("colosseum"), ...[1, 10, 20].map((p) => ({ p: shapes.colosseum.put([0.25, low(p)]), text: `P${p}` }))] },
    eight: {
      lines: seasons.flatMap((_, i) => [0, 1.0].map((q) => loop((u) => eight(i + u, q), 120))),
      labels: [...years.map(({ y }) => ({ p: eight(Number(y) - firstYear + 0.25, -0.5), text: y, head: true })), { p: eight(laps - 0.96, -0.5), text: "January" }, { p: eight(laps - 0.54, -0.5), text: "June" }],
    },
    medusa: { lines: [ringed((u) => disc(u, 1.18, 0.56)), ...years.map(({ t }) => ringed((u) => disc(u, 0.42, 0.5 - 1.72 * t)))], labels: years.map(({ y, t }) => ({ p: [0, 0.5 - 1.72 * t, 0] as V3, text: y, head: true })) },
    rosette: {
      lines: [...[1, 10, 22].map((p) => ringed((u) => rose(u, 0.4 + 0.98 * low(p), 0.34 * (1 - low(p)) ** 2))), ringed((u) => rose(u, 1.5)), ...circuits.map((_, i): V3[] => [rose(i / m, 0.4, 0.34), rose(i / m, 1.92)])],
      labels: [1, 10, 22].map((p) => ({ p: rose(0, 0.4 + 0.98 * low(p), 0.34 * (1 - low(p)) ** 2), text: `P${p}` })),
    },
    hive: { lines: cells.map((_, i) => ringed((u) => cell(i, u, -0.64, 0.98), 6)), labels: byYear("hive", 0.05) },
    cascade: {
      lines: [0, 25, 100, 200, 400].filter((g) => g <= most).map((g): V3[] => [[-1.98, fall(g), 0.66], [1.98, fall(g), 0.66]]).concat(years.map(({ t }): V3[] => [[long(t), 1.1, 0.66], [long(t), -1.05, 0.66]])),
      labels: [...years.map(({ y, t }) => ({ p: [long(t) + 0.04, 1.2, 0.66] as V3, text: y, head: true })), ...[0, 25, 100, 200, 400].filter((g) => g <= most).map((g) => ({ p: [-2.1, fall(g), 0.66] as V3, text: g ? `${g} behind` : "Leader" }))],
    },
  };
}
