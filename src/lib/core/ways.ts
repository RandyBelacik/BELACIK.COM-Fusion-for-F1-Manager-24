import { results, stageFacts, weekendOf, type CoreResult } from "./facts";
import { ease, fill, low, mix, weekendsOf, type FilledShape, type ToFill, type V3 } from "./fill";
import { sums } from "./forms";
import type { FormationId } from "./layout";
import { reachedStep } from "./logic";
import { col, day, ofKind, recordDay, type Core } from "./model";
import { ranks } from "./shapes";

/**
 * Ten shapes that each answer a question a table answers badly: from which place on the grid did wins come, how close was it, who was ahead in the
 * same car, how old were they, who collected points fastest, what came in and what went out. Written as formulas for `fill.ts`.
 */
export const WAYS = ["abacus", "sheets", "comets", "river", "ropes", "arch", "fan", "harp", "tide", "atom"] as const satisfies readonly FormationId[];
type Id = (typeof WAYS)[number];
export type Ways = Record<Id, { lines: V3[][]; labels: { p: V3; text: string; head?: boolean }[] }>;

const TAU = Math.PI * 2;
const YEAR = 365.2425;
/** Where the sessions of a weekend stand on the way from the first practice to the pit stops of the race. */
export const SHEETS = { practice: [-2.1, -1.9, -1.7], stage: [-1.4, -1.2, -1], qualifying: -0.7, sprintStage: [-0.44, -0.34, -0.24], sprint: -0.04, grid: 0.24, race: 1.4, stops: 1.84 } as const;
/** How far behind the head of its comet a result stands: by the root of the seconds, so that a close finish can be told apart; then a step for every lap; then those who retired. */
export function tailOf(r: Pick<CoreResult, "finishPosition" | "totalTimeMs" | "lapsCompleted">, won: Pick<CoreResult, "totalTimeMs" | "lapsCompleted"> | undefined): number {
  if (r.finishPosition === 1) return 0;
  if (r.finishPosition == null) return 1.12;
  const laps = won?.lapsCompleted != null && r.lapsCompleted != null ? won.lapsCompleted - r.lapsCompleted : 0;
  if (laps > 0) return 0.8 + 0.07 * Math.min(3, laps);
  if (won?.totalTimeMs == null || r.totalTimeMs == null) return 1.04;
  return 0.74 * Math.sqrt(Math.min(1, Math.max(0, r.totalTimeMs - won.totalTimeMs) / 100_000));
}
/** Who of two in the same car was ahead, race by race: half a turn of the rope whenever that changes, so whoever is ahead is always on top. */
export function ropeOf(list: readonly CoreResult[]): Map<CoreResult, { turn: number; wide: number }> {
  const out = new Map<CoreResult, { turn: number; wide: number }>();
  const was = new Map<string, { turn: number; ahead: boolean }>();
  for (const own of Map.groupBy(list, (r) => `${r.raceId} ${r.teamId}`).values()) {
    const best = [...own].sort((a, b) => (a.finishPosition ?? 99) - (b.finishPosition ?? 99) || a.driverId - b.driverId);
    const [a, b] = [best[0].finishPosition, best[1]?.finishPosition];
    const wide = !best[1] || a == null ? 0 : b == null ? 1 : Math.min(1, (b - a) / 12);
    for (const r of own) {
      const ahead = r === best[0];
      const k = `${r.teamId} ${r.driverId}`;
      const last = was.get(k);
      const turn = last ? last.turn + (last.ahead === ahead ? 0 : 1) : ahead ? 0 : 1;
      was.set(k, { turn, ahead });
      out.set(r, { turn, wide });
    }
  }
  return out;
}

