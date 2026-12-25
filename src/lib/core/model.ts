import { DASH, fmtDate, fmtLapTime, fmtMoney, fmtNumber, fmtPoints, fmtRaceTime, fmtSeconds } from "@/lib/format";
import type { Archive, Cell, CoreGraph, CoreNode, Format, NodeKind, RecordSet } from "./types";

/** A record is addressed by its set and its row. */
export type RecordRef = readonly [set: number, row: number];

/** The graph with the look-ups the views, the console and the findings share. */
export type Core = CoreGraph & {
  /** Records that touch a node, per node. */
  touching: RecordRef[][];
  /** Nodes that name the node as the one they belong to. */
  below: number[][];
  /** First and last day of the career, in days since 1970. */
  span: [number, number];
  total: number;
  set: (id: string) => RecordSet | undefined;
};

/** Keeps answers: a career has some thousand days and asks for them a million times. */
function remembered<K, V>(f: (k: K) => V): (k: K) => V {
  const known = new Map<K, V>();
  return (k) => {
    let v = known.get(k);
    if (v === undefined) { if (known.size > 40_000) known.clear(); known.set(k, (v = f(k))); }
    return v;
  };
}
export const day = remembered((iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000));
export const isoDay = remembered((d: number) => new Date(d * 86_400_000).toISOString().slice(0, 10));

const columns = new WeakMap<RecordSet, Map<string, number>>();
/** Column of a field in a row: links come first. */
export const col = (s: RecordSet, key: string) => {
  let own = columns.get(s);
  if (!own) columns.set(s, (own = new Map(s.fields.map((f, i) => [f.k as string, s.links.length + i] as const).reverse())));
  return own.get(key) ?? -1;
};

/** Joins the archive of the save to the career, so tables are nodes like any other. */
export function withArchive(g: CoreGraph, a: Archive | null): CoreGraph {
  if (!a) return g;
  const shift = g.nodes.length;
  return { ...g, nodes: [...g.nodes, ...a.nodes], sets: [...g.sets, { ...a.set, rows: a.set.rows.map((r) => [(r[0] as number) + shift, ...r.slice(1)]) }] };
}

export function createCore(g: CoreGraph): Core {
  const touching: RecordRef[][] = g.nodes.map(() => []);
  const below: number[][] = g.nodes.map(() => []);
  let total = 0;
  g.sets.forEach((s, si) => {
    total += s.rows.length;
    s.rows.forEach((row, ri) => {
      for (let i = 0; i < s.links.length; i++) {
        const n = row[i] as number;
        if (n >= 0) touching[n].push([si, ri]);
      }
    });
  });
  g.nodes.forEach((n, i) => n.up?.forEach((p) => below[p].push(i)));
  let lo = Infinity;
  let hi = -Infinity;
  const seen = (iso: string | null | undefined) => {
    if (!iso) return;
    const d = day(iso);
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  };
  // Contracts can begin years before the career, so the span is that of races, money and states.
  const dated = g.sets.filter((s) => ["money", "states", "balances"].includes(s.id));
  for (const s of dated) for (const r of s.rows) seen(r[col(s, "date")] as string);
  for (const n of g.nodes) if (n.k === "race" && n.facts?.some(([l, v]) => l === "Completed" && v)) seen(n.t);
  if (g.career.asOf) seen(g.career.asOf);
  if (lo > hi) [lo, hi] = [0, 1];
  if (lo === hi) hi = lo + 1;
  const byId = new Map(g.sets.map((s) => [s.id, s]));
  return { ...g, touching, below, span: [lo, hi], total, set: (id) => byId.get(id) };
}

/** The day a record belongs to: its own date, else that of its race or design. Null: it describes the present state. */
export function recordDay(c: CoreGraph, s: RecordSet, row: Cell[]): number | null {
  const d = col(s, "date");
  if (d >= 0 && row[d]) return day(row[d] as string);
  const via = s.links.findIndex((k) => k === "race");
  if (via >= 0) {
    const t = c.nodes[row[via] as number]?.t;
    if (t) return day(t);
  }
  return null;
}

/** Points with their word. */
export const ptsText = (v: number | null) => `${fmtCell(v, "points")} ${v === 1 ? "point" : "points"}`;

