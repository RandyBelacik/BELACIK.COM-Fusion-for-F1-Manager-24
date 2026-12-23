import { connection, findNode, nodeKey, recordLine, type Core, type RecordRef } from "./model";
import type { Cell, RecordSet } from "./types";

/**
 * The board: things, questions and single records that the user keeps, each with a note. It lives in the browser. A pin
 * names what it stands for by key, not by place in the graph, so it survives the next import of the career.
 */
export type Pin = { key: string; note?: string };
export type Pinned = { pin: Pin } & ({ is: "node"; i: number } | { is: "ask"; line: string } | { is: "record"; ref: RecordRef } | { is: "gone" });
export const MAX_PINS = 60;

const rowKey = (c: Core, s: RecordSet, row: Cell[]) => {
  const text = JSON.stringify(row.map((v, i) => (i < s.links.length ? ((v as number) >= 0 ? nodeKey(c.nodes[v as number]) : "") : v)));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `record:${s.id}:${(h >>> 0).toString(36)}`;
};
export const nodePin = (c: Core, i: number) => `node:${nodeKey(c.nodes[i])}`;
export const askPin = (line: string) => `ask:${line}`;
export const recordPin = (c: Core, [si, ri]: RecordRef) => rowKey(c, c.sets[si], c.sets[si].rows[ri]);

export function resolve(c: Core, pins: Pin[]): Pinned[] {
  return pins.map((pin): Pinned => {
    const [kind, ...rest] = pin.key.split(":");
    if (kind === "ask") return { pin, is: "ask", line: rest.join(":") };
    if (kind === "node") {
      const i = findNode(c, rest.join(":"));
      return i < 0 ? { pin, is: "gone" } : { pin, is: "node", i };
    }
    const si = c.sets.findIndex((s) => s.id === rest[0]);
    const ri = si < 0 ? -1 : c.sets[si].rows.findIndex((r) => rowKey(c, c.sets[si], r) === pin.key);
    return ri < 0 ? { pin, is: "gone" } : { pin, is: "record", ref: [si, ri] };
  });
}

export type Tie = { a: number; b: number; /** Records that name both. */ shared: RecordRef[]; /** Otherwise the shortest way, ends included. */ way: number[] | null; via: RecordRef[] };
/** What links the pinned things, pair by pair: common records first, otherwise the shortest chain. */
export function ties(c: Core, nodes: number[]): Tie[] {
  const out: Tie[] = [];
  const list = [...new Set(nodes)].slice(0, 10);
  list.forEach((a, k) => {
    const mine = new Set(c.touching[a].map((r) => r.join()));
    for (const b of list.slice(k + 1)) {
      const shared = c.touching[b].filter((r) => mine.has(r.join()));
      const way = shared.length ? null : connection(c, a, b);
      out.push({ a, b, shared, way: way?.map((x) => x.node) ?? null, via: way?.flatMap((x) => (x.via ? [x.via] : [])) ?? [] });
    }
  });
  return out.sort((x, y) => y.shared.length - x.shared.length || (x.way?.length ?? 99) - (y.way?.length ?? 99));
}

export function parsePins(raw: unknown, fallback: Pin[]): Pin[] {
  if (!Array.isArray(raw)) return fallback;
  const seen = new Set<string>();
  return raw.flatMap((x): Pin[] => {
    if (typeof x?.key !== "string" || !/^(node|ask|record):/.test(x.key) || x.key.length > 300 || seen.has(x.key)) return [];
    seen.add(x.key);
    return [{ key: x.key, ...(typeof x.note === "string" && x.note ? { note: x.note.slice(0, 2000) } : {}) }];
  }).slice(0, MAX_PINS);
}

/** The board as text to keep or to send. */
export function boardText(c: Core, list: Pinned[]): string {
  const lines = [`# Board: ${c.career.name}`, "", c.career.demo ? "Fictional demo career." : `State of the career: ${c.career.asOf ?? "unknown"}.`, ""];
  for (const p of list) {
    if (p.is === "gone") continue;
    const s = p.is === "record" ? c.sets[p.ref[0]] : null;
    const head = p.is === "node" ? c.nodes[p.i].n : p.is === "ask" ? `Question: ${p.line}` : `${s!.label}: ${recordLine(s!, s!.rows[p.ref[1]], 6)}`;
    lines.push(`- **${head}**${p.pin.note ? `\n  ${p.pin.note.replaceAll("\n", "\n  ")}` : ""}`);
  }
  const found = ties(c, list.flatMap((p) => (p.is === "node" ? [p.i] : [])));
  if (found.length) {
    lines.push("", "## Links", "");
    for (const t of found) lines.push(`- ${c.nodes[t.a].n} and ${c.nodes[t.b].n}: ${t.shared.length ? `${t.shared.length} common ${t.shared.length === 1 ? "record" : "records"}` : t.way ? t.way.map((n) => c.nodes[n].n).join(" > ") : "no link stored"}`);
  }
  return `${lines.join("\n")}\n`;
}