export function layoutWays(c: Core, l: ToFill, noise: (n: number) => number): Ways {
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
  const held = weekendOf(c);
  const long = (t: number) => (t - 0.5) * 3.9;
  const deepBy = (s: number, d: number) => (at01(s) - 0.5) * d;
  const ball = (r: number, a: number, b: number, q: number): V3 => { const y = 1 - 2 * a; const w = Math.sqrt(1 - y * y); const f = r * Math.cbrt(q); return [Math.cos(TAU * b) * w * f, y * f, Math.sin(TAU * b) * w * f]; };
  const flag = (r: CoreResult) => (r.finishPosition != null ? Math.min(22, r.finishPosition) : 23.4);
  const start = (r: CoreResult) => (r.gridPosition != null && r.gridPosition > 0 ? Math.min(22, r.gridPosition) : 23.4);

  // Abacus: how often a start from one place ended in another. Whoever was first of a pair lies at the bottom of its pile.
  const pile = new Map<string, number>();
  const step = new Map<CoreResult, number>();
  for (const r of list) { const k = `${start(r)} ${flag(r)}`; const h = pile.get(k) ?? 0; step.set(r, h); pile.set(k, h + 1); }
  const high = Math.min(0.06, 1.5 / Math.max(1, ...pile.values()));
  const square = (p: number) => (p - 12) * 0.128;

  // Comets.
  const winner = new Map([...byRace].map(([race, own]) => [race, own.find((r) => r.finishPosition === 1)]));
  const comet = (t: number, back: number, s: number): V3 => {
    const a = TAU * (0.02 + 0.96 * t) + 0.3 * back ** 1.6;
    const r = 0.62 + 1.42 * back;
    return [Math.sin(a) * r, (0.5 - at01(s)) * 0.62 * back ** 1.3, -Math.cos(a) * r];
  };

  // River: the place of each constructor in its championship after every weekend, and how many points it had for each of the leader's.
  const { team: pointsAfter } = sums(c);
  const stream = new Map<number, { t: number; y: number; w: number }[]>(teams.map((x) => [x, []]));
  for (const own of Map.groupBy(list, (r) => r.seasonId).values()) {
    const now = new Map<number, number>();
    for (const [race, rows] of [...Map.groupBy(own, (r) => r.raceId)].sort((a, b) => a[1][0].day - b[1][0].day)) {
      for (const r of rows) now.set(r.teamId, pointsAfter.get(`${r.teamId} ${race}`) ?? 0);
      const table = [...now].sort((a, b) => b[1] - a[1] || (slot.get(a[0]) ?? 0) - (slot.get(b[0]) ?? 0));
      const top = Math.max(1, table[0]?.[1] ?? 1);
      table.forEach(([x, p], i) => stream.get(x)?.push({ t: share(rows[0].day), y: i, w: p / top }));
    }
  }
  const lane = 2.2 / n;
  const bed = (i: number) => 1.12 - (i + 0.5) * lane;
  const flow = (tm: number, t: number): { y: number; w: number } | null => {
    const s = stream.get(tm);
    if (!s?.length) return null;
    let [a, b] = [0, s.length - 1];
    if (t <= s[0].t) return s[0];
    if (t >= s[b].t) return s[b];
    while (b - a > 1) { const x = (a + b) >> 1; if (s[x].t <= t) a = x; else b = x; }
    const e = ease((t - s[a].t) / Math.max(1e-9, s[b].t - s[a].t));
    return { y: mix(s[a].y, s[b].y, e), w: mix(s[a].w, s[b].w, e) };
  };
  const breadth = (w: number) => lane * (0.07 + 0.4 * w);

  // Ropes.
  const rope = ropeOf(list);
  const turnOf = (t: number, y: number, a: number, w: number): V3 => { const r = Math.min(0.42, 0.14 + 0.28 * w) * lane; return [long(t), y + Math.cos(Math.PI * a) * r, Math.sin(Math.PI * a) * r * 1.6]; };

  // Arch: the age on the day of the race.
  const born = new Map(ofKind(c, "driver").flatMap((i) => { const v = c.nodes[i].facts?.find((f) => f[0] === "Born")?.[1]; return typeof v === "string" ? [[i, day(v)] as const] : []; }));
  const age = (r: CoreResult) => { const b = born.get(r.driverId); return b == null ? null : (r.day - b) / YEAR; };
  const ages = list.flatMap((r) => age(r) ?? []);
  const [young, old] = [Math.floor(Math.min(20, ...ages)), Math.ceil(Math.max(30, ...ages))];
  const arch = (a: number, q: number, t: number): V3 => { const u = Math.PI * (1 - (a - young) / Math.max(1, old - young)); const r = 0.72 + 1.12 * (1 - Math.min(1.07, q)); return [Math.cos(u) * r * 1.12, Math.sin(u) * r - 0.72, (t - 0.5) * 1.9]; };

  // Fan: the races of a driver, counted, and the points collected in them.
  const [starts, taken] = [new Map<number, number>(), new Map<number, number>()];
  const pace = new Map<CoreResult, [number, number]>();
  for (const r of results(c)) {
    taken.set(r.driverId, (taken.get(r.driverId) ?? 0) + r.points);
    if (r.session !== "race") continue;
    starts.set(r.driverId, (starts.get(r.driverId) ?? 0) + 1);
    pace.set(r, [starts.get(r.driverId)!, taken.get(r.driverId)!]);
  }
  const [mostStarts, mostPoints] = [Math.max(2, ...starts.values()), Math.max(1, ...taken.values())];
  const whoRank = ranks(c, "driverId");
  const racers = [...starts.keys()].sort((a, b) => (whoRank.get(a) ?? 1e6) - (whoRank.get(b) ?? 1e6) || a - b);
  const seat = new Map(racers.map((d, i) => [d, i / Math.max(1, racers.length - 1)]));
  const fan = (s: number, p: number, w: number): V3 => [-1.9 + (3.8 * (s - 1)) / (mostStarts - 1), -0.86 + (2 * p) / mostPoints, (0.5 - w) * 1.1 * Math.min(1, (s - 1) / (mostStarts - 1) + 0.15)];

  // Harp: a string for each weekend, as long as there were cars that finished.
  const harp = (t: number, p: number, out = 0): V3 => { const a = (t - 0.5) * 2; const r = 2.05 + out; return [Math.sin(a) * r, 1.12 - 0.082 * (p - 1), 1.5 - Math.cos(a) * r]; };

  // Tide: what came in and what went out.
  const money = c.sets.find((s) => s.id === "money");
  const amount = money ? col(money, "amount") : -1;
  const most = money && amount >= 0 ? Math.max(1, ...money.rows.map((r) => Math.abs(typeof r[amount] === "number" ? r[amount] : 0))) : 1;
  const level = (v: number) => Math.sign(v) * (0.03 + 1.12 * (Math.abs(v) / most) ** 0.36);
  // The ledger of a save reaches back to the start of its season only: the days it covers take most of the room, the seasons before it stand closer together.
  const payer = money ? money.links.indexOf("team") : -1;
  const paid = money && amount >= 0 ? money.rows.flatMap((r) => { const d = recordDay(c, money, r); return d != null && typeof r[amount] === "number" ? [{ t: share(d), v: r[amount], team: payer >= 0 ? (r[payer] as number | null) : null }] : []; }) : [];
  const from = paid.reduce((a, x) => Math.min(a, x.t), 1);
  const near = paid.length > 0 && from > 0.25 ? 0.22 : null;
  const book = (t: number) => (near == null ? t : t < from ? (t / from) * near : near + ((t - from) / Math.max(1e-9, 1 - from)) * (1 - near));
  /** What a constructor took in and paid out in each fortieth of the ledger. */
  const PARTS = 40;
  const purse = new Map(teams.map((x) => [x, [new Float64Array(PARTS), new Float64Array(PARTS)] as const]));
  for (const x of paid) { const own = x.team != null ? purse.get(x.team) : undefined; if (own) own[x.v < 0 ? 0 : 1][Math.min(PARTS - 1, Math.floor(((x.t - from) / Math.max(1e-9, 1 - from)) * PARTS))] += Math.abs(x.v); }
  const fullest = Math.max(1, ...[...purse.values()].flatMap(([a, b]) => [...a, ...b]));
  const swell = (tm: number, t: number, side: 0 | 1): number => {
    const own = purse.get(tm)?.[side];
    if (!own || t < from) return 0;
    const x = Math.max(0, Math.min(PARTS - 1, ((t - from) / Math.max(1e-9, 1 - from)) * PARTS - 0.5));
    const a = Math.floor(x);
    return 0.95 * Math.sqrt(mix(own[a], own[Math.min(PARTS - 1, a + 1)], ease(x - a)) / fullest);
  };

  // Atom: shells for how far a result got, an orbit for each constructor.
  const SHELL = [1.76, 1.44, 1.1, 0.76, 0.46];
  const orbit = (s: number, a: number, r: number): V3 => {
    const [x, y] = [Math.cos(TAU * a) * r, Math.sin(TAU * a) * r];
    const [tilt, turn] = [1.12, (Math.PI * s) / n];
    const [px, py, pz] = [x, y * Math.cos(tilt), y * Math.sin(tilt)];
    // Tilted, then turned round the line of sight, as the orbits of a drawn atom are.
    return [px * Math.cos(turn) - py * Math.sin(turn), px * Math.sin(turn) + py * Math.cos(turn), pz];
  };

  // Sheets: the place in every session of a weekend.
  const inSession = new Map<string, [number, number]>();
  const key = (r: { ref: readonly [number, number] }) => `${r.ref[0]} ${r.ref[1]}`;
  for (const s of stageFacts(c)) inSession.set(key(s), [(s.shootout ? SHEETS.sprintStage : SHEETS.stage)[Math.min(2, Math.max(0, s.stage - 1))], s.position]);
  const practice = c.sets.findIndex((s) => s.id === "practice");
  if (practice >= 0) {
    const s = c.sets[practice];
    const [when, lap, race] = [col(s, "session"), col(s, "lap"), s.links.indexOf("race")];
    const rows = s.rows.map((r, i) => ({ r, i }));
    for (const own of Map.groupBy(rows.filter((x) => typeof x.r[lap] === "number"), ({ r }) => `${r[race]} ${r[when]}`).values())
      own.sort((a, b) => (a.r[lap] as number) - (b.r[lap] as number)).forEach(({ r, i }, k) => inSession.set(`${practice} ${i}`, [SHEETS.practice[Math.min(2, Math.max(0, Number(r[when]) - 1))], k + 1]));
  }
  /** Where the newest season begins: the only one whose cars are followed from sheet to sheet, or nobody could follow any. */
  const running = Math.min(1, ...list.filter((r) => r.seasonId === seasons.at(-1)).map((r) => share(r.day))) - 1e-6;
  const sheetY = (p: number) => 1 - 0.082 * (Math.min(24, p) - 1);
  // The newest weekend in front: only the running season holds every session.
  const sheetZ = (t: number) => (t - 0.5) * 3;

  const shapes: Record<Id, FilledShape> = {
    abacus: {
      of: (r) => [square(start(r)), square(flag(r)), step.get(r) ?? 0],
      put: ([x, z, h]) => [x, -0.62 + h * high, z],
      dated: (t, s, deep, n1, n2) => [2.02 + 0.16 * deep + 0.1 * n1, -0.66 + 0.04 * n2 + (s < 0 ? 0 : 0.01), (0.5 - t) * 2.9],
      state: (_s, n1, n2, n3) => [-1.95 - 0.42 * n3, -0.66 + 0.04 * n1, (n2 - 0.5) * 2.9],
      old: (u, q, j) => [(u - 0.5) * 3.4, -0.7 - 0.03 * j, -1.9 - 0.3 * Math.min(1, q)],
      mark: (t, out) => [2.5 + out * 0.5, -0.64, (0.5 - t) * 2.9],
      team: (s) => [(at01(s) - 0.5) * 3, -0.62, 1.85],
      edge: (u, j) => [(u - 0.5) * 3, -0.68 - 0.02 * j, 2.02],
    },
    sheets: {
      of: (r) => [share(r.day), r.finishPosition ?? 23.6],
      put: ([t, p]) => [SHEETS.race, sheetY(p), sheetZ(t)],
      dated: (t, s, deep, n1, n2) => [2.2 + 0.09 * deep + 0.05 * n1, 1 - 1.72 * ((rand(s, n2) + 0.1 + 0.8 * n2) / n), sheetZ(t)],
      state: (_s, n1, n2, n3) => [2.62 + 0.3 * n3, 1 - 1.72 * n2, 1.4 - 0.3 * n1],
      old: (u, q, j) => [-2.5 - 0.06 * j, sheetY(1 + 21 * Math.min(1, q)), sheetZ(u)],
      mark: (t, out) => [SHEETS.race, 1.1 + out * 0.3, sheetZ(t)],
      team: (s) => [2.28, 1 - (1.72 * (s + 0.5)) / n, 1.62],
      edge: (u, j) => [(u - 0.5) * 4.4, -1.1 - 0.03 * j, -1.66],
    },
    comets: {
      of: (r) => [share(r.day), tailOf(r, winner.get(r.raceId)), slotOf(r)],
      put: ([t, back, s]) => comet(t, back, s),
      dated: (t, s, deep, n1, n2) => { const a = TAU * (0.02 + 0.96 * t); const r = 2.36 + 0.07 * deep + 0.04 * n1; return [Math.sin(a) * r, (0.5 - at01(rand(s, n2))) * 0.3, -Math.cos(a) * r]; },
      state: (_s, n1, n2, n3) => ball(0.3, n1, n2, n3),
      old: (u, q, j) => { const a = TAU * u; const r = 2.66 + 0.12 * q; return [Math.sin(a) * r, -0.1 - 0.05 * j, -Math.cos(a) * r]; },
      mark: (t, out) => { const a = TAU * (0.02 + 0.96 * t); const r = 0.54 - out * 0.5; return [Math.sin(a) * r, 0, -Math.cos(a) * r]; },
      team: (s) => { const a = (TAU * (s + 0.5)) / n; return [Math.sin(a) * 0.36, 0.2, -Math.cos(a) * 0.36]; },
      edge: (u, j) => { const a = TAU * u; return [Math.sin(a) * 2.56, 0.02 * j, -Math.cos(a) * 2.56]; },
    },
    river: {
      of: (r) => { const t = share(r.day); const f = flow(r.teamId, t) ?? { y: n - 1, w: 0 }; return [t, bed(f.y) + (0.5 - Math.min(1, low(r.finishPosition))) * 1.8 * breadth(f.w), deepBy(slotOf(r), -0.7)]; },
      put: ([t, y, z]) => [long(t), y, z],
      dated: (t, s, deep, n1, n2) => [long(t), -1.2 - 0.05 * deep - 0.04 * n1, deepBy(rand(s, n2), -0.8)],
      state: (s, n1, n2, n3) => [2.12 + 0.34 * n3, bed((s < 0 ? n1 * (n - 1) : s) + (n2 * n - Math.floor(n2 * n) - 0.5) * 0.8), (n1 - 0.5) * 0.3],
      old: (u, q, j) => [-2.06 - 0.6 * (1 - u), 1.1 - 2.1 * Math.min(1, q), (j - 0.5) * 0.7],
      mark: (t, out) => [long(t), 1.2 + out * 0.4, 0.4],
      team: (s) => [2.04, bed(s), 0],
      edge: (u, j) => [(u - 0.5) * 4.2, -1.4 - 0.04 * j, 0.4],
    },
    ropes: {
      of: (r) => { const x = rope.get(r) ?? { turn: 0, wide: 0 }; return [share(r.day), bed(slotOf(r)), x.turn, x.wide]; },
      put: ([t, y, a, w]) => turnOf(t, y, a, w),
      dated: (t, s, deep, n1, n2) => [long(t), bed(rand(s, n2)) - 0.46 * lane, -0.3 - 0.14 * deep - 0.08 * n1],
      state: (s, n1, n2, n3) => [2.1 + 0.4 * n3, bed((s < 0 ? n1 * (n - 1) : s) + (n2 * n - Math.floor(n2 * n) - 0.5) * 0.7), (n1 - 0.5) * 0.3],
      old: (u, q, j) => [-2.06 - 0.6 * (1 - u), 1.1 - 2.1 * Math.min(1, q), (j - 0.5) * 0.7],
      mark: (t, out) => [long(t), 1.2 + out * 0.4, 0.3],
      team: (s) => [2.02, bed(s), 0],
      edge: (u, j) => [(u - 0.5) * 4.2, -1.26 - 0.04 * j, 0.3],
    },
    arch: {
      of: (r) => [age(r) ?? (young + old) / 2, age(r) == null ? 1.6 : low(r.finishPosition), share(r.day)],
      // Without a date of birth a result has no place on the arch: it waits under the middle of it.
      put: ([a, q, t]) => (q <= 1.07 ? arch(a, q, t) : [0, mix(arch((young + old) / 2, 1.07, t)[1], -0.6, (q - 1.07) / 0.53), (t - 0.5) * 1.9]),
      dated: (t, s, deep, n1, n2) => [deepBy(rand(s, n2), 3.7), -0.86 - 0.06 * deep - 0.04 * n1, (t - 0.5) * 1.9],
      state: (_s, n1, n2, n3) => { const p = ball(0.3, n1, n2, n3); return [p[0], p[1] - 0.36, p[2]]; },
      old: (u, q, j) => [(u - 0.5) * 3.9, -0.9 - 0.04 * j, -1.2 - 0.3 * Math.min(1, q)],
      mark: (t, out) => [2.2 + out, -0.74, (t - 0.5) * 1.9],
      team: (s) => [deepBy(s, 3.7), -0.8, 1.12],
      edge: (u, j) => [(u - 0.5) * 3.7, -1.12 - 0.03 * j, 1.16],
    },
    fan: {
      of: (r) => { const [s, p] = pace.get(r) ?? [1, 0]; return [s, p, seat.get(r.driverId) ?? 1]; },
      put: ([s, p, w]) => fan(s, p, w),
      dated: (t, s, deep, n1, n2) => [long(t), -1.12 - 0.05 * deep - 0.04 * n1, deepBy(rand(s, n2), -1.1)],
      state: (s, n1, n2, n3) => [-2.1 - 0.4 * n3, 1 - 1.8 * ((s < 0 ? n1 * n : s + (n2 * n - Math.floor(n2 * n))) / n), (n1 - 0.5) * 0.3],
      old: (u, q, j) => [(u - 0.5) * 3.9, -1.36 - 0.04 * j, -0.9 - 0.3 * Math.min(1, q)],
      mark: (t, out) => [long(t), -1.06, 0.62 + out],
      team: (s) => [-2.04, 1 - (1.8 * (s + 0.5)) / n, 0],
      edge: (u, j) => [(u - 0.5) * 3.9, -1.3 - 0.03 * j, 0.7],
    },
    harp: {
      of: (r) => [share(r.day), r.finishPosition ?? 26],
      put: ([t, p]) => harp(t, p),
      dated: (t, s, deep, n1, n2) => { const p = harp(t, 1, 0.16 + 0.12 * deep + 0.06 * n1); return [p[0], -1.02 - 0.05 * at01(rand(s, n2)), p[2]]; },
      state: (_s, n1, n2, n3) => { const a = Math.PI * (0.15 + 0.7 * n2); const r = 0.35 + 0.75 * n3; return [Math.cos(a) * r, -1.04 - 0.03 * n1, 0.25 + Math.sin(a) * r * 0.9]; },
      old: (u, q, j) => harp(u, 1 + 21 * Math.min(1, q), 0.55 + 0.05 * j),
      mark: (t, out) => harp(t, -0.4 - out * 5),
      team: (s) => [deepBy(s, 2.2), -0.98, 1.35],
      edge: (u, j) => [(u - 0.5) * 2.6, -1.1 - 0.02 * j, 1.5],
    },
    tide: {
      of: (r) => [share(r.day), deepBy(slotOf(r), -1.9) + (Math.min(1, low(r.finishPosition)) - 0.5) * 0.1],
      put: ([t, z]) => [long(book(t)), 0, z],
      dated: (t, s, deep, n1, n2) => [long(book(t)), 0, deepBy(rand(s, n2), -1.9) + (0.04 + 0.02 * deep + 0.02 * n1) * (deep === 2 ? 1 : -1)],
      state: (s, n1, n2, n3) => [2.1 + 0.4 * n3, (n1 - 0.5) * 0.08, deepBy(s < 0 ? n1 * (n - 1) : s, -1.9) + (n2 * n - Math.floor(n2 * n) - 0.5) * (1.4 / n)],
      old: (u, q, j) => [-2.06 - 0.6 * (1 - u), -0.04 * j, (Math.min(1, q) - 0.5) * 1.9],
      mark: (t, out) => [long(book(t)), 0, 1.06 + out],
      team: (s) => [2.02, 0.06, deepBy(s, -1.9)],
      edge: (u, j) => [(u - 0.5) * 3.9, -0.02 * j, -1.14],
    },
    atom: {
      of: (r) => { const s = reachedStep(r); return [slotOf(r), share(r.day), SHELL[s] + (r.finishPosition != null ? 0.1 * (low(r.finishPosition) - [1, 0.7, 0.24, 0.07, 0][s]) : 0)]; },
      put: ([s, t, r]) => orbit(s, 0.02 + 0.96 * t, r),
      dated: (t, s, deep, n1, n2) => orbit(rand(s, n2), 0.02 + 0.96 * t, 1.94 + 0.08 * deep + 0.04 * n1),
      state: (_s, n1, n2, n3) => ball(0.27, n1, n2, n3),
      old: (u, q, j) => { const r = 2.34 + 0.1 * q; return [Math.cos(TAU * u) * r, Math.sin(TAU * u) * r, -0.3 + 0.05 * j]; },
      mark: (t, out) => orbit(0, 0.02 + 0.96 * t, 2.24 + out * 0.5),
      team: (s) => orbit(s, 0.5, 2.24),
      edge: (u, j) => [Math.cos(TAU * u) * 2.3, Math.sin(TAU * u) * 2.3, -0.2 + 0.02 * j],
    },
  };

  const weekend = weekendsOf(byRace, share);
  const at = (id: string) => c.sets.findIndex((s) => s.id === id);
  const [qualifying, cash, races, stops] = [at("qualifying"), at("money"), at("results"), at("stops")];
  const qualified = qualifying >= 0 ? col(c.sets[qualifying], "position") : -1;
  const session = races >= 0 ? col(c.sets[races], "session") : -1;
  const place = races >= 0 ? col(c.sets[races], "position") : -1;
  fill<Id>(c, l, noise, {
    ids: WAYS, shapes, list, share, slot, low,
    row: (id, si, ri, r, own, d, [n1, n2, n3]) => {
      if (id === "sheets" && r) {
        const was = inSession.get(`${si} ${ri}`);
        const [x, p] = was ?? (si === qualifying ? [SHEETS.qualifying, c.sets[si].rows[ri][qualified] as number | null] : si === races && c.sets[si].rows[ri][session] === "sprint" ? [SHEETS.sprint, c.sets[si].rows[ri][place] as number | null]
          : si === stops ? [SHEETS.stops + 0.1 * n1, r.finishPosition] : [SHEETS.race + 0.1 + 0.08 * n1, r.finishPosition]);
        return [x, sheetY(p ?? 23.6) + (n2 - 0.5) * 0.02, sheetZ(share(r.day)) + (n3 - 0.5) * 0.02];
      }
      if (id === "tide" && si === cash && d != null && typeof c.sets[si].rows[ri][amount] === "number") return [long(book(share(d))), level(c.sets[si].rows[ri][amount] as number), deepBy(rand(own, n1), -1.9) + (n2 - 0.5) * 0.05];
      return null;
    },
    field: (id, tm, k, piece, here) => {
      const s = slot.get(tm) ?? 0;
      // The water: as wide as the points the constructor had for each of the leader's.
      if (id === "river") { const f = flow(tm, here.t); return f && [long(here.t), bed(f.y) + ((k - 4) / 4) * breadth(f.w), deepBy(s, -0.7)]; }
      // The water of the tide: how much came in, and how much went out, around that day.
      if (id === "tide") return [long(book(here.t)), k === 4 ? 0 : (k > 4 ? 1 : -1) * (Math.abs(k - 4) / 4) * swell(tm, here.t, k > 4 ? 1 : 0), deepBy(s, -1.9)];
      // From the place on the grid to the place at the flag, a thread for each car.
      if (id === "sheets") {
        const w = piece.t >= running ? weekend(piece.t) : undefined;
        const r = w && byRace.get(w.race)?.filter((x) => x.teamId === tm)[k % 2];
        return r && r.gridPosition && r.finishPosition ? [piece.end ? SHEETS.race : SHEETS.grid, sheetY(piece.end ? r.finishPosition : r.gridPosition), sheetZ(share(r.day))] : null;
      }
      // The orbit bulges where the constructor scored.
      if (id === "atom") return orbit(s, 0.02 + 0.96 * here.t, 1.84 + (k / 8) * 0.3 * here.won);
      if (id !== "comets") return null;
      const w = weekend(piece.t);
      const best = w && held(-1, tm, w.race);
      if (!best) return null;
      // From the head to the better car of the constructor, a little apart from each other on the way.
      const back = tailOf(best, winner.get(best.raceId)) * (piece.end ? 1 : 0);
      return comet(share(best.day) + (piece.end ? 0 : ((k - 4) / 8) * 0.004), back, s);
    },
  });

  // --- What they are read against ---------------------------------------------------------------------------------------------
  const loop = (f: (u: number) => V3, steps = 72) => Array.from({ length: steps + 1 }, (_, i) => f(i / steps));
  const byYear = (id: Id, out = 0.16) => years.map(({ y, t }) => ({ p: shapes[id].mark(t, out), text: y, head: true }));
  const upright = (y0: number, y1: number, z: number) => years.map(({ t }): V3[] => [[long(t), y0, z], [long(t), y1, z]]);
  const PLACES = [1, 5, 10, 15, 20];
  const nice = (top: number) => { const p = 10 ** Math.floor(Math.log10(top / 3)); const s = [1, 2, 5, 10].map((x) => x * p).find((x) => top / x <= 4.5) ?? top; return Array.from({ length: Math.floor(top / s) }, (_, i) => (i + 1) * s); };
  const [s0, s1] = [square(0.5), square(22.5)];
  const SECONDS = [5, 20, 60];
  const marksOfAge = Array.from({ length: old - young + 1 }, (_, i) => young + i).filter((a) => a % 5 === 0);
  return {
    abacus: {
      lines: [[[s0, -0.64, s0], [s1, -0.64, s1]], [[s0, -0.64, s0], [s1, -0.64, s0], [s1, -0.64, s1], [s0, -0.64, s1], [s0, -0.64, s0]], ...[3.5, 10.5].flatMap((p): V3[][] => [[[square(p), -0.64, s0], [square(p), -0.64, s1]], [[s0, -0.64, square(p)], [s1, -0.64, square(p)]]]),
        // The rods, wherever a start ended in the same place more than once.
        ...[...pile].filter(([k, h]) => h > 1 && !k.includes(".")).map(([k, h]): V3[] => { const [x, z] = k.split(" ").map(Number); return [[square(x), -0.64, square(z)], [square(x), -0.62 + (h - 1) * high, square(z)]]; })],
      labels: [...PLACES.map((p) => ({ p: [square(p), -0.64, s1 + 0.3] as V3, text: `P${p}` })), ...PLACES.map((p) => ({ p: [s0 - 0.12, -0.64, square(p)] as V3, text: `P${p}` })), { p: [0, -0.64, s1 + 0.62], text: "Grid", head: true }, { p: [s0 - 0.42, -0.64, 0], text: "Flag", head: true }],
    },
    sheets: {
      lines: [...SHEETS.practice, ...SHEETS.stage, SHEETS.qualifying, SHEETS.sprint, SHEETS.grid, SHEETS.race].map((x): V3[] => [[x, 1.04, 1.52], [x, 1.04, -1.52], [x, -0.92, -1.52], [x, -0.92, 1.52], [x, 1.04, 1.52]]),
      labels: [{ p: [SHEETS.practice[1], 1.18, 1.52], text: "Practice", head: true }, { p: [SHEETS.stage[1], 1.18, 1.52], text: "Q1 to Q3", head: true }, { p: [SHEETS.qualifying, 1.18, 1.52], text: "Qualifying", head: true }, { p: [SHEETS.sprint, 1.18, 1.52], text: "Sprint", head: true }, { p: [SHEETS.grid, 1.18, 1.52], text: "Grid", head: true }, { p: [SHEETS.race, 1.18, 1.52], text: "Race", head: true }, ...[1, 10, 20].map((p) => ({ p: [SHEETS.practice[0] - 0.1, sheetY(p), 1.52] as V3, text: `P${p}` }))],
    },
    comets: {
      lines: [...SECONDS.map((s) => loop((u) => comet(u, 0.74 * Math.sqrt(s / 100), (n - 1) / 2))), loop((u) => comet(u, 0.87, (n - 1) / 2)), ...years.map(({ t }) => loop((u) => comet(t - 0.004, 1.15 * u, (n - 1) / 2), 16))],
      labels: [...byYear("comets"), ...SECONDS.map((s) => ({ p: comet(0, 0.74 * Math.sqrt(s / 100), (n - 1) / 2), text: `${s} s` })), { p: comet(0, 0.87, (n - 1) / 2), text: "1 lap" }],
    },
    river: { lines: upright(-1.14, 1.16, 0.4), labels: [...byYear("river"), ...teams.map((_, i) => ({ p: [-2.08, bed(i), 0] as V3, text: `P${i + 1}` })).filter((_, i) => i === 0 || i === 4 || i === n - 1)] },
    ropes: { lines: upright(-1.14, 1.16, 0.3), labels: byYear("ropes") },
    arch: {
      lines: [...[1, 10, 22].flatMap((p) => [-0.95, 0.95].map((z) => loop((u) => { const x = arch(mix(young, old, u), low(p), 0); return [x[0], x[1], z]; }))), ...marksOfAge.map((a): V3[] => [arch(a, 1, 1), arch(a, 0, 1), arch(a, 0, 0)])],
      labels: marksOfAge.map((a) => ({ p: arch(a, -0.12, 1), text: `${a} years`, head: true })),
    },
    fan: {
      lines: [...nice(mostPoints).map((p): V3[] => [[-1.9, fan(1, p, 0.5)[1], 0], [1.9, fan(1, p, 0.5)[1], 0]]), ...nice(mostStarts).map((s): V3[] => [[fan(s, 0, 0.5)[0], -0.86, 0], [fan(s, 0, 0.5)[0], 1.14, 0]])],
      labels: [...nice(mostPoints).map((p) => ({ p: [1.98, fan(1, p, 0.5)[1], 0] as V3, text: `${p} pts` })), ...nice(mostStarts).map((s) => ({ p: [fan(s, 0, 0.5)[0], 1.22, 0] as V3, text: `Race ${s}`, head: true }))],
    },
    harp: {
      lines: [loop((u) => harp(u, 0.2)), ...[...byRace.values()].map((own): V3[] => { const t = share(own[0].day); return [harp(t, 0.2), harp(t, Math.max(1, ...own.map((r) => r.finishPosition ?? 0)))]; })],
      labels: [...byYear("harp", 0.1), ...[1, 10, 20].map((p) => ({ p: harp(-0.03, p), text: `P${p}` }))],
    },
    tide: {
      lines: [...teams.map((_, s): V3[] => [[-1.95, 0, deepBy(s, -1.9)], [1.95, 0, deepBy(s, -1.9)]]), ...years.map(({ t }): V3[] => [[long(book(t)), 0, -0.98], [long(book(t)), 0, 0.98]]), ...(near == null ? [] : [[[long(near), -0.9, 0.98], [long(near), 0.9, 0.98]] as V3[]])],
      labels: [...(near == null ? byYear("tide") : byYear("tide").filter((_, i) => i === 0)), ...(near == null ? [] : [{ p: [long(near), 1.02, 0.98] as V3, text: "Ledger begins", head: true }]), { p: [-2.1, 0.8, 0], text: "Income", head: true }, { p: [-2.1, -0.8, 0], text: "Spending", head: true }],
    },
    atom: {
      lines: SHELL.map((r) => loop((u) => [Math.cos(TAU * u) * r, Math.sin(TAU * u) * r, 0])),
      labels: ["Not finished", "Finished", "Points", "Podium", "Won"].map((text, i) => ({ p: [0, -SHELL[i], 0] as V3, text })),
    },
  };
}
