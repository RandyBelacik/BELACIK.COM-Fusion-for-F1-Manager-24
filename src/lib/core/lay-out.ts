import { layoutCore, TOGETHER, type FormationId, type Laid, type Places } from "./layout";
import { createCore, withArchive } from "./model";
import type { Archive, CoreGraph } from "./types";

/** What the worker hands over: first what every picture starts with, then the other shapes, group by group. */
export type LaidMessage = { base: Laid } | { group: number; places: Places } | { done: true };

const buffers = (p: Places) => [...Object.values(p.points), ...Object.values(p.lines)].map((a) => a.buffer as ArrayBuffer);

/** Reads a career and places all its shapes. Nothing in it needs the page, so it runs beside it. */
export function* layOut(graph: string, archive: string | null): Generator<{ message: LaidMessage; give: ArrayBuffer[] }> {
  const layout = layoutCore(createCore(withArchive(JSON.parse(graph) as CoreGraph, archive ? (JSON.parse(archive) as Archive) : null)));
  const of = (ids: readonly FormationId[]): Places => {
    const pick = (from: Record<FormationId, Float32Array>) => Object.fromEntries(ids.map((id) => [id, from[id]]));
    return { points: pick(layout.positions), lines: pick(layout.threads.positions) };
  };
  // The other shapes are built on the first, so those are copied before they are given away.
  const copy = <T extends Float32Array | Int32Array | Uint8Array | Int16Array>(a: T) => a.slice() as T;
  const grouped = new Set<FormationId>(TOGETHER.flat());
  const outside = (Object.keys(layout.positions) as FormationId[]).filter((id) => !grouped.has(id));
  const own = of(outside);
  const places: Places = { points: Object.fromEntries(Object.entries(own.points).map(([id, a]) => [id, copy(a)])), lines: Object.fromEntries(Object.entries(own.lines).map(([id, a]) => [id, copy(a)])) };
  const { positions: _, ...lines } = layout.threads;
  void _;
  const threads = Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, typeof v === "number" ? v : copy(v)])) as Laid["threads"];
  const base: Laid = { family: copy(layout.family), heat: copy(layout.heat), time: copy(layout.time), team: copy(layout.team), set: copy(layout.set), row: copy(layout.row), first: layout.first, places, threads };
  yield { message: { base }, give: [...buffers(places), ...[base.family, base.heat, base.time, base.team, base.set, base.row, ...Object.values(threads).filter((v) => typeof v !== "number")].map((a) => a.buffer as ArrayBuffer)] };
  for (let group = 0; group < TOGETHER.length; group++) {
    const got = of(TOGETHER[group]);
    yield { message: { group, places: got }, give: buffers(got) };
  }
  yield { message: { done: true }, give: [] };
}
