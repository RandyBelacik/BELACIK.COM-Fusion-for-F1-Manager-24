import { fmtSigned } from "@/lib/format";
import { fmtCell, type Core } from "../model";
import { posterOf, posterText } from "../poster";
import { KIND_LABEL, type Cell, type Format } from "../types";
import type { Block, Column, Row, Screen } from "./types";

/** Screens in characters, for the terminal, the clipboard and CSV. */
export const cellText = (c: Core, v: Cell, col: Pick<Column, "f" | "unit" | "signed">): string => {
  if (col.f === "node") return typeof v === "string" ? v : typeof v === "number" && v >= 0 ? c.nodes[v].n : "";
  if (v == null || v === "") return "";
  const t = col.signed && typeof v === "number" ? (col.f === "money" ? `${v > 0 ? "+" : ""}${fmtCell(v, "money")}` : fmtSigned(v, Number.isInteger(v) ? 0 : Math.abs(v) < 10 ? 2 : 1)) : fmtCell(v, col.f);
  return col.unit === "%" ? `${t}%` : t;
};
export const valueText = (v: number, a: { f: Format; unit?: string; signed?: boolean }) => `${a.signed && a.f !== "money" ? fmtSigned(v, a.f === "int" || Number.isInteger(v) ? 0 : 2) : fmtCell(v, a.f)}${a.unit ? (a.unit === "%" ? "%" : ` ${a.unit}`) : ""}`;

const TICKS = "▁▂▃▄▅▆▇█";
export function spark(v: (number | null)[], places = false): string {
  const l = v.filter((x): x is number => x != null);
  const [lo, hi] = [Math.min(...l), Math.max(...l)];
  return v.map((x) => (x == null ? "·" : TICKS[hi === lo ? 3 : Math.round(((places ? hi - x : x - lo) / (hi - lo)) * 7)])).join("");
}
const bar = (share: number, width: number) => "█".repeat(Math.max(0, Math.round(Math.min(1, share) * width)));
const fit = (s: string, n: number, right = false) => { const t = s.length > n ? `${s.slice(0, n - 1)}…` : s; return right ? t.padStart(n) : t.padEnd(n); };

export function rowsText(head: string[], rows: string[][], right: boolean[], max = 24): string {
  const w = head.map((h, i) => Math.min(i ? max : 30, Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length))));
  const line = (r: string[]) => r.map((x, i) => fit(x ?? "", w[i], right[i])).join("  ").trimEnd();
  return [line(head), w.map((n) => "─".repeat(n)).join("  "), ...rows.map(line)].join("\n");
}

