import type { Layout } from "./layout";
import type { Core, RecordRef } from "./model";

/**
 * Where a thing stands while something about it is told. A driver has one place in a shape, but what is told of them happened
 * somewhere: a climb from P22 to P9 in Shanghai is shown at that result, on that circuit, and not at the place of the driver's name.
 * For every thing named, the record of the story that belongs to it, as a point: the main result before anything else, the newest when
 * there are several. A thing without a record in the story keeps its own place. Races, seasons and circuits always do.
 */
export function standsOf(c: Core, l: Pick<Layout, "first" | "time" | "nodeCount">, nodes: readonly number[], refs: readonly RecordRef[]): Map<number, number> {
  const out = new Map<number, number>();
  if (!refs.length) return out;
  const wanted = new Set(nodes.filter((n) => ["driver", "team", "staff", "design"].includes(c.nodes[n].k)));
  if (!wanted.size) return out;
  const weight = new Map<number, number>();
  for (const [si, ri] of refs) {
    const s = c.sets[si];
    // The time before the career has places of its own.
    if (!s || s.family === "before") continue;
    const row = s.rows[ri];
    const race = s.links.indexOf("race");
    const at = race >= 0 && (row[race] as number) >= 0 ? (row[race] as number) : -1;
    const point = l.first[si] + ri;
    const w = (s.id === "results" ? 2 : 0) + (at >= 0 ? 1 : 0) + Math.max(0, l.time[point]) * 0.9;
    for (const n of s.links.map((_, k) => row[k] as number)) if (wanted.has(n) && w > (weight.get(n) ?? -1)) { weight.set(n, w); out.set(n, point); }
  }
  return out;
}
