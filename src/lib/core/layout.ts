import { col, day, recordDay, type Core } from "./model";
import { outlineOf } from "../tracks";
import { nowAt } from "./facts";
import { layoutShapes, layoutSpace, PLAIN_AXES, type Axes, type Shapes, type SpaceFrame } from "./shapes";
import { placer } from "./placer";
import { layoutForms, MORE, type Forms } from "./forms";
import { FIGURES, layoutFigures, type Figures } from "./figures";
import { layoutLogic, LOGIC, type Logic } from "./logic";
import { HALLS, layoutHalls, type Halls } from "./halls";
import { layoutWays, WAYS, type Ways } from "./ways";
import type { Family } from "./types";

/**
 * Formations of the Core. Each places every record by its values, so a shape can be read: the angle, the height or the
 * distance means something and FORMATIONS says what. Deterministic: the same career always takes the same shape.
 */
export const FORMATIONS = [
  { id: "reactor", label: "Reactor", reads: "Around the ring: date. Each band of field lines is a constructor, hot where it scored. Inside: every dated record. Column: the present state." },
  { id: "vortex", label: "Vortex", reads: "Height: finishing place, with the winners at the tip. Around the axis: date. The floor holds records without a place." },
  { id: "cortex", label: "Cortex", reads: "Clusters: constructors, with their drivers, staff and designs. Every record sits between the things it ties together." },
  { id: "helix", label: "Helix", reads: "Top to bottom: date. One strand is the track, with the winners on its upper edge, the other everything off it. In the axis: the race weekends." },
  { id: "globe", label: "Globe", reads: "The circuits at their places on Earth. Each spire: the race weekends held there, the oldest at the ground, winners in its axis. Inside: what has no place. Land and places are open data." },
  { id: "wall", label: "Wall", reads: "Across: every race weekend. Down: every driver who raced, by points. The brighter, the better the finish. Below: the constructors." },
  { id: "city", label: "City", reads: "Districts: constructors, the best scorer in the middle. Each tower is a driver there: one floor per race, thicker by its points. In the streets: what the constructor did, by date." },
  { id: "dial", label: "Dial", reads: "One ring per season, the oldest inside, January at the top. Within a ring: the finishing place, winners outside. The same angle is the same day of the year." },
  { id: "ridge", label: "Ridge", reads: "Across: race weekends. Into the depth: drivers, the best at the back. Height: points of the race. In front: the constructors." },
  { id: "space", label: "Space", reads: "Every race result between three axes that you choose. The lines follow each driver from race to race." },
  { id: "collider", label: "Collider", reads: "One disc per season on a common axis, the newest in front. Around: day of the year, January at the top. Away from the axis: finishing place, winners in the middle. The coil: everything else, by date. Rod: the present state." },
  { id: "crown", label: "Crown", reads: "Around the ring: date. Height: points of the season so far, so the line on top leads the championship. Every season begins at the ring. Inside: the constructors, on a scale of their own." },
  { id: "tree", label: "Tree", reads: "Upwards: seasons. Each direction is a constructor, and a bough grows outwards from January to December. Leaves: results, the better the higher above the bough. Trunk: the present state. Roots: before the career." },
  { id: "orbits", label: "Orbits", reads: "Every sun is a constructor, the best scorer in the middle. Its drivers circle it, one turn is the whole career. Whoever changes sides flies across. The rim: race weekends." },
  { id: "hourglass", label: "Hourglass", reads: "Above: the place on the grid. Below: the place at the flag, winners at the axis. Around: date. Each line is one race of a driver; one that ends nearer to the axis than it began gained places." },
  { id: "tracks", label: "Tracks", reads: "Every circuit as its outline, with a layer for each race held there, the oldest at the bottom. Along it: the order at the flag, a twenty-second part of the lap for each place; on the inner line the order in qualifying. Inside: retirements. The ring around a circuit: what happened in the weeks before its race. Outlines are open data." },
  { id: "galaxy", label: "Galaxy", reads: "Every spiral arm is a constructor, winding outwards from the first day to the last. Across an arm: finishing place, with the winners on its raised edge. In the middle: the present state." },
  { id: "tunnel", label: "Tunnel", reads: "Into the depth: date, the first race at the mouth. Around the wall: finishing place, clockwise from the winner at the top. The more points, the further from the wall. The light at the end: the present state." },
  { id: "bloom", label: "Bloom", reads: "Every petal is one driver in one season, the champion first and then in the order of the table. Its length: points. From base to tip: the rounds. On the rib: wins; towards the edge: the later places. The newest season stands in the middle." },
  { id: "aurora", label: "Aurora", reads: "Every curtain is a constructor, the best scorer at the back. From left to right: date. Its rays are as high as the points of the weekend. The dots in it: results, winners at the top." },
  { id: "nova", label: "Nova", reads: "Every result leaves the middle. Around: date. From top to bottom: constructors, the best scorer on top. The better the place, the further out. The rays: points of a constructor at a weekend." },
  { id: "knot", label: "Knot", reads: "The career as one cable that is tied into a knot, from the first day to the last. Each strand on its skin is a constructor, hot where it scored. Inside: results, the winners at the core of the cable." },
  { id: "fountain", label: "Fountain", reads: "Every race of a driver is a jet from the middle. Around: date. The better the place, the higher it rises and the further out it lands. On the ground: the results." },
  { id: "pyramid", label: "Pyramid", reads: "Every step is a finishing place, with the wins at the top and the retirements at the foot. Around each step: date. The higher a line climbs, the better the race." },
  { id: "ladder", label: "Ladder", reads: "Across: date. Height: the place in the championship after that weekend, the leader on top. Into the depth: constructors. Every season starts again." },
  { id: "web", label: "Web", reads: "On the rim: every driver who raced, clockwise by points. A result stands on the line towards whoever finished right ahead, a winner outside the rim. Upwards: date. Where the web is dense, two met again and again." },
  { id: "sun", label: "Sun", reads: "Every ring is a season, the oldest inside. Its sectors are the constructors, as wide as their share of the points. Within a sector: date clockwise, a bar for the points of every weekend, and the results, better places outside." },
  { id: "funnel", label: "Funnel", reads: "From the grid at the rim down to the wins: finished, in the points, on the podium, won. As wide as the number who got that far. Around: date." },
  { id: "balance", label: "Balance", reads: "To the right: finished ahead of the teammate, to the left behind, as far out as there were places between them. From top to bottom: constructors, the best scorer on top. Into the depth: date. In the middle: one of the two has no place." },
  { id: "lattice", label: "Lattice", reads: "Across: circuits in the order the career came to them. Into the depth: constructors, the best scorer in front. The bars: points of a weekend. The dots: results, as high as they were good. Side by side at a circuit: its visits." },
  { id: "pulse", label: "Pulse", reads: "Across: date. Upwards: places gained from the grid to the flag, downwards: places lost. Into the depth: constructors, the best scorer in front. On the level: started and finished in the same place, or one of the two is not known." },
  { id: "shell", label: "Shell", reads: "A shell that grows with the career: along the spiral runs the date, the first race in the middle. Around it: constructors, a rib stands out where one scored. Inside: results, winners at the skin. At the mouth: the present state." },
  { id: "wings", label: "Wings", reads: "Every feather is a constructor, the best scorer on top. Right wing: the driver who scored more for it that season. Left wing: whoever drove the other car. Towards the tip: better places. Across a feather: date. Its cloth: points of the constructor. The tail: the present state." },
  { id: "colosseum", label: "Colosseum", reads: "Around the stands: date. Every row is a finishing place, winners lowest and closest to the sand, retirements at the top. The rays above: points of the constructors at that weekend. The wall outside: people, money and factory, a storey each. On the sand: the present state." },
  { id: "eight", label: "Eight", reads: "Every season is one lap of a track that crosses itself, from January back to December, and the laps rise. The same spot is the same day of the year. Across the track: finishing place, winners on the left edge, with a wall of light as high as the points of the constructors." },
  { id: "medusa", label: "Medusa", reads: "Every thread is a driver, clockwise by points. From the bell downwards: date. The further out a thread swings, the worse the place. The bell: a panel for each constructor, by date from the rim to the crown, raised where it scored." },
  { id: "rosette", label: "Rosette", reads: "Every sector is a circuit, in the order the career came to them, its visits side by side. From the middle outwards: finishing place, winners inside. The outer rays: points of the constructors at that weekend." },
  { id: "hive", label: "Hive", reads: "Every cell is a driver, the best scorer in the middle, the others around by points. Upwards: date, winding around the cell. The better the place, the wider the coil." },
  { id: "cascade", label: "Cascade", reads: "Across: date. The upper edge is whoever led the championship after that weekend. The deeper a line falls, the more points behind. Into the depth: constructors. Every season starts again at the top. The pool at the end: the present state." },
  { id: "abacus", label: "Abacus", reads: "Across: the place on the grid. Into the depth: the place at the flag, wins at the back. Every result is a bead on the pile of its pair, on a rod, so a high pile is what usually happens. On the line from corner to corner nobody gained or lost." },
  { id: "sheets", label: "Sheets", reads: "A weekend from left to right: practice, the parts of qualifying, its order, the sprint, the grid and the race, a sheet each. On every sheet: the place, the best on top, the newest weekend in front. Every thread is a car on its way from the grid to the flag, in the newest season." },
  { id: "comets", label: "Comets", reads: "Every race weekend is a comet, its winner the head. In the tail: everybody else, as far back as they were seconds behind, then a step for each lap, then those who retired. Around: date. Across a tail: constructors. In the middle: the present state." },
  { id: "river", label: "River", reads: "Every constructor is a stream, from the first day on the left to the last. Height: its place in the championship after that weekend. Width: its points for each of the leader's. In the water: results, the better place on top. Every season starts again." },
  { id: "ropes", label: "Ropes", reads: "Every constructor is a rope and its two cars are the strands, the best scorer on top. Whoever finished ahead lies on top, so the rope turns when that changes. The more places between the two, the wider it is. Across: date." },
  { id: "arch", label: "Arch", reads: "Around the arch: the age on the day of the race, the youngest on the left. Outwards: finishing place, winners on the outer edge. Into the depth: date. Without a date of birth: under the middle." },
  { id: "fan", label: "Fan", reads: "Every driver starts in the same corner. Across: how many races they have started in this career. Upwards: the points collected in them, sprints included. The steeper a line, the faster it scored. Into the depth: drivers by points." },
  { id: "harp", label: "Harp", reads: "Every string is a race weekend, by date from left to right, and as long as there were cars that finished. The beads: results, the winner at the top. On the ground below: retirements." },
  { id: "tide", label: "Tide", reads: "Across: date. Above the level: every income, below it every spending, as far out as the amount is large. The water: what a constructor took in and paid around that day. Into the depth: constructors, the best scorer in front. The days of the ledger take most of the room, since a save keeps it for its running season only." },
  { id: "atom", label: "Atom", reads: "Every orbit is a constructor and once around it is the whole career. The shells, from the inside: won, on the podium, in the points, finished, not finished. The core: the present state." },
  { id: "archive", label: "Archive", reads: "Every dot on the sphere is one field of the save, grouped by subject. Pink: read by Fusion. Blue: not read. The career is the ball inside." },
] as const;
export type FormationId = (typeof FORMATIONS)[number]["id"];
/** Light of the lines of constructors and of drivers, where one of them is the skin and the other the point of a shape. */
export const LINE_LIGHT: Partial<Record<FormationId, [field: number, driver: number]>> = { reactor: [1, 0.3], crown: [0.5, 1.5], tree: [0.8, 0.9], orbits: [0.8, 1.6], tracks: [0, 1.8], galaxy: [0.8, 0.6], tunnel: [0.8, 1.1], bloom: [0.9, 0.5], aurora: [0.8, 0.9], nova: [0.42, 0.9], knot: [1, 0.35], fountain: [0, 1.4], pyramid: [0, 0.9], ladder: [0, 1.6], web: [0, 0.8], sun: [1, 0.6], funnel: [0, 0.8], balance: [0, 0.9], lattice: [1, 0.6], pulse: [0, 1], shell: [1, 0.45], wings: [0.7, 0.5], colosseum: [1, 0.7], eight: [0.5, 1], medusa: [0.8, 1.1], rosette: [1, 0.8], hive: [0, 1.3], cascade: [0, 1.6], abacus: [0, 0.12], sheets: [0.16, 0.2], comets: [0.1, 0.04], river: [1, 0.5], ropes: [0, 1.6], arch: [0, 0.9], fan: [0, 1.7], harp: [0, 0.3], tide: [1.3, 0.05], atom: [0.55, 0.45] };
/** Shapes in which the lines of the constructors mean something. */
export const FIELD_LINES: ReadonlySet<FormationId> = new Set(["reactor", "city", "collider", "crown", "tree", "orbits", "galaxy", "tunnel", "bloom", "aurora", "nova", "knot", "sun", "lattice", "shell", "rosette", "wings", "medusa", "eight", "colosseum", "comets", "river", "atom", "sheets", "tide"]);
export const FAMILY_ORDER: Family[] = ["track", "people", "money", "factory", "archive", "before"];

