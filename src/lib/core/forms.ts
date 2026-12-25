import { outlineOf } from "../tracks";
import { col, day, isoDay, ofKind, recordDay, type Core } from "./model";
import { circuitOf, nowAt, once, results, weekendOf, type CoreResult } from "./facts";
import type { FormationId, Layout } from "./layout";
import { placer } from "./placer";
import { circuits, ranks } from "./shapes";

/**
 * Five more shapes: the crown, the tree, the orbits, the hourglass and the tracks. Each asks another question of the same
 * results: how the points added up, what a season became for each constructor, who moved where, what the race did to the
 * grid, and in which order a circuit was left. Deterministic, and every place in them has a written meaning.
 */
type V3 = [number, number, number];
type Placed = Pick<Layout, "count" | "nodeCount" | "positions" | "time" | "team" | "set" | "row" | "first" | "threads" | "family"> & { /** The places are known already: only what they are read against is worked out. */ filled?: boolean };
const TAU = Math.PI * 2;
export const MORE = ["crown", "tree", "orbits", "hourglass", "tracks"] as const satisfies readonly FormationId[];
type Id = (typeof MORE)[number];

export type Forms = {
  /** Points of the season as a height, for a driver and for a constructor; the ring at a height. */
  crown: { floor: number; most: number; at: (t: number, points: number) => V3 };
  tree: { seasons: { node: number; year: number; y: number }[]; tips: { node: number; p: V3 }[]; ground: number; top: number };
  orbits: { suns: { node: number; p: V3 }[]; rim: number };
  hourglass: { half: number; radius: (place: number) => number };
  tracks: { spots: { node: number; x: number; z: number; size: number; y: number; line: V3[] }[] };
};