export function fmtCell(v: Cell | undefined, f: Format): string {
  if (v == null || v === "") return DASH;
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v === "string") return f === "date" ? fmtDate(v.slice(0, 10)) : v;
  switch (f) {
    case "lap": return fmtLapTime(v);
    case "time": return fmtRaceTime(v);
    case "sec": return fmtSeconds(v);
    case "money": return fmtMoney(v);
    case "points": return fmtPoints(v);
    case "share": return `${Math.round(v * 100)}%`;
    case "code": return String(v);
    case "num": return fmtNumber(v, Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 2 : 1);
    default: return fmtNumber(v, Number.isInteger(v) ? 0 : 1);
  }
}

/** One record in a line: the values that tell it apart, without empty ones. */
export function recordLine(s: RecordSet, row: Cell[], max = 4): string {
  const parts: string[] = [];
  s.fields.forEach((f, i) => {
    const v = row[s.links.length + i];
    if (parts.length >= max || v == null || v === "" || v === false || f.k === "date") return;
    parts.push(f.f === "text" ? String(v) : v === true ? f.label : `${f.label} ${fmtCell(v, f.f)}`);
  });
  return parts.join(" · ");
}

/** The time before the career ties nothing in the career together: a seat of 2021 makes nobody a team mate of today. */
const isOld = (c: Core, i: number) => c.nodes[i].k === "past" || c.nodes[i].k === "former";
/** The records of a thing: those that name it, and for a season or a circuit those of the race weekends in it. */
export const recordsUnder = (c: Core, node: number): RecordRef[] => (c.nodes[node].k === "season" || c.nodes[node].k === "circuit" ? [...c.touching[node], ...c.below[node].flatMap((r) => (c.nodes[r].k === "race" ? c.touching[r] : []))] : c.touching[node]);
export const tiesOf = (c: Core, node: number, old = isOld(c, node)) => (old ? c.touching[node] : c.touching[node].filter(([si]) => c.sets[si].family !== "before"));

/** Nodes a node is tied to, through records or directly, the closest ties first. */
export function neighbours(c: Core, node: number): { node: number; records: number }[] {
  const n = new Map<number, number>();
  const add = (i: number, w: number) => i >= 0 && i !== node && n.set(i, (n.get(i) ?? 0) + w);
  for (const [si, ri] of tiesOf(c, node)) {
    const s = c.sets[si];
    for (let i = 0; i < s.links.length; i++) add(s.rows[ri][i] as number, 1);
  }
  c.nodes[node].up?.forEach((i) => add(i, 0));
  c.below[node].forEach((i) => add(i, 0));
  return [...n].map(([i, records]) => ({ node: i, records })).sort((a, b) => b.records - a.records || a.node - b.node);
}

/** The shortest chain of things that ties two nodes together. Each step names one record, or the direct link. */
export function connection(c: Core, from: number, to: number): { node: number; via: RecordRef | null }[] | null {
  if (from === to) return [{ node: from, via: null }];
  const back = new Map<number, { from: number; via: RecordRef | null }>([[from, { from: -1, via: null }]]);
  const old = isOld(c, from) || isOld(c, to);
  let edge = [from];
  while (edge.length && !back.has(to)) {
    const next: number[] = [];
    for (const at of edge) {
      const reach = (i: number, via: RecordRef | null) => {
        if (i < 0 || back.has(i)) return;
        back.set(i, { from: at, via });
        next.push(i);
      };
      for (const ref of tiesOf(c, at, old)) {
        const s = c.sets[ref[0]];
        for (let i = 0; i < s.links.length; i++) reach(s.rows[ref[1]][i] as number, ref);
      }
      c.nodes[at].up?.forEach((i) => reach(i, null));
      c.below[at].forEach((i) => reach(i, null));
    }
    edge = next;
  }
  if (!back.has(to)) return null;
  const path: { node: number; via: RecordRef | null }[] = [];
  for (let at = to; at >= 0; at = back.get(at)!.from) path.unshift({ node: at, via: back.get(at)!.via });
  return path;
}

export const nodeKey = (n: CoreNode) => `${n.k}:${n.id}`;
export function findNode(c: CoreGraph, key: string | null | undefined): number {
  return key ? c.nodes.findIndex((n) => nodeKey(n) === key) : -1;
}
export const ofKind = (c: CoreGraph, k: NodeKind) => c.nodes.flatMap((n, i) => (n.k === k ? [i] : []));