type V3 = [number, number, number];
const TAU = Math.PI * 2;

/** A fixed pseudo-random number per seed, 0 to 1. */
export const noise = (n: number) => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};
/** Bell-shaped, about -1 to 1. */
const bell = (n: number) => (noise(n) + noise(n + 7919) + noise(n + 104729)) * (2 / 3) - 1;
const sphere = (i: number, n: number, r: number): V3 => {
  const y = n < 2 ? 0 : 1 - (2 * (i + 0.5)) / n;
  const s = Math.sqrt(1 - y * y);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(a) * s * r, y * r, Math.sin(a) * s * r];
};

export type Layout = {
  /** Points: first all nodes, then all records in the order of the sets. */
  count: number;
  nodeCount: number;
  /** x, y, z per point, per formation. */
  positions: Record<FormationId, Float32Array>;
  family: Uint8Array;
  /** 0 to 1: how strongly a point glows by itself (a win more than a last place). */
  heat: Float32Array;
  /** Place on the time axis, 0 to 1; -1 for the present state. */
  time: Float32Array;
  /** Constructor (node index) or -1. */
  team: Int32Array;
  /** Set index per record point, -1 for nodes. */
  set: Int16Array;
  row: Int32Array;
  /** First point of each set. */
  first: number[];
  /** The frame of the wall: where each year begins, and the row of every driver and constructor. */
  wall: { years: { year: number; x: number }[]; rows: { node: number; y: number }[]; width: number; height: number };
  /**
   * Threads, two vertices per segment. A driver's thread runs through every main race. The field lines (driver -1) belong
   * to a constructor: a bundle on the skin of the reactor that is as hot as the points it scored.
   */
  threads: {
    positions: Record<FormationId, Float32Array>; time: Float32Array; team: Int32Array; driver: Int32Array; heat: Float32Array; count: number;
    /** The two results a piece of a driver's line runs between, as points, and how far along it is. */
    from: Int32Array; to: Int32Array; part: Float32Array;
  };
  shapes: Shapes;
  forms: Forms;
  figures: Figures;
  logic: Logic;
  halls: Halls;
  ways: Ways;
  space: SpaceFrame;
  /** Takes in the shapes of a group that were placed elsewhere. What is already there stays. */
  take: (group: number, places: Places) => void;
};
/** The places of some shapes: of the points and of the ends of the lines. */
export type Places = { points: Partial<Record<FormationId, Float32Array>>; lines: Partial<Record<FormationId, Float32Array>> };
/** What a layout begins with, worked out in a worker (`layout-worker.ts`) and handed over without a copy. */
export type Laid = Pick<Layout, "family" | "heat" | "time" | "team" | "set" | "row" | "first"> & { places: Places; threads: Omit<Layout["threads"], "positions"> };

