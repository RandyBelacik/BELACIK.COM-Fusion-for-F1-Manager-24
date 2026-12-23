import { isoDay, recordDay, type Core, type RecordRef } from "./model";
import type { Family, NodeKind } from "./types";

/**
 * A selection: points that the user framed or clicked together. It lives as long as the page, because it names places in
 * the graph; everything that keeps longer (the board, a window of a question) names things by key.
 */
export type Picked = { id: string; refs: readonly RecordRef[]; nodes: readonly number[] };
export type Share = { label: string; n: number; share: number; node?: number; family?: Family; refs: RecordRef[] };

const kept = new WeakMap<Core, Map<string, Picked>>();
let count = 0;
export function keepPick(c: Core, refs: readonly RecordRef[], nodes: readonly number[]): Picked {
  const mine = kept.get(c) ?? kept.set(c, new Map()).get(c)!;
  const p = { id: `pick:${++count}`, refs, nodes };
  if (mine.size > 40) mine.delete(mine.keys().next().value!);
  mine.set(p.id, p);
  return p;
}
export const pickOf = (c: Core, id: string) => kept.get(c)?.get(id);

/** Adds a point to a selection, or takes it out if it is in it. */
export function toggled(c: Core, p: Picked | null, at: { node: number } | { ref: RecordRef }): Picked | null {
  let [refs, nodes] = [p?.refs ?? [], p?.nodes ?? []];
  if ("node" in at) nodes = nodes.includes(at.node) ? nodes.filter((n) => n !== at.node) : [...nodes, at.node];
  else refs = refs.some((r) => r.join() === at.ref.join()) ? refs.filter((r) => r.join() !== at.ref.join()) : [...refs, at.ref];
  return refs.length + nodes.length ? keepPick(c, refs, nodes) : null;
}

export const pickTitle = (p: Picked) => [
  ...(p.refs.length ? [`${p.refs.length.toLocaleString("en-GB")} ${p.refs.length === 1 ? "record" : "records"}`] : []),
  ...(p.nodes.length ? [`${p.nodes.length.toLocaleString("en-GB")} ${p.nodes.length === 1 ? "thing" : "things"}`] : []),
].join(", ") || "Nothing";

/** What a selection is made of: its records by kind, by the things they name and by year. The largest first. */
export function facets(c: Core, p: Picked): { id: string; label: string; rows: Share[] }[] {
  const group = (key: (r: RecordRef) => string | number | null, name: (k: string | number) => Omit<Share, "n" | "share" | "refs">, sort?: (a: Share, b: Share) => number): Share[] => {
    const by = new Map<string | number, RecordRef[]>();
    for (const r of p.refs) { const k = key(r); if (k != null) (by.get(k) ?? by.set(k, []).get(k)!).push(r); }
    const rows = [...by].map(([k, refs]) => ({ ...name(k), n: refs.length, share: 0, refs })).sort(sort ?? ((a, b) => b.n - a.n || a.label.localeCompare(b.label)));
    const top = Math.max(1, ...rows.map((r) => r.n));
    return rows.map((r) => ({ ...r, share: r.n / top }));
  };
  const link = (kinds: NodeKind[]) => (r: RecordRef) => { const s = c.sets[r[0]]; const i = s.links.findIndex((k) => kinds.includes(k)); const n = i < 0 ? -1 : (s.rows[r[1]][i] as number); return n >= 0 ? n : null; };
  const node = (n: string | number) => ({ label: c.nodes[n as number].n, node: n as number });
  return [
    { id: "kind", label: "Kinds of records", rows: group((r) => r[0], (k) => ({ label: c.sets[k as number].label, family: c.sets[k as number].family })) },
    { id: "driver", label: "Drivers", rows: group(link(["driver"]), node) },
    { id: "team", label: "Constructors", rows: group(link(["team"]), node) },
    { id: "race", label: "Race weekends", rows: group(link(["race"]), node) },
    { id: "year", label: "Years", rows: group((r) => { const d = recordDay(c, c.sets[r[0]], c.sets[r[0]].rows[r[1]]); return d == null ? null : isoDay(d).slice(0, 4); }, (k) => ({ label: String(k) }), (a, b) => a.label.localeCompare(b.label)) },
  ].filter((f) => f.rows.length > 0);
}

/** What can be compared among the chosen things: drivers with drivers, constructors with constructors. */
export function comparable(c: Core, nodes: readonly number[]): number[] {
  const [d, t] = (["driver", "team"] as const).map((k) => nodes.filter((n) => c.nodes[n].k === k));
  return d.length > 1 ? d : t.length > 1 ? t : [];
}