/** An outline as points at even steps along it, from -0.5 to 0.5. A circuit without a known outline is a ring. */
const outlines = new Map<string, (s: number) => [number, number]>();
export function outline(name: string): (s: number) => [number, number] {
  const known = outlines.get(name);
  if (known) return known;
  const path = outlineOf(name)?.path;
  let at = (s: number): [number, number] => [Math.sin(TAU * s) * 0.42, -Math.cos(TAU * s) * 0.42];
  if (path) {
    const raw = [...path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
    const [x0, x1, y0, y1] = [Math.min(...raw.map((p) => p[0])), Math.max(...raw.map((p) => p[0])), Math.min(...raw.map((p) => p[1])), Math.max(...raw.map((p) => p[1]))];
    const wide = Math.max(1, x1 - x0, y1 - y0);
    const p = [...raw, raw[0]].map(([x, y]) => [(x - (x0 + x1) / 2) / wide, (y - (y0 + y1) / 2) / wide] as const);
    const far = [0];
    for (let i = 1; i < p.length; i++) far.push(far[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const all = far.at(-1)! || 1;
    at = (s) => {
      const d = (((s % 1) + 1) % 1) * all;
      let [a, b] = [0, far.length - 1];
      while (b - a > 1) { const m = (a + b) >> 1; if (far[m] <= d) a = m; else b = m; }
      const u = (d - far[a]) / Math.max(1e-9, far[b] - far[a]);
      return [p[a][0] + (p[b][0] - p[a][0]) * u, p[a][1] + (p[b][1] - p[a][1]) * u];
    };
  }
  outlines.set(name, at);
  return at;
}

/** What a driver, and what a constructor, had scored in the season once a weekend was over, the sprint included. */
export const sums = (c: Core) => once(c, "sums after a weekend", () => {
  const [who, team] = [new Map<string, number>(), new Map<string, number>()];
  const [ofWho, ofTeam] = [new Map<string, number>(), new Map<string, number>()];
  const weekends = [...Map.groupBy(results(c), (r) => r.raceId)].sort((a, b) => a[1][0].day - b[1][0].day);
  for (const [race, list] of weekends) {
    for (const r of list) {
      const [k, m] = [`${r.seasonId} ${r.driverId}`, `${r.seasonId} ${r.teamId}`];
      ofWho.set(k, (ofWho.get(k) ?? 0) + r.points);
      ofTeam.set(m, (ofTeam.get(m) ?? 0) + r.points);
    }
    for (const r of list) { who.set(`${r.driverId} ${race}`, ofWho.get(`${r.seasonId} ${r.driverId}`)!); team.set(`${r.teamId} ${race}`, ofTeam.get(`${r.seasonId} ${r.teamId}`)!); }
  }
  return { who, team };
});

export function layoutForms(c: Core, l: Placed, noise: (n: number) => number): Forms {
  const list = results(c).filter((r) => r.session === "race");
  const put = placer<Id>(l.positions, MORE);
  const [lo, hi] = c.span;
  const share = (d: number) => Math.min(1, Math.max(0, (d - lo) / Math.max(1, hi - lo)));
  const teams = ofKind(c, "team");
  const pasts = ofKind(c, "past");
  const teamRank = ranks(c, "teamId");
  const driverRank = ranks(c, "driverId");
  const byRank = [...teams].sort((a, b) => (teamRank.get(a) ?? 99) - (teamRank.get(b) ?? 99) || a - b);
  const of = weekendOf(c);
  const rankOf = (r: { finishPosition: number | null }) => (r.finishPosition != null ? Math.min(1, (r.finishPosition - 1) / 21) : 1.05);
  const seasons = ofKind(c, "season").filter((s) => list.some((r) => r.seasonId === s)).sort((a, b) => c.nodes[a].n.localeCompare(c.nodes[b].n));
  const yearOf = (s: number) => Number(c.nodes[s].n.match(/\d{4}/)?.[0] ?? 0);
  const years = seasons.map(yearOf);
  const seen = new Map<number, [season: number, part: number]>();
  /** Season, by its place in the career, and the part of its year. */
  const moment = (d: number) => {
    let x = seen.get(d);
    if (!x) {
      const iso = isoDay(d);
      const y = Number(iso.slice(0, 4));
      const i = years.indexOf(y);
      seen.set(d, (x = [i >= 0 ? i : y < (years[0] ?? y) ? 0 : Math.max(0, seasons.length - 1), (d - day(`${iso.slice(0, 4)}-01-01`)) / 366]));
    }
    return x;
  };
  const turn = (t: number) => TAU * (0.02 + 0.96 * t);
  const ease = (u: number) => u * u * (3 - 2 * u);
  const mix = (a: number, b: number, u: number) => a + (b - a) * u;

  // --- Crown: the points of a season add up; the ring is the date. Inside it the constructors, on a scale of their own ---
  const { who: sumOf, team: sumOfTeam } = sums(c);
  const [most, mostTeam] = [Math.max(1, ...sumOf.values()), Math.max(1, ...sumOfTeam.values())];
  const FLOOR = -0.86;
  const crown = (t: number, points: number, inside = false): V3 => {
    const h = points / (inside ? mostTeam : most);
    const r = inside ? 0.62 + 0.16 * h ** 1.5 : 1.34 + 0.4 * h ** 1.5;
    return [Math.cos(turn(t)) * r, FLOOR + h * (inside ? 1.05 : 1.78), Math.sin(turn(t)) * r];
  };

  // --- Tree: every season a whorl of boughs, one per constructor, always in the same direction ----------------------------
  const GROUND = -1.08;
  const BOUGH = 1.32;
  const rise = Math.min(0.56, 1.25 / Math.max(1, seasons.length - 1));
  const whorl = (s: number) => (seasons.length > 1 ? -0.52 + s * rise : -0.15);
  const summit = whorl(Math.max(0, seasons.length - 1)) + 0.2;
  const direction = new Map(byRank.map((n, i) => [n, (TAU * (i + 1)) / (teams.length + 1)]));
  // Two drivers of a constructor are the two sides of its bough, by their starts in that season.
  const sides = new Map<string, number>();
  for (const [k, l2] of Map.groupBy(list, (r) => `${r.seasonId} ${r.teamId}`)) {
    const crew = [...Map.groupBy(l2, (r) => r.driverId)].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]);
    crew.forEach(([d], i) => sides.set(`${k} ${d}`, i === 0 ? -1 : i === 1 ? 1 : (i % 2 ? 0.45 : -0.45)));
  }
  const bough = (s: number, team: number, u: number, lift = 0, side = 0): V3 => {
    const a = direction.get(team) ?? 0;
    const r = 0.05 + BOUGH * u;
    const w = side * 0.13 * u;
    return [Math.cos(a) * r - Math.sin(a) * w, whorl(s) + (0.08 * u + 0.34 * u ** 2.2) * (rise / 0.62) + lift * (0.25 + 0.75 * u) * (rise / 0.62), Math.sin(a) * r + Math.cos(a) * w];
  };
  /** Leaves: the better the place, the higher above the bough. */
  const leaf = (r: CoreResult): V3 => { const [s, u] = moment(r.day); return bough(s, r.teamId, u, 0.05 + 0.27 * (1 - Math.min(1, rankOf(r))), sides.get(`${r.seasonId} ${r.teamId} ${r.driverId}`) ?? 0); };
  const root = (k: number, v: number, j = 0): V3 => { const a = (TAU * (k + 0.5)) / Math.max(1, pasts.length) + j * 0.12 * v; return [Math.cos(a) * (0.05 + 1.05 * v), GROUND - 0.42 * v ** 0.7, Math.sin(a) * (0.05 + 1.05 * v)]; };

  // --- Orbits: every constructor a system, the best scorer in the middle. Its drivers circle it, one turn is the career ----
  const suns = byRank.map((node, i): { node: number; p: V3 } => { const r = 0.55 * Math.sqrt(i); return { node, p: [Math.cos(i * 2.399963) * r, (noise(i + 71) - 0.5) * 0.3 * Math.min(1, i), Math.sin(i * 2.399963) * r] }; });
  const sun = new Map(suns.map((x) => [x.node, x.p]));
  const lean = new Map(byRank.map((n, i) => [n, [(noise(i + 11) - 0.5) * 0.9, (noise(i + 23) - 0.5) * 0.9] as const]));
  const paths = new Map<string, number>();
  for (const [t, l2] of Map.groupBy(list, (r) => r.teamId)) {
    const crew = [...Map.groupBy(l2, (r) => r.driverId)].map(([d, x]) => [d, x.reduce((n, r) => n + r.points, 0)] as const).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    crew.forEach(([d], i) => paths.set(`${t} ${d}`, 0.19 + Math.min(0.08, 0.2 / Math.max(1, crew.length - 1)) * i));
  }
  const around = (team: number, r: number, a: number, h = 0): V3 => {
    const [p, [x, z]] = [sun.get(team) ?? [0, 0, 0], lean.get(team) ?? [0, 0]];
    const [px, pz] = [Math.cos(a) * r, Math.sin(a) * r];
    return [p[0] + px, p[1] + h + px * Math.sin(x) + pz * Math.sin(z), p[2] + pz];
  };
  const orbit = (r: CoreResult, t: number, q: number): V3 => around(r.teamId, (paths.get(`${r.teamId} ${r.driverId}`) ?? 0.2) + (q - 0.5) * 0.045, turn(t));
  const RIM = Math.max(1.5, 0.55 * Math.sqrt(Math.max(1, teams.length - 1)) + 0.62);
  const rim = (t: number, r = 0): V3 => [Math.cos(turn(t)) * (RIM + r), 0, Math.sin(turn(t)) * (RIM + r)];

  // --- Hourglass: the grid above, the flag below ---------------------------------------------------------------------------
  const TALL = 1.14;
  const wide = (q: number) => 0.1 + 1.16 * Math.min(1.06, q);
  /** From the grid (v 0) to the flag (v 1), drawn together in the middle. */
  const glass = (t: number, up: number, down: number, v: number): V3 => {
    const r = mix(wide(up), wide(down), ease(v)) * (1 - 0.62 * Math.sin(Math.PI * v) ** 0.8);
    const a = turn(t) + 1.5 * (v - 0.5) * Math.sin(Math.PI * Math.min(1, Math.max(0, v))) + 0.5 * (v - 0.5);
    return [Math.cos(a) * r, TALL * (1 - 2 * v), Math.sin(a) * r];
  };
  const start = (r: CoreResult) => (r.gridPosition != null ? Math.min(1, (r.gridPosition - 1) / 21) : null);

  // --- Tracks: every circuit as its outline, a layer for every race held there ----------------------------------------------
  const order = [...circuits(c).keys()];
  const cols = Math.max(1, Math.min(order.length || 1, Math.ceil(Math.sqrt(order.length * 1.45))));
  const lines = Math.max(1, Math.ceil(order.length / cols));
  const cell = Math.min(3.9 / cols, 2.9 / lines, 1.4);
  const layers = new Map<number, number[]>();
  for (const r of list) { const n = circuitOf(c, r.raceId); const own = layers.get(n) ?? layers.set(n, []).get(n)!; if (!own.includes(r.raceId)) own.push(r.raceId); }
  const step = Math.min(0.15, 0.62 / Math.max(1, ...[...layers.values()].map((x) => x.length)));
  const BASE = -0.12;
  const spots = order.map((node, i) => {
    const line = Math.floor(i / cols);
    const inLine = Math.min(cols, order.length - line * cols);
    return { node, x: ((i % cols) - (inLine - 1) / 2) * cell, z: (line - (lines - 1) / 2) * cell, size: cell * 0.74, y: BASE, path: outline(c.nodes[node].n) };
  });
  const spotOf = new Map(spots.map((s) => [s.node, s]));
  const track = (node: number, s: number, y: number): V3 | null => { const p = spotOf.get(node); if (!p) return null; const [x, z] = p.path(s); return [p.x + x * p.size, y, p.z + z * p.size]; };
  const layer = (race: number) => BASE + step * Math.max(0, layers.get(circuitOf(c, race))?.indexOf(race) ?? 0);
  /** The winner at the end of the outline, the others behind, a twenty-second part of it each. Who has no place lies inside. */
  const lap = (r: CoreResult, back = 0): V3 => {
    const node = circuitOf(c, r.raceId);
    if (r.finishPosition == null) { const p = spotOf.get(node); const a = TAU * noise(r.driverId * 31 + 7); return p ? [p.x + Math.cos(a) * p.size * 0.05, layer(r.raceId), p.z + Math.sin(a) * p.size * 0.05] : [0, -2, 0]; }
    return track(node, 1 - 1e-4 - (Math.min(22, r.finishPosition) - 1 + back) / 22, layer(r.raceId)) ?? [0, -2, 0];
  };
  /** A place in the order of another session of the weekend: along the same outline, a little inside or outside of it. */
  const beside = (node: number, back: number, y: number, wide: number): V3 | null => { const p = spotOf.get(node); const m = track(node, 1 - 1e-4 - back / 22, y); return p && m ? [p.x + (m[0] - p.x) * wide, y, p.z + (m[2] - p.z) * wide] : null; };
  const held = [...new Map(list.map((r) => [r.raceId, r.day]))].sort((a, b) => a[1] - b[1]);
  /** The race a day leads up to; after the last one that is run, the last. */
  const towards = (d: number) => { let [a, b] = [0, held.length - 1]; while (a < b) { const m = (a + b) >> 1; if (held[m][1] >= d) b = m; else a = m + 1; } return held[a]?.[0] ?? -1; };
  /** Around the circuit of the next race: a part of the ring for each constructor, the layer of that race. */
  const around_ = (d: number, team: number, deep: number, n1: number, n2: number): V3 | null => {
    const race = towards(d);
    const p = race < 0 ? undefined : spotOf.get(circuitOf(c, race));
    if (!p) return null;
    const a = TAU * nowAt(teams.indexOf(team), teams.length, 0, n1, 0)[0];
    const r = cell * (0.425 + 0.02 * deep + 0.012 * n2);
    return [p.x + Math.cos(a) * r, layer(race), p.z + Math.sin(a) * r];
  };
  /** Where a constructor scored the most points: there it stands. */
  const best = new Map([...Map.groupBy(results(c), (r) => r.teamId)].map(([t, l2]) => [t, [...Map.groupBy(l2, (r) => circuitOf(c, r.raceId))].map(([n, x]) => [n, x.reduce((s, r) => s + r.points, 0)] as const).filter(([n]) => spotOf.has(n)).sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]))[0]?.[0] ?? -1]));
  const [halfX, halfZ] = [(cols * cell) / 2 + 0.16, (lines * cell) / 2 + 0.16];
  const frame = (t: number, out = 0): V3 => {
    const v = ((((t * 4) % 4) + 4) % 4);
    const [side, k] = [Math.floor(v), v % 1];
    const [X, Z] = [halfX + out, halfZ + out];
    return side === 0 ? [mix(-X, X, k), BASE, -Z] : side === 1 ? [X, BASE, mix(-Z, Z, k)] : side === 2 ? [mix(X, -X, k), BASE, Z] : [-X, BASE, mix(Z, -Z, k)];
  };

  /** What each constructor had after its weekends: day, points of the season, season. */
  const curves = new Map([...Map.groupBy(list, (r) => r.teamId)].map(([t, l2]) => [t, [...new Map(l2.map((r) => [r.day, [r.day, sumOfTeam.get(`${t} ${r.raceId}`) ?? 0, r.seasonId] as const])).values()].sort((a, b) => a[0] - b[0])]));

  // --- Things ---------------------------------------------------------------------------------------------------------------
  const last = new Map<number, CoreResult>();
  for (const r of list) if ((last.get(r.driverId)?.day ?? -Infinity) <= r.day) last.set(r.driverId, r);
  const kinds = new Map<string, number[]>();
  c.nodes.forEach((n, i) => (kinds.get(n.k) ?? kinds.set(n.k, []).get(n.k)!).push(i));
  const disc = (u: number, r: number, y: number): V3 => [Math.cos(TAU * u) * r, y, Math.sin(TAU * u) * r];
  const top = Math.max(0, seasons.length - 1);
  if (!l.filled) c.nodes.forEach((n, i) => {
    if (n.k === "table") return;
    const mine = kinds.get(n.k)!;
    const u = (mine.indexOf(i) + 0.5) / mine.length;
    const d = n.t ? day(n.t) : null;
    const t = d == null ? null : share(d);
    const team = l.team[i];
    const j = noise(i + 3);
    if (n.k === "past" || n.k === "former") {
      const old = n.k === "past";
      put("crown", i, disc(u, old ? 1.0 : 0.9, FLOOR - 0.42));
      put("tree", i, old ? root(mine.indexOf(i), 1.04) : root(j * pasts.length, 0.5 + 0.5 * noise(i + 9), j - 0.5));
      put("orbits", i, disc(u, RIM + (old ? 0.6 : 0.72), old ? 0 : 0.06));
      put("hourglass", i, disc(u, old ? 1.72 : 1.84, -TALL));
      put("tracks", i, [mix(-halfX, halfX, u), BASE - (old ? 0.95 : 1.05), halfZ]);
      return;
    }
    const r = n.k === "driver" ? last.get(i) : undefined;
    if (n.k === "season") {
      const s = seasons.indexOf(i);
      const when = share(day(`${yearOf(i) || 2024}-01-01`));
      put("crown", i, disc(turn(when) / TAU, 1.62, FLOOR));
      put("tree", i, [0, s >= 0 ? whorl(s) : summit + 0.1 * u, 0]);
      put("orbits", i, rim(when, 0.16));
      put("hourglass", i, [0, 0.1 * (u - 0.5), 0]);
      put("tracks", i, frame(when, 0.16));
    } else if (n.k === "race" && d != null) {
      const [s, v] = moment(d);
      put("crown", i, disc(turn(t!) / TAU, 1.42, FLOOR));
      // The one direction that belongs to no constructor holds the calendar.
      put("tree", i, [0.05 + BOUGH * v, whorl(s) + (0.08 * v + 0.34 * v ** 2.2) * (rise / 0.62), 0]);
      put("orbits", i, rim(t!));
      put("hourglass", i, disc(turn(t!) / TAU, 0.95, 0));
      put("tracks", i, track(circuitOf(c, i), 0, layer(i) + 0.012) ?? frame(t!, 0.08));
    } else if (n.k === "team") {
      const a = direction.get(i)!;
      const end = curves.get(i)?.at(-1);
      put("crown", i, end ? crown(share(end[0]) + 0.012, end[1], true) : disc((teams.indexOf(i) + 0.5) / teams.length, 0.44, FLOOR));
      put("tree", i, bough(top, i, 1.06));
      put("orbits", i, sun.get(i)!);
      put("hourglass", i, disc(a / TAU, 1.5, 0));
      const p = spotOf.get(best.get(i) ?? -1);
      put("tracks", i, p ? [p.x + Math.cos(a) * cell * 0.16, BASE + step * (layers.get(p.node)?.length ?? 1) + 0.09, p.z + Math.sin(a) * cell * 0.16] : frame((teams.indexOf(i) + 0.5) / teams.length, 0.3));
    } else if (r) {
      const q = rankOf(r);
      const lead = crown(share(r.day), sumOf.get(`${i} ${r.raceId}`) ?? 0);
      put("crown", i, [lead[0] * 1.03, lead[1] + 0.04, lead[2] * 1.03]);
      const [s, v] = moment(r.day);
      put("tree", i, bough(s, r.teamId, Math.min(1, v + 0.05), 0.3, (sides.get(`${r.seasonId} ${r.teamId} ${i}`) ?? 0) * 1.1));
      put("orbits", i, orbit(r, Math.min(1, share(r.day) + 0.03), q));
      put("hourglass", i, disc((driverRank.get(i) ?? 0) / Math.max(1, driverRank.size), 1.5, -TALL));
      // Above the place where the last race ended.
      const m = lap(r);
      put("tracks", i, [m[0], m[1] + 0.05, m[2]]);
    } else if (n.k === "circuit") {
      put("crown", i, disc(u, 1.86, FLOOR - 0.04));
      put("tree", i, disc(u, 1.3, GROUND));
      put("orbits", i, disc(u, RIM + 0.34, 0));
      put("hourglass", i, disc(u, 1.5, TALL));
      const p = spotOf.get(i);
      put("tracks", i, p ? [p.x, BASE + step * (layers.get(i)?.length ?? 1) + 0.03, p.z] : frame(u, 0.54));
    } else {
      // What has no date is of today.
      const at = t ?? 1;
      const [s, v] = d != null ? moment(d) : [top, 0.92 + 0.08 * noise(i + 5)];
      put("crown", i, team >= 0 ? disc((teams.indexOf(team) + 0.15 + 0.7 * j) / teams.length, 0.12 + 0.24 * noise(i + 5), FLOOR) : disc(j, 1.96, FLOOR - 0.04));
      put("tree", i, team >= 0 ? bough(s, team, v, -0.12 - 0.2 * j, (noise(i + 8) - 0.5) * 2.2) : disc(j, 0.9 + 0.3 * noise(i + 5), GROUND));
      put("orbits", i, team >= 0 ? around(team, 0.435 + 0.03 * j, turn(at)) : disc(j, RIM + 0.44, 0));
      put("hourglass", i, team >= 0 ? disc((direction.get(team) ?? 0) / TAU + 0.05 * (j - 0.5), 1.5 + 0.12 * noise(i + 5), 0.2 * (noise(i + 8) - 0.5)) : disc(j, 1.62, TALL));
      put("tracks", i, (d != null ? around_(d, team, 2, j, noise(i + 8)) : null) ?? frame(team >= 0 ? (teams.indexOf(team) + 0.15 + 0.7 * j) / teams.length : 1, 0.34 + 0.06 * noise(i + 8)));
    }
  });

  // --- Records ----------------------------------------------------------------------------------------------------------------
  if (!l.filled) c.sets.forEach((s, si) => {
    if (s.family === "archive") return;
    const link = (k: string) => s.links.indexOf(k as never);
    const [T, P, R, Y, C] = [link("team"), link("driver") >= 0 ? link("driver") : link("staff"), link("race"), link("past"), link("circuit")];
    const placed = col(s, "position");
    s.rows.forEach((r, ri) => {
      const i = l.first[si] + ri;
      const [n1, n2, n3] = [noise(i + 51), noise(i + 53), noise(i + 57)];
      const get = (k: number) => (k >= 0 && typeof r[k] === "number" && (r[k] as number) >= 0 ? (r[k] as number) : -1);
      const [who, race] = [get(P), get(R)];
      const team = get(T) >= 0 ? get(T) : l.team[i];
      if (s.family === "before") {
        // Below the crown and the tracks, in the roots, outside of the rim: apart from the career in every shape.
        const k = pasts.indexOf(get(Y));
        const u = k < 0 ? n1 : (k + n1) / Math.max(1, pasts.length);
        const place = placed >= 0 ? (r[placed] as number | null) : null;
        put("crown", i, disc(u, 0.94 + 0.1 * n2, FLOOR - 0.3 - 0.12 * n3));
        put("tree", i, root(k < 0 ? n1 * pasts.length : k, k < 0 ? 0.08 * n2 : 0.12 + 0.88 * n2, (n3 - 0.5) * 1.6));
        put("orbits", i, disc(u, RIM + 0.52 + 0.14 * n2, (n3 - 0.5) * 0.05));
        put("hourglass", i, disc(u, 1.66 + 0.12 * n2, -TALL + (n3 - 0.5) * 0.06));
        const under = C >= 0 && place ? track(get(C), 1 - (Math.min(30, place) - 1) / 30, BASE - 0.1 - 0.62 * (1 - (k + 0.5) / Math.max(1, pasts.length))) : null;
        put("tracks", i, under ?? [mix(-halfX, halfX, u), BASE - 0.95 + 0.06 * n3, mix(-halfZ, halfZ, n2)]);
        return;
      }
      const result = of(who, team, race);
      const own = result?.ref[0] === si && result.ref[1] === ri;
      const d = recordDay(c, s, r);
      if (result && d != null) {
        const [t, q] = [share(result.day), rankOf(result)];
        const sum = sumOf.get(`${result.driverId} ${race}`) ?? 0;
        put("crown", i, own ? crown(t, sum) : crown(t + (n1 - 0.5) * 0.006, sum * (0.04 + 0.96 * n2)));
        const p = leaf(result);
        put("tree", i, own ? p : [p[0] + (n1 - 0.5) * 0.05, p[1] - 0.09 * n2, p[2] + (n3 - 0.5) * 0.05]);
        const o = orbit(result, t, q);
        put("orbits", i, own ? o : [o[0] + (n1 - 0.5) * 0.03, o[1] + (n2 - 0.5) * 0.05, o[2] + (n3 - 0.5) * 0.03]);
        const up = start(result);
        put("hourglass", i, own || up == null ? glass(t, up ?? q, q, own ? 1 : 0.94 + 0.05 * n1) : glass(t + (n3 - 0.5) * 0.004, up, q, s.id === "qualifying" ? 0 : 0.02 + 0.96 * n1));
        // Qualifying and the sprint have an order of their own; everything else lies behind the car it belongs to.
        const mine = !own && placed >= 0 && s.id !== "awards" ? (r[placed] as number | null) : null;
        const other = mine ? beside(circuitOf(c, race), Math.min(21, mine - 1), layer(race) + (n2 - 0.5) * step * 0.12, s.id === "results" ? 0.93 : 0.86) : null;
        const m = lap(result, own ? 0 : n1);
        put("tracks", i, other ?? (own ? m : [m[0] + (n3 - 0.5) * 0.02 * cell, m[1] + (n2 - 0.3) * step * 0.4, m[2] + (noise(i + 59) - 0.5) * 0.02 * cell]));
        return;
      }
      if (d == null) {
        // The present state: the floor of the crown, the trunk, the suns, the axis of the hourglass, the frame around the tracks.
        const deep = s.family === "people" ? 0 : s.family === "money" ? 1 : 2;
        const [a, out] = nowAt(teams.indexOf(team), teams.length, deep, n1, n2);
        put("crown", i, disc(a, 0.04 + 0.4 * Math.sqrt(out), FLOOR + 0.02 * n3));
        const v = n1 ** 1.25;
        put("tree", i, disc(a, (0.02 + 0.05 * Math.sqrt(n3)) * (1 + 4.5 * (1 - v) ** 7), mix(GROUND, summit, v)));
        put("orbits", i, team >= 0 ? (() => { const p = sun.get(team) ?? [0, 0, 0]; const y = 1 - 2 * n1; const w = 0.095 * Math.cbrt(n3); const z = Math.sqrt(1 - y * y) * w; return [p[0] + Math.cos(TAU * n2) * z, p[1] + y * w, p[2] + Math.sin(TAU * n2) * z] as V3; })() : disc(n1, RIM * (0.2 + 0.8 * Math.sqrt(n2)), (n3 - 0.5) * 0.04));
        put("hourglass", i, disc(a, 0.03 * Math.sqrt(n3) * (1 + 2 * Math.abs(n1 - 0.5)), (n1 - 0.5) * 2 * TALL));
        put("tracks", i, frame(a, 0.14 + 0.16 * out));
        return;
      }
      const t = share(d);
      const [year, v] = moment(d);
      const deep = s.family === "people" ? 0 : s.family === "money" ? 1 : 2;
      put("crown", i, team >= 0 ? disc(turn(t) / TAU, 0.5 + 0.035 * deep + 0.03 * n1, FLOOR + 0.03 * n2) : disc(turn(t) / TAU, 1.42 + 0.06 * n1, FLOOR + 0.02 * n2));
      put("tree", i, team >= 0 ? bough(year, team, v, -0.06 - 0.09 * deep - 0.07 * n1, (n2 - 0.5) * 1.7) : disc(n1, 0.09 + 0.05 * n2, whorl(year) + rise * 0.9 * v));
      put("orbits", i, team >= 0 ? around(team, 0.43 + 0.022 * deep + 0.016 * n1, turn(t), (n2 - 0.5) * 0.02) : rim(t, (n1 - 0.5) * 0.06));
      put("hourglass", i, disc(turn(t) / TAU, 1.02 + 0.05 * deep + 0.03 * n1, (n2 - 0.5) * 0.05));
      const p = race >= 0 ? spotOf.get(circuitOf(c, race)) : undefined;
      put("tracks", i, p ? [p.x + (n1 - 0.5) * p.size * 0.16, layer(race), p.z + (n2 - 0.5) * p.size * 0.16] : (around_(d, team, deep, n2, n1) ?? frame(t, 0.03 * deep + 0.03 * n1)));
    });
  });
  // The archive stays the wide shell around these shapes too.
  if (!l.filled) c.sets.forEach((s, si) => {
    if (s.family !== "archive") return;
    const [a, z] = [l.first[si] * 3, (l.first[si] + s.rows.length) * 3];
    for (const id of MORE) {
      l.positions[id].set(l.positions.reactor.subarray(a, z), a);
      for (const n of ofKind(c, "table")) put(id, n, [...l.positions.reactor.subarray(n * 3, n * 3 + 3)] as V3);
    }
  });

  // --- Lines ------------------------------------------------------------------------------------------------------------------
  const { from, to, part, driver, team, time } = l.threads;
  const count = l.filled ? 0 : l.threads.count;
  const byPoint = new Map(list.map((r) => [l.first[r.ref[0]] + r.ref[1], r]));
  const reached = new Set<number>();
  for (let i = 0; i < count; i++) if (driver[i] >= 0) reached.add(to[i]);
  /** Points of a constructor in the season on a day, straight from one weekend to the next; a new season begins at nothing. */
  const scored = (t: number, d: number) => {
    const l2 = curves.get(t);
    if (!l2?.length) return 0;
    let [a, b] = [0, l2.length - 1];
    if (d <= l2[0][0]) return l2[0][1];
    if (d >= l2[b][0]) return l2[b][1];
    while (b - a > 1) { const m = (a + b) >> 1; if (l2[m][0] <= d) a = m; else b = m; }
    if (l2[a][2] !== l2[b][2]) return d - l2[a][0] < 1.5 ? l2[a][1] : l2[b][0] - d < 1.5 ? l2[b][1] : 0;
    return mix(l2[a][1], l2[b][1], (d - l2[a][0]) / Math.max(1, l2[b][0] - l2[a][0]));
  };
  let strand = 0;
  const draw = placer<Id>(l.threads.positions, MORE);
  for (let i = 0; i < count; i++) {
    const line = (id: Id, p: V3) => draw(id, i, p);
    // Both ends of a piece belong to the same part of a shape.
    const pair = i - (i % 2);
    if (driver[i] < 0) {
      if (i === pair && time[i] < (time[i - 1] ?? 0)) strand++;
      const k = strand % 9;
      const d = lo + time[i] * (hi - lo);
      // The line of a constructor, and under it eight more that fall to the ring.
      line("crown", crown(time[i], scored(team[i], d) * (1 - k / 9) ** 1.3, true));
      const [s, u] = moment(Math.floor(lo + time[pair] * (hi - lo)));
      const v = Math.min(1, u + (i === pair ? 0 : ((time[i] - time[pair]) * (hi - lo)) / 366));
      line("tree", bough(s, team[i], v, 0.022 * Math.sin((TAU * k) / 9), 0.14 * Math.cos((TAU * k) / 9)));
      line("orbits", around(team[i], 0.105 + 0.0045 * k, turn(time[i])));
      line("hourglass", [0, 0, 0]);
      line("tracks", [0, BASE, 0]);
      continue;
    }
    const [a, b] = [byPoint.get(from[i]), byPoint.get(to[i])];
    if (!a || !b) continue;
    const u = part[i];
    const e = ease(u);
    const [ta, tb] = [share(a.day), share(b.day)];
    const [qa, qb] = [rankOf(a), rankOf(b)];
    const [pa, pb] = [sumOf.get(`${a.driverId} ${a.raceId}`) ?? 0, sumOf.get(`${b.driverId} ${b.raceId}`) ?? 0];
    // A new season begins at nothing: the line falls to the ring, runs on through the winter and rises again.
    line("crown", a.seasonId === b.seasonId ? crown(mix(ta, tb, u), mix(pa, pb, u)) : crown(mix(ta, tb, Math.min(1, Math.max(0, (u - 1 / 16) / (14 / 16)))), u === 0 ? pa : u === 1 ? pb : 0));
    if (a.seasonId === b.seasonId) {
      const [la, lb] = [leaf(a), leaf(b)];
      line("tree", [mix(la[0], lb[0], u), mix(la[1], lb[1], e), mix(la[2], lb[2], u)]);
    } else line("tree", leaf(a));
    if (a.teamId === b.teamId) line("orbits", orbit(a, mix(ta, tb, u), mix(qa, qb, e)));
    else { const [oa, ob] = [orbit(a, ta, qa), orbit(b, tb, qb)]; line("orbits", [mix(oa[0], ob[0], e), mix(oa[1], ob[1], u) + Math.sin(Math.PI * u) * 0.55, mix(oa[2], ob[2], e)]); }
    // A piece is one race from the grid to the flag; the first of a run holds the race it starts from as well.
    const opens = !reached.has(from[i]);
    const early = opens && part[pair] < 0.5;
    const r = early ? a : b;
    const v = opens ? (early ? u * 2 : u * 2 - 1) : u;
    const g = start(r);
    line("hourglass", g == null ? glass(share(r.day), rankOf(r), rankOf(r), 1) : glass(share(r.day), g, rankOf(r), v));
    line("tracks", r.finishPosition == null ? lap(r) : lap(r, 1 - v));
  }

  return {
    crown: { floor: FLOOR, most, at: (t, points) => crown(t, points) },
    tree: { seasons: seasons.map((node, i) => ({ node, year: years[i], y: whorl(i) })), tips: byRank.map((node) => ({ node, p: bough(top, node, 1.14) })), ground: GROUND, top: summit },
    orbits: { suns, rim: RIM },
    hourglass: { half: TALL, radius: (p) => wide((p - 1) / 21) },
    tracks: { spots: spots.map(({ path, ...s }) => ({ ...s, line: Array.from({ length: 49 }, (_, i): V3 => { const [x, z] = path(i / 48); return [s.x + x * s.size, BASE, s.z + z * s.size]; }) })) },
  };
}