/** The shapes placed here; the others are in shapes.ts and forms.ts. */
const OUTSIDE = ["reactor", "vortex", "cortex", "helix", "globe", "wall"] as const;

/** Places the space between three axes, in the layout itself, and gives back what it is read against. */
export function placeSpace(c: Core, l: Pick<Layout, "count" | "nodeCount" | "positions" | "time" | "team" | "set" | "row" | "first" | "threads" | "family">, axes: Axes): SpaceFrame {
  const space = layoutSpace(c, l, axes);
  const shell = l.positions.space.slice();
  l.positions.space.set(space.points);
  keepShell(c, l, shell);
  l.threads.positions.space.set(space.threads);
  return space;
}
/** What the save holds beyond the career stays the wide shell around a shape that is placed anew. */
function keepShell(c: Core, l: Pick<Layout, "positions" | "first">, shell: Float32Array) {
  c.sets.forEach((s, si) => { if (s.family === "archive") l.positions.space.set(shell.subarray(l.first[si] * 3, (l.first[si] + s.rows.length) * 3), l.first[si] * 3); });
  c.nodes.forEach((n, i) => { if (n.k === "table") l.positions.space.set(shell.subarray(i * 3, i * 3 + 3), i * 3); });
}

/** The orbit of the time before the career: a tilted ring around the reactor. */
const ORBIT = { r: 2.08, tilt: 0.44 };
export const orbit = (a: number, r: number, y = 0): V3 => {
  const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
  return [x, y * Math.cos(ORBIT.tilt) - z * Math.sin(ORBIT.tilt), z * Math.cos(ORBIT.tilt) + y * Math.sin(ORBIT.tilt)];
};

/** The ring, the tube, and how often a line winds around the tube over the whole career. */
const REACTOR = { R: 1.06, a: 0.66, turns: 3 };

/** Shapes that are placed together. The first set is there from the beginning, because every picture starts with it. */
export const TOGETHER: readonly (readonly FormationId[])[] = [["city", "dial", "ridge", "collider", "space"], MORE, FIGURES, LOGIC, HALLS, WAYS];
/** Room for the places of every shape, taken when a shape is first asked for. */
function onDemand(long: () => number): Record<FormationId, Float32Array> {
  const held = new Map<FormationId, Float32Array>();
  const out = {} as Record<FormationId, Float32Array>;
  for (const { id } of FORMATIONS) Object.defineProperty(out, id, { configurable: true, enumerable: true, get: () => { let a = held.get(id); if (!a) held.set(id, (a = new Float32Array(long()))); return a; } });
  return out;
}