export function blockText(c: Core, b: Block, limit = 20): string {
  const more = (n: number) => (n > limit ? `\n… ${n - limit} more` : "");
  const head = "title" in b && b.title ? `${b.title}\n` : "";
  switch (b.is) {
    case "figures": return b.items.map((i) => `${i.label}: ${i.value}${i.sub ? ` (${i.sub})` : ""}`).join("\n");
    case "table": {
      // Columns that hold nothing in these rows are left out of the text.
      const use = b.cols.flatMap((k, i) => (b.rows.slice(0, limit).some((r) => cellText(c, r.v[i] ?? null, k)) ? [i] : []));
      return head + rowsText(use.map((i) => b.cols[i].label), b.rows.slice(0, limit).map((r) => use.map((i) => cellText(c, r.v[i] ?? null, b.cols[i]) + (r.least?.[i] ? "+" : ""))), use.map((i) => b.cols[i].f !== "node" && b.cols[i].f !== "text")) + more(b.rows.length);
    }
    case "lines": {
      const n = Math.max(...b.series.map((s) => s.name.length), 4);
      return head + b.series.slice(0, limit).map((s) => `${fit(s.name, Math.min(22, n))}  ${spark(s.v, b.y.places)}  ${valueText(s.v.findLast((v) => v != null) ?? 0, b.y)}`).join("\n") + more(b.series.length);
    }
    case "bars": {
      const total = (v: number[]) => v.reduce((a, x) => a + Math.max(0, x), 0);
      const top = Math.max(...b.items.map((i) => (b.signed ? Math.max(...i.v.map(Math.abs)) : total(i.v))), 1e-9);
      const n = Math.min(22, Math.max(...b.items.map((i) => i.label.length)));
      return head + b.items.slice(0, limit).map((i) => `${fit(i.label, n)}  ${fit(bar((b.signed ? Math.abs(i.v[0]) : total(i.v)) / top, 24), 24)}  ${valueText(b.signed ? i.v[0] : total(i.v), b)}`).join("\n") + more(b.items.length);
    }
    case "scatter": return head + rowsText(["", b.x.label, b.y.label], [...b.points].sort((p, q) => q.y - p.y).slice(0, limit).map((p) => [p.label, valueText(p.x, b.x), valueText(p.y, b.y)]), [false, true, true]) + more(b.points.length);
    case "radar": return head + rowsText(["", ...b.series.map((s) => s.name)], b.axes.map((a, i) => [a.label, ...b.series.map((s) => (s.v[i] == null ? "" : String(Math.round(s.v[i]! * (a.max === 1 ? 100 : 1)))))]), [false, ...b.series.map(() => true)]);
    case "matrix": return head + rowsText([b.corner, ...b.cols.map((k) => k.short)], b.rows.slice(0, limit).map((r, i) => [r.label, ...b.cells[i].map((x) => x?.t ?? "·")]), [false, ...b.cols.map(() => true)], 12) + more(b.rows.length);
    case "poster": { const p = posterOf(c, b.node, b.until); return p ? posterText(p) : ""; }
    case "spread": return head + rowsText(["", "Lowest", "Median", "Highest", "Values"], b.items.slice(0, limit).map((i) => { const v = i.v.map((x) => x.v).sort((p, q) => p - q); const m = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2; return v.length ? [i.label, valueText(v[0], b.y), valueText(m, b.y), valueText(v.at(-1)!, b.y), String(v.length)] : [i.label, "", "", "", "0"]; }), [false, true, true, true, true]);
  }
}
/** Names come from a save, so nothing in them may become a link, a heading or the edge of a table. */
export const plainMd = (s: string) => s.replace(/[\\`*_[\]<>|~]/g, "\\$&").replace(/\s+/g, " ");
/** A window as a post: tables as Markdown, which Reddit, GitHub and most forums draw as tables. */
export function screenMarkdown(c: Core, s: Screen, view?: string, limit = 30): string {
  const v = s.views.find((x) => x.id === view) ?? s.views[0];
  const part = (b: Block) => {
    const head = "title" in b && b.title ? `**${plainMd(b.title)}**\n\n` : "";
    if (b.is === "figures") return b.items.map((i) => `- ${plainMd(i.label)}: **${plainMd(i.value)}**${i.sub ? ` (${plainMd(i.sub)})` : ""}`).join("\n");
    if (b.is === "poster") return plainMd(blockText(c, b));
    if (b.is === "table") {
      const rows = b.rows.slice(0, limit);
      const use = b.cols.flatMap((k, i) => (rows.some((r) => cellText(c, r.v[i] ?? null, k)) ? [i] : []));
      const line = (l: string[]) => `| ${l.map(plainMd).join(" | ")} |`;
      return head + [line(use.map((i) => b.cols[i].label || b.cols[i].tip || "#")), line(use.map((i) => (b.cols[i].f === "node" || b.cols[i].f === "text" ? "---" : "---:"))), ...rows.map((r) => line(use.map((i) => cellText(c, r.v[i] ?? null, b.cols[i]) + (r.least?.[i] ? "+" : ""))))].join("\n") + (b.rows.length > limit ? `\n\n${b.rows.length - limit} more` : "");
    }
    // What is a drawing keeps its columns only in letters of one width.
    return `${head}${blockText(c, { ...b, title: undefined }, limit).split("\n").map((l) => `    ${l}`).join("\n")}`;
  };
  return [`**${plainMd(s.title)}**${s.sub ? `  \n${plainMd(s.sub)}` : ""}`, ...(v ? v.blocks.map(part) : [])].join("\n\n");
}
export function screenText(c: Core, s: Screen, view?: string, limit?: number): string {
  const v = s.views.find((x) => x.id === view) ?? s.views[0];
  return [s.title + (s.sub ? `, ${s.sub}` : ""), "", ...(v ? v.blocks.map((b) => blockText(c, b, limit)) : [])].join("\n");
}

/** What a block holds as rows and columns, with numbers as numbers. */
const about = (c: Core, node: number | undefined, other: string) => (node != null && c.nodes[node] ? KIND_LABEL[c.nodes[node].k][0] : other);
/** How a number of a column is written where it has a unit: a time, money, a share. Null: as the number it is. */
export const formOf = (b: Block) => (k: number, v: number): string | null => {
  const a: { f?: Format | "node"; unit?: string } | undefined = b.is === "table" ? b.cols[k] : b.is === "bars" ? b : b.is === "lines" || b.is === "spread" ? b.y : b.is === "scatter" ? (k === 1 ? b.x : b.y) : undefined;
  return !k || !a?.f || a.f === "node" ? null : ["lap", "time", "sec", "money", "share"].includes(a.f) || a.unit ? valueText(v, { f: a.f, unit: a.unit }) : null;
};
export function blockTable(c: Core, b: Block): { head: string[]; rows: (string | number | boolean | null)[][] } {
  const row = (r: Row, cols: Column[]) => cols.map((k, i) => (k.f === "node" ? cellText(c, r.v[i] ?? null, k) || null : (r.v[i] ?? null)));
  switch (b.is) {
    case "figures": return { head: ["Figure", "Value"], rows: b.items.map((i) => [i.label, i.value]) };
    case "table": return { head: b.cols.map((k) => k.label || k.tip || ""), rows: b.rows.map((r) => row(r, b.cols)) };
    case "lines": return { head: [about(c, b.x[0]?.node, "Date"), ...b.series.map((s) => s.name)], rows: b.x.map((x, i) => [x.label, ...b.series.map((s) => s.v[i] ?? null)]) };
    case "bars": return { head: [about(c, b.items[0]?.node, "Name"), ...(b.keys?.map((k) => k.name) ?? ["Value"])], rows: b.items.map((i) => [i.label, ...i.v]) };
    case "scatter": return { head: [about(c, b.points[0]?.node, "Name"), b.x.label, b.y.label], rows: b.points.map((p) => [p.label, p.x, p.y]) };
    case "radar": return { head: ["Measure", ...b.series.map((s) => s.name)], rows: b.axes.map((a, i) => [a.label, ...b.series.map((s) => s.v[i])]) };
    case "matrix": return { head: [b.corner, ...b.cols.map((k) => k.label)], rows: b.rows.map((r, i) => [r.label, ...b.cells[i].map((x) => x?.t ?? null)]) };
    case "poster": { const p = posterOf(c, b.node, b.until); return { head: ["Race", p?.kind === "season" ? "Won by" : "Result"], rows: (p?.rays ?? []).map((r) => [p!.slots[r.slot].label, r.says.replace(`${p!.slots[r.slot].label}: `, "")]) }; }
    case "spread": return { head: [about(c, b.items[0]?.node, "Name"), "Value", "Of"], rows: b.items.flatMap((i) => i.v.map((v) => [i.label, v.v, v.tip])) };
  }
}

/** What a screen says in one line, for a list of them: its first figure, or the first of its order. Null when it has neither. */
export function headline(c: Core, sc: Screen): { what: string; value: string } | null {
  const all = sc.views.flatMap((v) => v.blocks);
  for (const b of all) {
    if (b.is === "figures" && b.items.length) return { what: b.items[0].label, value: b.items[0].value };
    if (b.is === "bars" && b.items.length) return { what: b.items[0].label, value: valueText(b.items[0].v.reduce((a, x) => a + x, 0), b) };
    if (b.is === "table" && b.rows.length) {
      const [r, name] = [b.rows[0], b.cols.findIndex((k) => k.f === "node" || k.f === "text")];
      const of = b.cols.findIndex((k, i) => i !== name && (k.bar || k.best) && cellText(c, r.v[i] ?? null, k));
      if (name >= 0 && of >= 0) return { what: cellText(c, r.v[name], b.cols[name]), value: `${cellText(c, r.v[of], b.cols[of])}${r.least?.[of] ? "+" : ""} ${b.cols[of].label.toLowerCase()}` };
    }
  }
  return null;
}
