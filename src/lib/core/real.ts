import { realHistory, type RealHistory } from "@/lib/analytics/real";
import type { Reference } from "@/lib/analytics/real";
import type { CoreGraph } from "./types";

/** The real past of the people and constructors in a graph. It hangs beside the records, never among them: it is not from the save. */
export function withRealHistory(g: CoreGraph, ref: Reference): CoreGraph {
  const fact = (i: number, label: string) => g.nodes[i].facts?.find(([l]) => l === label)?.[1];
  const began = Math.min(...g.nodes.flatMap((n, i) => (n.k === "race" && fact(i, "Completed") === true && n.up ? [Number(g.nodes[n.up[0]].a?.[0])] : [])).filter(Number.isFinite));
  if (!Number.isFinite(began)) return g;
  const finals = g.sets.find((s) => s.id === "finals");
  const at = (k: string) => (finals ? (finals.links as string[]).indexOf(k) : -1);
  const f = (k: string) => (finals ? finals.links.length + finals.fields.findIndex((x) => x.k === k) : -1);
  const [driver, former, team, past, table, place, points] = [at("driver"), at("former"), at("team"), at("past"), f("table"), f("position"), f("points")];
  const rows = (finals?.rows ?? []).map((r) => ({ kind: r[table], season: Number(g.nodes[r[past] as number]?.id), who: (r[driver] as number) >= 0 ? (r[driver] as number) : (r[former] as number), team: r[team] as number, place: r[place] as number | null, points: r[points] as number | null }));
  const people = g.nodes.flatMap((n, i) => (n.k === "driver" || n.k === "former" ? [{ key: i, name: n.n, last: n.a?.[0] ?? n.n, born: (n.k === "driver" ? (fact(i, "Born") as string | null) : null) ?? null }] : []));
  const real: RealHistory<number> = realHistory(ref, people, rows.filter((r) => r.kind === "Drivers").map((r) => ({ ...r, key: r.who < 0 ? null : r.who })), rows.filter((r) => r.kind === "Constructors").map((r) => ({ ...r, key: r.team < 0 ? null : r.team })), began);
  return real.years.length && real.drivers.length ? { ...g, real: { ...real, source: ref.source } } : g;
}