export function layoutCore(c: Core, laid?: Laid): Layout {
  const nodeCount = c.nodes.length;
  const count = nodeCount + c.total;
  const positions = onDemand(() => count * 3);
  const family = laid?.family ?? new Uint8Array(count);
  const heat = laid?.heat ?? new Float32Array(count);
  const time = laid?.time ?? new Float32Array(count).fill(-1);
  const team = laid?.team ?? new Int32Array(count).fill(-1);
  const set = laid?.set ?? new Int16Array(count).fill(-1);
  const row = laid?.row ?? new Int32Array(count);
  const first: number[] = laid?.first ?? [];
  const hold = (into: Record<FormationId, Float32Array>, from: Partial<Record<FormationId, Float32Array>>) => { for (const id of Object.keys(from) as FormationId[]) Object.defineProperty(into, id, { configurable: true, enumerable: true, value: from[id] }); };
  if (laid) hold(positions, laid.places.points);
  const put = placer(positions, [...OUTSIDE, "archive"]);

  const teams = c.nodes.flatMap((n, i) => (n.k === "team" ? [i] : []));
  const slot = new Map(teams.map((t, i) => [t, i]));
  const [lo, hi] = c.span;
  const at = (d: number | null) => (d == null ? -1 : Math.min(1, Math.max(0, (d - lo) / (hi - lo))));

  // The constructor a node belongs to most often, for its place in the cortex and in the tube.
  const home = c.nodes.map((n, i) => {
    if (n.k === "team") return i;
    const own = n.up?.find((u) => c.nodes[u].k === "team");
    if (own != null) return own;
    if (n.k !== "driver" && n.k !== "staff") return -1;
    const tally = new Map<number, number>();
    for (const [si, ri] of c.touching[i]) {
      const s = c.sets[si];
      const t = s.links.indexOf("team");
      if (t >= 0 && (s.rows[ri][t] as number) >= 0) tally.set(s.rows[ri][t] as number, (tally.get(s.rows[ri][t] as number) ?? 0) + 1);
    }
    return [...tally].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? -1;
  });

  // --- Places of a moment, a constructor and a rank in each shape. Shared by points and threads. ---
  const reactor = (t: number, teamAt: number, q: number, j1 = 0, j2 = 0): V3 => {
    const theta = TAU * (0.02 + 0.96 * t);
    const phi = TAU * ((teamAt < 0 ? 0 : teamAt) + 0.5 + j1 * 0.42) / Math.max(1, teams.length) + theta * REACTOR.turns;
    const r = REACTOR.a * (0.5 + 0.5 * q + j2 * 0.02);
    // The tube is pinched towards the axis, like the field lines of a tokamak.
    const inward = Math.cos(phi) * r;
    const d = REACTOR.R + (inward < 0 ? inward * 1.4 : inward);
    return [Math.cos(theta) * d, Math.sin(phi) * r * 1.25, Math.sin(theta) * d];
  };
  const vortex = (t: number, q: number, j = 0): V3 => {
    const y = q ** 0.85;
    const r = 0.03 + 1.05 * y ** 1.7 + j * 0.03 * (0.3 + y);
    const a = TAU * t + y * 4.2;
    return [Math.cos(a) * r, -1.05 + 2.15 * y, Math.sin(a) * r];
  };
  // Across the strand of the track lies the finishing place, so that it is a ribbon and not a wire: the winner on its upper edge.
  const helix = (t: number, track: boolean, r = 0.8, q = 0.5): V3 => {
    const a = t * TAU * 2.6 + (track ? 0 : Math.PI);
    return [Math.cos(a) * r, 1.22 - 2.44 * t + (0.5 - q) * 0.42, Math.sin(a) * r];
  };

  // The globe: a place in degrees, a height above the ground, and a step aside in the plane that touches it.
  const ground = (lon: number, lat: number, h: number, e = 0, n = 0): V3 => {
    const [a, b] = [(lon * Math.PI) / 180, (lat * Math.PI) / 180];
    const up: V3 = [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)];
    const east: V3 = [Math.cos(a), 0, -Math.sin(a)];
    const north: V3 = [-Math.sin(b) * Math.sin(a), Math.cos(b), -Math.sin(b) * Math.cos(a)];
    return [0, 1, 2].map((k) => up[k] * h + east[k] * e + north[k] * n) as V3;
  };
  const lost = c.nodes.flatMap((n, i) => (n.k === "circuit" && !outlineOf(n.n) ? [i] : []));
  /** Where a race was held. A circuit nobody has placed stands at the south pole, beside others like it. */
  const spot = (n: number): [number, number] => {
    const circuit = c.nodes[n].k === "circuit" ? n : (c.nodes[n].up?.find((u) => c.nodes[u].k === "circuit") ?? -1);
    return circuit < 0 ? [0, -80] : (outlineOf(c.nodes[circuit].n)?.at ?? [(360 * lost.indexOf(circuit)) / lost.length, -70]);
  };
  const height = (t: number) => 1.03 + 0.34 * Math.max(0, t);

  // The wall: a column for every race weekend, a row for every driver with a main race, the best scorer on top.
  const W = { w: 3.5, h: 1.75, top: 1.0 };
  const calendar = c.nodes.flatMap((n, i) => (n.k === "race" ? [i] : [])).sort((a, b) => (c.nodes[a].t ?? "").localeCompare(c.nodes[b].t ?? "") || a - b);
  const column = new Map(calendar.map((n, i) => [n, ((i + 0.5) / calendar.length - 0.5) * W.w]));
  const days = calendar.map((n) => (c.nodes[n].t ? at(day(c.nodes[n].t!)) : 0));
  const across = (t: number) => {
    if (!calendar.length) return (t - 0.5) * W.w;
    const i = days.findIndex((d) => d >= t);
    if (i <= 0) return column.get(calendar[i < 0 ? calendar.length - 1 : 0])!;
    const u = (t - days[i - 1]) / Math.max(1e-6, days[i] - days[i - 1]);
    return column.get(calendar[i - 1])! + (column.get(calendar[i])! - column.get(calendar[i - 1])!) * u;
  };
  const tally = new Map<number, number>();
  const mainRaces = c.set("results");
  if (mainRaces) {
    const [session, points] = [col(mainRaces, "session"), col(mainRaces, "points")];
    for (const r of mainRaces.rows) if (r[session] === "race") tally.set(r[0] as number, (tally.get(r[0] as number) ?? 0) + (Number(r[points]) || 0) + 1e-3);
  }
  const ranked = [...tally].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([d]) => d);
  const cell = W.h / Math.max(8, ranked.length);
  const line = new Map(ranked.map((d, i) => [d, W.top - (i + 0.5) * cell]));
  const foot = W.top - cell * Math.max(8, ranked.length) - 0.09;
  const band = (s: number) => foot - ((s + 0.5) / Math.max(1, teams.length)) * 0.42;

  /** The column in the middle: thin at its waist, wide at both ends. */
  const waist = (i: number) => (0.05 + 0.5 * Math.abs(noise(i + 3) - 0.5) ** 2 * 4) * (0.35 + 0.65 * noise(i));

  // --- Before the career: a place outside the time axis in every shape, by the season and the final or finishing place. ---
  const pasts = c.nodes.flatMap((n, i) => (n.k === "past" ? [i] : []));
  /** Moment 0 to 1 within the time before the career, and a rank 0 to 1. */
  const old = (u: number, q: number, tm: number, circuit: number, j1: number, j2: number): Record<(typeof OUTSIDE)[number], V3> => {
    const a = TAU * (0.02 + 0.96 * u);
    const wide = ORBIT.r + (q - 0.5) * 0.2 + j2 * 0.012;
    const down = Math.max(0, 1 - q) ** 0.85;
    const s = 0.07 + 0.62 * Math.max(0, 1 - down) ** 1.3 + j2 * 0.015;
    const b = 1.62 * TAU * 2.6 - (1 - u) * TAU * 1.4;
    const shell = cortexTeam.get(tm) ?? sphere(Math.floor(u * 60), 60, 0.98);
    const turn = TAU * noise(Math.round(u * 1e4) + Math.round(q * 97));
    return {
      reactor: orbit(a, wide, j1 * 0.012),
      vortex: [Math.cos(a) * s, -1.24 - 0.5 * down, Math.sin(a) * s],
      cortex: [shell[0] * (1.62 + 0.16 * q) + j1 * 0.13, shell[1] * (1.62 + 0.16 * q) + j2 * 0.13, shell[2] * (1.62 + 0.16 * q) + bell(Math.round(u * 1e4)) * 0.13],
      helix: [Math.cos(b) * (0.3 + 0.12 * q), 1.4 + 0.42 * (1 - u), Math.sin(b) * (0.3 + 0.12 * q)],
      globe: circuit >= 0 ? ground(...spot(circuit), 0.96 - 0.26 * (1 - u) + j1 * 0.004, Math.cos(turn) * (0.006 + 0.05 * q), Math.sin(turn) * (0.006 + 0.05 * q)) : [Math.cos(a) * 0.16, (0.5 - q) * 0.22, Math.sin(a) * 0.16],
      wall: [(u - 0.5) * W.w, foot - 0.68 - q * 0.3, 0],
    };
  };

  // --- Nodes ---
  const kinds = new Map<string, number[]>();
  c.nodes.forEach((n, i) => (kinds.get(n.k) ?? kinds.set(n.k, []).get(n.k)!).push(i));
  const rank = c.nodes.map((n, i) => kinds.get(n.k)!.indexOf(i));
  const cortexTeam = new Map(teams.map((t, i) => [t, sphere(i, teams.length, 0.98)]));
  if (!laid) c.nodes.forEach((n, i) => {
    const total = kinds.get(n.k)!.length;
    const k = rank[i];
    const t = n.t ? at(day(n.t)) : -1;
    const h = home[i] >= 0 ? cortexTeam.get(home[i])! : null;
    const near = (r: number): V3 => {
      const o = sphere(k * 7 + 3, Math.max(24, total * 7), r * (0.75 + 0.5 * noise(i)));
      return h ? [h[0] + o[0], h[1] + o[1], h[2] + o[2]] : sphere(k, total, 1.55 + 0.2 * noise(i));
    };
    team[i] = home[i];
    time[i] = t;
    heat[i] = 1;
    family[i] = FAMILY_ORDER.indexOf(n.k === "table" ? "archive" : n.k === "past" || n.k === "former" ? "before" : n.k === "design" ? "factory" : n.k === "driver" || n.k === "staff" ? "people" : "track");
    if (n.k === "table") {
      // Placed with their fields below.
      return;
    }
    if (n.k === "past" || n.k === "former") {
      const u = (k + 0.5) / total;
      const o = old(u, n.k === "past" ? -0.35 : 1.35, -1, -1, 0, 0);
      for (const f of OUTSIDE) put(f, i, o[f]);
      put("archive", i, sphere(i, nodeCount, 0.24));
      return;
    }
    const s = slot.get(home[i]) ?? 0;
    const ring = (r: number, y: number): V3 => [Math.cos((TAU * k) / total) * r, y, Math.sin((TAU * k) / total) * r];
    if (n.k === "race") {
      put("reactor", i, reactor(t, 0, 0));
      const p = reactor(t, 0, 0);
      const f = Math.hypot(p[0], p[2]);
      put("reactor", i, [(p[0] / f) * 1.92, 0, (p[2] / f) * 1.92]);
      put("vortex", i, [Math.cos(TAU * t) * 1.42, -1.12, Math.sin(TAU * t) * 1.42]);
      put("helix", i, [0, helix(t, true)[1], 0]);
      put("cortex", i, ring(0.34, ((k % 5) - 2) * 0.05));
    } else if (n.k === "season" || n.k === "circuit") {
      const r = n.k === "season" ? 0.1 : 0.2;
      put("reactor", i, ring(r, n.k === "season" ? 0 : ((k % 3) - 1) * 0.12));
      put("vortex", i, ring(n.k === "season" ? 0.25 : 1.6, -1.2));
      put("cortex", i, ring(r, 0));
      put("helix", i, n.k === "season" ? [0, 1.35, (k - total / 2) * 0.1] : [Math.cos((TAU * k) / total) * 1.28, 1.25 - (2.5 * k) / total, Math.sin((TAU * k) / total) * 1.28]);
    } else if (n.k === "team") {
      const a = (TAU * s) / Math.max(1, teams.length);
      put("reactor", i, [Math.cos(a) * 1.92, 0.34, Math.sin(a) * 1.92]);
      put("vortex", i, [Math.cos(a) * 1.25, 1.2, Math.sin(a) * 1.25]);
      put("cortex", i, cortexTeam.get(i)!);
      put("helix", i, [Math.cos(a) * 1.2, 0.9 - (1.8 * s) / Math.max(1, teams.length - 1), Math.sin(a) * 0.95]);
    } else {
      const a = (TAU * (s + noise(i + 5))) / Math.max(1, teams.length);
      const dated = t >= 0 ? t : 1;
      put("reactor", i, n.k === "design" ? reactor(dated, s, 1.12, bell(i)) : home[i] >= 0 ? [Math.cos(a) * (0.95 + 0.25 * noise(i + 2)), (noise(i) - 0.5) * 0.5, Math.sin(a) * (0.95 + 0.25 * noise(i + 2))] : sphere(k, total, 2.2));
      put("vortex", i, n.k === "design" && t >= 0 ? [Math.cos(TAU * dated) * (1 + 0.3 * noise(i)), -1.15, Math.sin(TAU * dated) * (1 + 0.3 * noise(i))] : [Math.cos(a) * 1.45, 0.2 + noise(i), Math.sin(a) * 1.45]);
      put("cortex", i, near(n.k === "driver" ? 0.2 : n.k === "staff" ? 0.27 : 0.34));
      const x = helix(dated, false, n.k === "design" ? 0.95 : 1.1);
      put("helix", i, [x[0] + bell(i) * 0.08, x[1], x[2] + bell(i + 3) * 0.08]);
    }
    const inner = (r: number): V3 => {
      const [a, b] = [sphere(s, Math.max(1, teams.length), 0.42), sphere(k, total, r)];
      return home[i] >= 0 ? [a[0] + b[0], a[1] + b[1], a[2] + b[2]] : sphere(k, total, 0.2);
    };
    put("globe", i, n.k === "circuit" ? ground(...spot(i), 1.0) : n.k === "race" ? ground(...spot(i), height(t)) : n.k === "season" ? sphere(k, total, 0.08) : n.k === "team" ? inner(0) : inner(n.k === "driver" ? 0.1 : 0.16));
    const side = (k + 0.5) / total - 0.5;
    put("wall", i,
      n.k === "race" ? [column.get(i)!, W.top + 0.05, 0]
      : n.k === "season" ? [across(t >= 0 ? t : days[calendar.findIndex((x) => c.nodes[x].up?.includes(i))] ?? 0), W.top + 0.13, 0]
      : n.k === "circuit" ? [side * W.w, W.top + 0.24, 0]
      : n.k === "driver" && line.has(i) ? [-W.w / 2 - 0.05, line.get(i)!, 0]
      : n.k === "team" ? [-W.w / 2 - 0.05, band(s), 0]
      : home[i] >= 0 && n.k !== "driver" ? [W.w / 2 + 0.08 + 0.3 * noise(i), band(s) + bell(i) * 0.012, 0]
      : [side * W.w, foot - 0.52 - 0.05 * noise(i), 0]);
    put("archive", i, sphere(i, nodeCount, 0.24));
  });

  // --- Records ---
  let p = nodeCount;
  if (!laid) c.sets.forEach((s, si) => {
    first.push(p);
    const teamCol = s.links.indexOf("team");
    const personCol = s.links.findIndex((k) => k === "driver" || k === "staff");
    const position = s.family === "track" ? col(s, "position") : -1;
    const status = col(s, "status");
    const fam = FAMILY_ORDER.indexOf(s.family);
    const amount = s.id === "money" ? col(s, "amount") : -1;
    const values = s.fields.findIndex((x) => x.k === "value");
    let top = 0;
    if (values >= 0) for (const r of s.rows) top = Math.max(top, Number(r[s.links.length + values]) || 0);
    s.rows.forEach((r, ri) => {
      const i = p++;
      set[i] = si;
      row[i] = ri;
      family[i] = fam;
      if (s.family === "archive") {
        // The sphere, and a wide shell around the other shapes: what the save holds beyond the career.
        const own = sphere(ri, s.rows.length, 1.12);
        const read = r[col(s, "read")] === true;
        put("archive", i, read ? [own[0] * 1.04, own[1] * 1.04, own[2] * 1.04] : own);
        for (const f of OUTSIDE) put(f, i, sphere(ri, s.rows.length, 2.7 + noise(i) * 1.4));
        heat[i] = read ? 0.85 : 0.12;
        const t = r[0] as number;
        // A table stands where its fields begin.
        if (ri === 0 || s.rows[ri - 1][0] !== t) {
          put("archive", t, [own[0] * 1.13, own[1] * 1.13, own[2] * 1.13]);
          for (const f of OUTSIDE) put(f, t, sphere(ri, s.rows.length, 3.3));
        }
        return;
      }
      if (s.family === "before") {
        const own = teamCol >= 0 ? (r[teamCol] as number) : -1;
        const yearCol = s.links.indexOf("past");
        const k = yearCol >= 0 ? pasts.indexOf(r[yearCol] as number) : -1;
        const place = r[col(s, "position")] as number | null | undefined;
        const q = place != null ? Math.min(1, (place - 1) / 21) : 0.5;
        // Within its season: a race by its date, a final table at the very end. Totals stand before everything.
        const held = r[col(s, "held")] as string | null | undefined;
        const part = held ? (day(held) - day(`${held.slice(0, 4)}-01-01`)) / 380 : 0.98;
        const o = old(k < 0 ? 0 : (k + part) / Math.max(1, pasts.length), q, own, s.links.includes("circuit") ? (r[s.links.indexOf("circuit")] as number) : -1, bell(i), bell(i + 17));
        for (const f of OUTSIDE) put(f, i, o[f]);
        put("archive", i, sphere(i - nodeCount, c.total, 0.1 + 0.16 * noise(i)));
        team[i] = own;
        heat[i] = place != null ? 0.12 + 0.6 * (1 - q) ** 2 : 0.4;
        return;
      }
      const t = at(recordDay(c, s, r));
      time[i] = t;
      const owner = teamCol >= 0 && (r[teamCol] as number) >= 0 ? (r[teamCol] as number) : personCol >= 0 && (r[personCol] as number) >= 0 ? home[r[personCol] as number] : -1;
      team[i] = owner;
      const sl = slot.get(owner) ?? 0;
      const place = position >= 0 ? (r[position] as number | null) : null;
      // A retirement has no place; it goes to the rim, behind the last one.
      const q = place != null ? Math.min(1, (place - 1) / 21) : status >= 0 ? 1.05 : -1;
      heat[i] = place != null ? 0.18 + 0.82 * (1 - q) ** 2.2 : amount >= 0 ? Math.min(1, 0.15 + Math.abs(r[amount] as number) / 1.5e7) : values >= 0 && top ? 0.15 + 0.6 * ((Number(r[s.links.length + values]) || 0) / top) : 0.3;
      const j1 = bell(i);
      const j2 = bell(i + 17);
      const j3 = bell(i + 31);
      // Reactor: dated records in the tube, the present state in the column.
      put("reactor", i, t >= 0 ? reactor(t, sl, q >= 0 ? q : 0.55 + 0.45 * noise(i), j1, j2) : [Math.cos(i) * waist(i), (noise(i + 3) - 0.5) * 2.1, Math.sin(i) * waist(i)]);
      // Vortex: places in the funnel, the rest on its floor.
      // On the floor by date in three rings, people, money and factory; what has no date lies in the middle, a sector for each constructor.
      const deep = s.family === "people" ? 0 : s.family === "money" ? 1 : 2;
      const [side, out] = t >= 0 ? [t, 0.62 + 0.25 * deep + 0.2 * noise(i + 2)] : ((v) => [v[0], 0.5 * Math.sqrt(v[1])])(nowAt(teams.indexOf(owner), teams.length, deep, noise(i), noise(i + 2)));
      put("vortex", i, t >= 0 && q >= 0 ? vortex(t + j1 * 0.008, q, j2) : [Math.cos(TAU * side) * out, -1.12 + j2 * 0.025, Math.sin(TAU * side) * out]);
      // Helix: undated records describe the day of the save, so they gather at the lower end.
      const hp = helix(t >= 0 ? t : 1, s.family === "track", undefined, q >= 0 ? q : 0.5);
      const w = t >= 0 ? (q >= 0 ? 0.018 : 0.07) : 0.13;
      put("helix", i, [hp[0] + j1 * w, hp[1] + j2 * w * 0.7, hp[2] + j3 * w]);
      // Cortex: between the things the record ties together.
      const ends = r.slice(0, s.links.length).filter((x): x is number => typeof x === "number" && x >= 0);
      const a = ends[0] ?? 0;
      const b = ends.length > 1 ? ends[1 + (i % (ends.length - 1))] : home[a] >= 0 ? home[a] : a;
      const m = ends.length > 1 ? noise(i + 5) * 0.8 : 0.1 * noise(i);
      const A = positions.cortex.subarray(a * 3, a * 3 + 3);
      const B = positions.cortex.subarray(b * 3, b * 3 + 3);
      const z = 0.045 + 0.05 * noise(i + 9);
      put("cortex", i, [A[0] + (B[0] - A[0]) * m + j1 * z, A[1] + (B[1] - A[1]) * m + j2 * z, A[2] + (B[2] - A[2]) * m + j3 * z]);
      // Globe: a race weekend is a layer of its spire, the winner in the middle. The rest stays inside with its constructor.
      const raceCol = s.links.indexOf("race");
      const held = raceCol >= 0 ? (r[raceCol] as number) : -1;
      if (held >= 0) {
        const wide = q >= 0 ? 0.006 + 0.06 * Math.min(1, q) : 0.035 + 0.035 * noise(i + 9);
        const turn = TAU * noise(i + 13);
        put("globe", i, ground(...spot(held), height(t) + j1 * 0.004, Math.cos(turn) * wide, Math.sin(turn) * wide));
      } else {
        const core = owner >= 0 ? sphere(sl, Math.max(1, teams.length), 0.42) : ([0, 0, 0] as V3);
        const own = sphere(ri, s.rows.length, 0.03 + 0.12 * noise(i));
        put("globe", i, [core[0] + own[0], core[1] + own[1], core[2] + own[2]]);
      }
      // Wall: the main race in front, sessions of the same weekend one behind the other.
      const who = personCol >= 0 ? (r[personCol] as number) : -1;
      const y = line.get(who) ?? (owner >= 0 ? band(sl) : foot - 0.5);
      const tall = line.has(who) ? cell : 0.42 / Math.max(1, teams.length);
      const main = s.id === "results" && r[col(s, "session")] === "race";
      const thin = W.w / Math.max(1, calendar.length);
      put("wall", i, main ? [column.get(held) ?? 0, y, 0.05]
        : held >= 0 ? [(column.get(held) ?? 0) + j1 * thin * 0.32, y + j2 * tall * 0.3, -0.1 - 0.05 * (si % 8)]
        : t >= 0 ? [across(t) + j1 * thin * 0.3, y + j2 * tall * 0.36, 0]
        : // Without a date: to the right of the last round. The names stand on the left.
          [W.w / 2 + 0.1 + 0.32 * noise(i + 3), y + j2 * tall * 0.36, 0]);
      put("archive", i, sphere(i - nodeCount, c.total, 0.1 + 0.16 * noise(i)));
    });
  });

  const years = [...Map.groupBy(calendar.filter((n) => c.nodes[n].t), (n) => Number(c.nodes[n].t!.slice(0, 4)))].map(([year, l]) => ({ year, x: column.get(l[0])! - W.w / calendar.length / 2 }));
  const wall = { years, rows: [...ranked.map((n) => ({ node: n, y: line.get(n)! })), ...teams.map((n, i) => ({ node: n, y: band(i) }))], width: W.w, height: W.top };
  // Fifty shapes of a long career are millions of numbers. A page that shows one of them does not wait for the others.
  const lines = laid ? { ...laid.threads, positions: onDemand(() => laid.threads.count * 3) } : threads();
  if (laid) hold(lines.positions, laid.places.lines);
  const filled = new Set<number>();
  const ready = new Set<number>();
  const need = (id: FormationId) => {
    const at = TOGETHER.findIndex((g) => g.includes(id));
    if (at < 0 || ready.has(at)) return;
    ready.add(at);
    const l = filled.has(at) ? { ...plain, filled: true } : layout;
    if (at === 0) { parts.shapes = layoutShapes(c, l, noise); if (l === layout) parts.space = placeSpace(c, layout, PLAIN_AXES); }
    else if (at === 1) parts.forms = layoutForms(c, l, noise);
    else if (at === 2) parts.figures = layoutFigures(c, l, noise);
    else if (at === 3) parts.logic = layoutLogic(c, l, noise);
    else if (at === 4) parts.halls = layoutHalls(c, l, noise);
    else parts.ways = layoutWays(c, l, noise);
  };
  const parts: Partial<Pick<Layout, "shapes" | "forms" | "figures" | "logic" | "halls" | "ways" | "space">> = {};
  const view = (from: Record<FormationId, Float32Array>) => { const out = {} as Record<FormationId, Float32Array>; for (const { id } of FORMATIONS) Object.defineProperty(out, id, { enumerable: true, configurable: true, get: () => { need(id); const a = from[id]; Object.defineProperty(out, id, { enumerable: true, value: a }); return a; } }); return out; };
  const plain = { count, nodeCount, family, heat, time, team, set, row, first, wall, positions: view(positions), threads: { ...lines, positions: view(lines.positions) } };
  const layout: Layout = {
    ...plain,
    take(group, places) {
      if (ready.has(group)) return;
      hold(positions, places.points);
      hold(lines.positions, places.lines);
      filled.add(group);
    },
    get shapes() { need("city"); return parts.shapes!; },
    get space() { need("space"); return (parts.space ??= layoutSpace(c, layout, PLAIN_AXES)); },
    get forms() { need("crown"); return parts.forms!; },
    get figures() { need("galaxy"); return parts.figures!; },
    get logic() { need("pyramid"); return parts.logic!; },
    get halls() { need("shell"); return parts.halls!; },
    get ways() { need("abacus"); return parts.ways!; },
  };
  return layout;

  /** Each driver's main races as one line, smoothed between the rounds, and the field lines of the constructors. */
  function threads(): Layout["threads"] {
    /** From one race weekend to the next over the globe, along the shortest way. */
    const flight = (from: number, to: number, ta: number, tb: number, u: number, aside: number): V3 => {
      const [a, b] = [ground(...spot(from), 1, aside), ground(...spot(to), 1, aside)];
      const d = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
      const w = Math.acos(d);
      const [x, y] = w < 1e-3 ? [1 - u, u] : [Math.sin((1 - u) * w) / Math.sin(w), Math.sin(u * w) / Math.sin(w)];
      const h = height(ta + (tb - ta) * u) + 0.2 * w * Math.sin(Math.PI * u);
      return [0, 1, 2].map((k) => (a[k] * x + b[k] * y) * h) as V3;
    };
    const STEP = 16;
    const out = { reactor: new Tape(), vortex: new Tape(), helix: new Tape(), cortex: new Tape(), globe: new Tape(), wall: new Tape() };
    const [tt, teamOf, driverOf, hot, ends, starts, parts] = Array.from({ length: 7 }, () => new Tape());
    const s = c.set("results");
    const zero = s ? first[c.sets.indexOf(s)] : 0;
    if (s) {
      const session = col(s, "session");
      const pos = col(s, "position");
      const pts = col(s, "points");
      type Stop = { t: number; slot: number; team: number; q: number; race: number; point: number };
      const by = new Map<number, Stop[]>();
      const scored = new Map<number, Map<number, { race: number; points: number; q: number }>>();
      for (const [ri, r] of s.rows.entries()) {
        if (r[session] !== "race") continue;
        const t = at(recordDay(c, s, r));
        if (t < 0) continue;
        const stop: Stop = { t, slot: slot.get(r[1] as number) ?? 0, team: r[1] as number, q: r[pos] == null ? 1 : Math.min(1, ((r[pos] as number) - 1) / 21), race: r[2] as number, point: zero + ri };
        const races = scored.get(stop.team) ?? scored.set(stop.team, new Map()).get(stop.team)!;
        const sum = races.get(t) ?? races.set(t, { race: stop.race, points: 0, q: 1 }).get(t)!;
        sum.points += Number(r[pts]) || 0;
        sum.q = Math.min(sum.q, stop.q);
        (by.get(r[0] as number) ?? by.set(r[0] as number, []).get(r[0] as number)!).push(stop);
      }
      for (const [d, list] of by) {
        list.sort((a, b) => a.t - b.t);
        const smooth = (k: "t" | "slot" | "q", i: number, u: number) => {
          const v = (n: number) => list[Math.min(list.length - 1, Math.max(0, n))][k];
          const e = u * u * (3 - 2 * u);
          return k === "t" ? v(i) + (v(i + 1) - v(i)) * u : v(i) + (v(i + 1) - v(i)) * e;
        };
        for (let i = 0; i < list.length - 1; i++) {
          // A pause of more than four months is a winter or a lost seat: the line stops.
          if ((list[i + 1].t - list[i].t) * (hi - lo) > 120) continue;
          for (let k = 0; k < STEP; k++)
            for (const u of [k / STEP, (k + 1) / STEP]) {
              const t = smooth("t", i, u);
              const q = smooth("q", i, u);
              out.reactor.push(...reactor(t, smooth("slot", i, u), q));
              out.vortex.push(...vortex(t, q));
              out.helix.push(...helix(t, true, undefined, q));
              const A = positions.cortex.subarray(d * 3, d * 3 + 3);
              const B = positions.cortex.subarray(list[i].race * 3, list[i].race * 3 + 3);
              const v = (k + (u === k / STEP ? 0 : 1)) / STEP;
              // Fibres from the driver to the race, bowed towards the middle.
              const bow = 1 - 0.35 * Math.sin(Math.PI * v);
              out.cortex.push((A[0] + (B[0] - A[0]) * v) * bow, (A[1] + (B[1] - A[1]) * v) * bow, (A[2] + (B[2] - A[2]) * v) * bow);
              out.globe.push(...flight(list[i].race, list[i + 1].race, list[i].t, list[i + 1].t, u, (q - 0.5) * 0.05));
              out.wall.push(across(t), (line.get(d) ?? 0) + (0.5 - q) * cell * 0.75, 0.02);
              tt.push(t);
              teamOf.push(list[i].team);
              driverOf.push(d);
              hot.push(0.4);
              starts.push(list[i].point);
              ends.push(list[i + 1].point);
              parts.push(v);
            }
        }
      }
      // A one-two with the fastest lap brings 44 points: the hottest a constructor can run.
      const LINES = 9;
      for (const [tm, races] of scored) {
        const list = [...races].sort((a, b) => a[0] - b[0]);
        const sl = slot.get(tm) ?? 0;
        const at = (i: number, u: number) => {
          const [a, b] = [list[i], list[i + 1]];
          const e = u * u * (3 - 2 * u);
          return { t: a[0] + (b[0] - a[0]) * u, h: (a[1].points + (b[1].points - a[1].points) * e) / 44, q: a[1].q + (b[1].q - a[1].q) * e };
        };
        for (let strand = 0; strand < LINES; strand++)
          for (let i = 0; i < list.length - 1; i++) {
            // A multiple of four, so that two or four pieces can be drawn as one.
            const steps = Math.max(1, Math.round((list[i + 1][0] - list[i][0]) * 65)) * 4;
            for (let k = 0; k < steps; k++)
              for (const u of [k / steps, (k + 1) / steps]) {
                const x = at(i, u);
                const beside = ((strand + 0.5) / LINES - 0.5) * 2;
                out.reactor.push(...reactor(x.t, sl, 1.04 - 0.05 * Math.abs(beside), beside * 1.05));
                out.vortex.push(...vortex(x.t, x.q, beside));
                out.helix.push(...helix(x.t, true, undefined, x.q));
                out.cortex.push(positions.cortex[tm * 3], positions.cortex[tm * 3 + 1], positions.cortex[tm * 3 + 2]);
                out.globe.push(0, 0, 0);
                out.wall.push(across(x.t), band(sl), 0);
                  tt.push(x.t);
                teamOf.push(tm);
                driverOf.push(-1);
                hot.push(Math.min(1, x.h));
                starts.push(-1);
                ends.push(-1);
                parts.push(0);
              }
          }
      }
    }
    const held = onDemand(() => tt.length * 3);
    const own = Object.fromEntries(Object.entries(out).map(([id, t]) => [id, t.all()])) as Record<keyof typeof out, Float32Array>;
    for (const id of Object.keys(own) as (keyof typeof out)[]) Object.defineProperty(held, id, { enumerable: true, value: own[id] });
    return { positions: held, time: tt.all(), team: Int32Array.from(teamOf.all()), driver: Int32Array.from(driverOf.all()), heat: hot.all(), count: tt.length, from: Int32Array.from(starts.all()), to: Int32Array.from(ends.all()), part: parts.all() };
  }
}

/** A row of numbers that grows without a list in between. */
class Tape {
  length = 0;
  private a = new Float32Array(4096);
  push(x: number, y?: number, z?: number) {
    if (this.length + 3 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a[this.length++] = x;
    if (y !== undefined) this.a[this.length++] = y;
    if (z !== undefined) this.a[this.length++] = z;
  }
  all = () => this.a.slice(0, this.length);
}
