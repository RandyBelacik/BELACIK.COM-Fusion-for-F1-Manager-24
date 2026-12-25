import { APP_NAV, DATA_NAV } from "@/components/layout/nav";
import { ACCENTS, LOOKS, type Accent, type Look } from "../appearance";
import { complete, MEASURES, plain, suggest } from "./ask";
import { command, COMMANDS, commandWords } from "./commands";
import type { Core } from "./model";
import { DESKS, readScreen, SCREENS, screenWords } from "./screens";
import { KIND_LABEL } from "./types";
import { WAYS, type Way } from "./windows";

/**
 * The grammar of the terminal around a single question: `a ; b` runs one after the other, `a | table` hands on what the
 * line gave. Quotes keep both signs as text. Everything is read by rules; what is not understood is said.
 */
export const PIPES = {
  table: "The records behind it, in a window",
  chart: "The values as a chart, in a window",
  text: "Printed in the terminal",
  csv: "Saved as a CSV file",
  copy: "Copied as text",
  count: "How many records it rests on",
  pin: "Put on the board",
  isolate: "Only this is drawn",
  full: "The window fills the area",
  bars: "Printed as bars",
  spark: "Every column as a line of signs",
  sum: "All values added up",
  average: "Their mean",
  median: "The one in the middle",
  highest: "The highest value, and whose it is",
  lowest: "The lowest value, and whose it is",
  reverse: "The other way round",
} as const;
export type Pipe = keyof typeof PIPES | { head: number } | { last: number } | Sort | Where;
type Sort = { sort: string; down: boolean };
type Where = { where: string; sign: Sign; than: string };
type Sign = ">" | "<" | ">=" | "<=" | "=" | "!=" | "has";
export type Step = { line: string; pipes: Pipe[]; /** A word after a pipe that is none. */ bad?: string };

const cut = (s: string, sign: string): string[] => {
  const out = [""];
  let quoted = false;
  for (const ch of s) {
    if (ch === '"') quoted = !quoted;
    if (ch === sign && !quoted) out.push("");
    else out[out.length - 1] += ch;
  }
  return out.map((x) => x.trim());
};
const PIPE_WORDS: Record<string, keyof typeof PIPES> = { table: "table", records: "table", window: "table", chart: "chart", graph: "chart", plot: "chart", text: "text", print: "text", csv: "csv", save: "csv", copy: "copy", count: "count", wc: "count", pin: "pin", isolate: "isolate", alone: "isolate", full: "full", bars: "bars", bar: "bars", spark: "spark", sum: "sum", total: "sum", average: "average", mean: "average", avg: "average", median: "median", highest: "highest", max: "highest", lowest: "lowest", min: "lowest", reverse: "reverse", flip: "reverse" };
/** Takes a typed line apart. */
export function steps(input: string): Step[] {
  return cut(input, ";").filter(Boolean).slice(0, 12).map((part) => {
    const [line, ...rest] = cut(part, "|");
    const pipes: Pipe[] = [];
    for (const w of rest) {
      const head = /^(?:head|top|first)\s+(\d{1,3})$/i.exec(w);
      const p = w.toLowerCase();
      const last = /^(?:last|tail|bottom)\s+(\d{1,3})$/i.exec(w);
      const sort = /^(?:sort|order)(?:\s+by)?\s+(.+?)(?:\s+(up|down|asc|desc|ascending|descending))?$/i.exec(w);
      const where = /^(?:where|only|with)\s+(.+?)\s*(>=|<=|!=|>|<|=|\bhas\b)\s*(.+)$/i.exec(w);
      if (head) pipes.push({ head: Math.max(1, Number(head[1])) });
      else if (last) pipes.push({ last: Math.max(1, Number(last[1])) });
      else if (where) pipes.push({ where: where[1].toLowerCase(), sign: where[2].toLowerCase() as Sign, than: where[3].replace(/^"|"$/g, "") });
      else if (sort) pipes.push({ sort: sort[1].toLowerCase(), down: !/^(up|asc)/i.test(sort[2] ?? "down") });
      else if (Object.hasOwn(PIPE_WORDS, p)) pipes.push(PIPE_WORDS[p]);
      else return { line, pipes, bad: w || "nothing" };
    }
    return { line, pipes };
  });
}

/** Rows and columns as a line of the terminal hands them on. */
export type Grid = { head: string[]; rows: (string | number | boolean | null)[][]; /** How a number of a column is written, where it has a unit. */ form?: (k: number, v: number) => string | null };
/** What the last pipe left, for a drawing. The same stands in the text. */
export type Draw =
  | { is: "bars"; label: string; rows: { name: string; v: number; text: string }[]; more: number }
  | { is: "figure"; label: string; value: string; who?: string; note: string }
  | { is: "sparks"; rows: { name: string; v: (number | null)[]; low: string; high: string }[] };
/** A pipe as it was typed. */
export const pipeText = (p: Pipe): string => (typeof p === "string" ? p : "head" in p ? `head ${p.head}` : "last" in p ? `last ${p.last}` : "sort" in p ? `sort ${p.sort} ${p.down ? "down" : "up"}` : `where ${p.where} ${p.sign} ${p.than}`);
const WORKS = new Set(["bars", "spark", "sum", "average", "median", "highest", "lowest", "reverse"]);
/** Whether a pipe works on rows, so that the line prints what is left of them. */
export const isWork = (p: Pipe) => typeof p === "object" ? !("head" in p) : WORKS.has(p);
const num = (v: string | number | boolean | null): number | null => { if (typeof v === "number") return v; if (typeof v !== "string") return null; const m = /^[^\d−-]{0,3}([−-]?[\d,]*\.?\d+)\s*(%|k|m|bn)?\b/i.exec(v.trim()); return m ? Number(m[1].replace("−", "-").replaceAll(",", "")) * ({ k: 1e3, m: 1e6, bn: 1e9 }[(m[2] ?? "").toLowerCase()] ?? 1) : null; };
const show = (n: number) => (Math.round(n * 1000) / 1000).toLocaleString("en-GB");
const TICKS = "▁▂▃▄▅▆▇█";
/**
 * Works on the rows of an answer, one pipe after the other: sorts, filters, cuts, and at the end adds up or draws. A cell without a value
 * is never counted as zero: it stands last when sorted, meets no condition, and is left out of a sum, which says how many it rests on.
 */
export function work(grid: Grid, pipes: Pipe[]): { grid: Grid; text?: string; draw?: Draw; bad?: string } {
  const { head, form } = grid;
  const said = (k: number, v: number) => form?.(k, v) ?? show(v);
  let { rows } = grid;
  const find = (name: string) => { const q = name.trim(); const l = head.map((h) => h.toLowerCase()); const i = [l.indexOf(q), l.findIndex((h) => h.startsWith(q)), l.findIndex((h) => h.includes(q))].find((x) => x >= 0) ?? -1; return i >= 0 ? i : /^(name|label)$/.test(q) ? 0 : /^(value|figure)$/.test(q) ? head.findLastIndex((_, k) => rows.some((r) => num(r[k]) != null)) : -1; };
  const none = (name: string) => ({ grid: { head, rows }, bad: `There is no column "${name}". These are there: ${head.filter(Boolean).join(", ").toLowerCase()}.` });
  /** The column a figure is taken from: that of the last sort or condition, else the last one with numbers. */
  let on = -1;
  const column = () => (on >= 0 && rows.some((r) => typeof r[on] === "number" || num(r[on]) != null) ? on : head.findLastIndex((_, k) => k > 0 && rows.some((r) => num(r[k]) != null)));
  let text: string | undefined;
  let draw: Draw | undefined;
  for (const p of pipes) {
    if (typeof p === "object") {
      if ("head" in p) rows = rows.slice(0, p.head);
      else if ("last" in p) rows = rows.slice(-p.last);
      else if ("sort" in p) {
        const k = find(p.sort);
        if (k < 0) return none(p.sort);
        on = k;
        const numbers = rows.some((r) => typeof r[k] === "number") || rows.filter((r) => num(r[k]) != null).length > rows.length / 2;
        rows = [...rows].sort((a, b) => {
          const [x, y] = numbers ? [num(a[k]), num(b[k])] : [a[k], b[k]];
          if (x == null || y == null) return x == null && y == null ? 0 : x == null ? 1 : -1;
          return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * (p.down === numbers ? -1 : 1);
        });
      } else {
        const k = find(p.where);
        if (k < 0) return none(p.where);
        const than = num(p.than);
        const word = p.than.toLowerCase();
        if (than != null && k > 0) on = k;
        rows = rows.filter((r) => {
          if (r[k] == null) return false;
          if (p.sign === "has") return String(r[k]).toLowerCase().includes(word);
          const v = num(r[k]);
          if (p.sign === "=" || p.sign === "!=") return (than != null && v != null ? v === than : String(r[k]).toLowerCase() === word) === (p.sign === "=");
          return v != null && than != null && (p.sign === ">" ? v > than : p.sign === "<" ? v < than : p.sign === ">=" ? v >= than : v <= than);
        });
      }
      continue;
    }
    if (!WORKS.has(p)) continue;
    if (p === "reverse") { rows = [...rows].reverse(); continue; }
    if (p === "spark") {
      const drawn: Extract<Draw, { is: "sparks" }>["rows"] = [];
      const l = head.flatMap((h, k) => { const v = rows.map((r) => num(r[k])); const own = v.filter((x) => x != null); if (!k || own.length < 2) return []; const [lo, hi] = [Math.min(...own), Math.max(...own)]; drawn.push({ name: h, v, low: said(k, lo), high: said(k, hi) }); return [`${h.slice(0, 22).padEnd(22)}  ${v.map((x) => (x == null ? "·" : TICKS[hi === lo ? 3 : Math.round(((x - lo) / (hi - lo)) * 7)])).join("")}  ${said(k, lo)} to ${said(k, hi)}`]; });
      text = l.join("\n") || "No column holds two numbers.";
      draw = drawn.length ? { is: "sparks", rows: drawn } : undefined;
      continue;
    }
    const k = column();
    const own = rows.flatMap((r) => { const v = k < 0 ? null : num(r[k]); return v == null ? [] : [{ v, name: String(r[0] ?? "") }]; });
    if (!own.length) return { grid: { head, rows }, bad: "No column of numbers is left to work on." };
    if (p === "bars") {
      const top = Math.max(...own.map((x) => Math.abs(x.v)), 1e-9);
      const wide = Math.min(26, Math.max(...own.map((x) => x.name.length)));
      text = [head[k], ...own.slice(0, 40).map((x) => `${x.name.slice(0, wide).padEnd(wide)}  ${"█".repeat(Math.round((Math.abs(x.v) / top) * 28)).padEnd(28)}  ${said(k, x.v)}`), ...(own.length > 40 ? [`… ${own.length - 40} more`] : [])].join("\n");
      draw = { is: "bars", label: head[k] || "Value", rows: own.slice(0, 40).map((x) => ({ ...x, text: said(k, x.v) })), more: Math.max(0, own.length - 40) };
      continue;
    }
    const sorted = own.map((x) => x.v).sort((a, b) => a - b);
    const m = sorted.length / 2;
    const best = own.reduce((a, b) => (p === "highest" ? b.v > a.v : b.v < a.v) ? b : a);
    const value = p === "sum" ? sorted.reduce((a, b) => a + b, 0) : p === "average" ? sorted.reduce((a, b) => a + b, 0) / sorted.length : p === "median" ? (sorted[Math.ceil(m) - 1] + sorted[Math.floor(m)]) / 2 : best.v;
    draw = { is: "figure", label: `${head[k] || "Value"}, ${{ sum: "all added up", average: "average", median: "median", highest: "highest", lowest: "lowest" }[p as "sum"]}`, value: said(k, value), ...(p === "highest" || p === "lowest" ? { who: best.name } : {}), note: `${own.length} ${own.length === 1 ? "value" : "values"}${own.length < rows.length ? `, ${rows.length - own.length} without one` : ""}` };
    text = `${head[k] || "Value"}, ${{ sum: "sum", average: "average", median: "median", highest: "highest", lowest: "lowest" }[p as "sum"]}: ${said(k, value)}${p === "highest" || p === "lowest" ? `, ${best.name}` : ""} (${own.length} ${own.length === 1 ? "value" : "values"}${own.length < rows.length ? `, ${rows.length - own.length} without one` : ""})`;
  }
  return { grid: { head, rows, form }, text, draw };
}

/** What the terminal does beside asking and showing. */
export type Shell =
  | { do: "arrange"; way?: Way }
  | { do: "close"; what: "front" | "all" | string }
  | { do: "desk" | "keep" | "forget"; name: string }
  | { do: "macro"; name: string; line: string }
  | { do: "unmacro"; name: string }
  | { do: "man"; word: string }
  | { do: "page"; href: string; label: string }
  | { do: "look"; look?: Look; accent?: Accent }
  | { do: "find"; text: string }
  | { do: Plain };
type Plain = "reopen" | "down" | "up" | "fill" | "next" | "previous" | "windows" | "screens" | "history" | "macros" | "status" | "wipe" | "terminal" | "link" | "menu";

const WORDS: [Plain, string[], string][] = [
  ["windows", ["windows", "ls"], "Lists the open windows"],
  ["screens", ["screens", "what can you show"], "Lists every window there is"],
  ["menu", ["menu"], "Opens the menu of the windows"],
  ["down", ["core", "show the core", "desktop"], "Puts every window down, so that the Core is free"],
  ["up", ["windows up", "back up"], "Brings the windows back"],
  ["fill", ["maximise", "maximize", "restore"], "The front window fills the area, or goes back"],
  ["next", ["next"], "The next window to the front"],
  ["previous", ["previous", "prev"], "The one before to the front"],
  ["reopen", ["reopen", "undo close"], "Opens the window that was closed last"],
  ["link", ["link", "share"], "Copies a link that opens the same windows"],
  ["terminal", ["terminal", "exit", "quit"], "Opens or closes the terminal"],
  ["wipe", ["cls", "wipe"], "Empties the terminal"],
  ["history", ["lines", "log"], "The lines typed before"],
  ["macros", ["macros"], "The lines kept under a name"],
  ["status", ["status", "whoami", "uname"], "The career and its records in numbers"],
];
const PAGES = [...APP_NAV, DATA_NAV].flatMap((g) => g.children);
const NAME = /^[\p{L}\d][\p{L}\d _-]{0,30}$/u;

export function shell(line: string): Shell | null {
  const q = line.trim().replace(/\s+/g, " ");
  const low = q.toLowerCase();
  for (const [id, words] of WORDS) if (words.includes(low)) return { do: id };
  let m = /^(?:tile|arrange)(?:\s+(.+))?$/.exec(low);
  if (m) { const way = m[1] && WAYS.find(([id, l]) => id === m![1] || l.toLowerCase() === m![1])?.[0]; return m[1] && !way ? null : { do: "arrange", ...(way ? { way } : {}) }; }
  m = /^close(?:\s+(?:the\s+)?(.+))?$/.exec(low);
  if (m) return { do: "close", what: !m[1] || /^(this|window|front)$/.test(m[1]) ? "front" : /^(all|everything|every window|all windows)$/.test(m[1]) ? "all" : m[1] };
  m = /^(?:desk|layout|workspace)\s+(.+)$/.exec(low);
  if (m) return { do: "desk", name: m[1] };
  const preset = DESKS.find((d) => d.id === low);
  if (preset) return { do: "desk", name: preset.id };
  m = /^(?:keep|save)\s+(?:(?:the\s+)?(?:windows|desk|layout|workspace)\s+)?as\s+(.+)$/i.exec(q);
  if (m && NAME.test(m[1])) return { do: "keep", name: m[1] };
  m = /^forget\s+(.+)$/i.exec(q);
  if (m) return { do: "forget", name: m[1] };
  m = /^(?:let|macro|alias)\s+([\w-]{1,24})\s*=\s*(.+)$/i.exec(q);
  if (m) return { do: "macro", name: m[1].toLowerCase(), line: m[2] };
  m = /^(?:unlet|unalias|drop)\s+([\w-]{1,24})$/i.exec(q);
  if (m) return { do: "unmacro", name: m[1].toLowerCase() };
  m = /^(?:man|help|how)\s+(.+)$/.exec(low);
  if (m) return { do: "man", word: m[1] };
  m = /^(?:page|cd|goto)\s+(.+)$/.exec(low);
  if (m) { const w = m[1].replace(/^\//, ""); const p = PAGES.find((x) => x.label.toLowerCase() === w || x.href.slice(1) === w) ?? PAGES.find((x) => x.label.toLowerCase().startsWith(w) || x.href.split("/").at(-1) === w) ?? PAGES.find((x) => x.label.toLowerCase().includes(w)); return p ? { do: "page", href: p.href, label: p.label } : null; }
  m = /^(?:look|theme)\s+(\w+)$/.exec(low);
  if (m && LOOKS.includes(m[1] as Look)) return { do: "look", look: m[1] as Look };
  m = /^accent\s+(\w+)$/.exec(low);
  if (m && ACCENTS.some((a) => a.id === m![1])) return { do: "look", accent: m[1] as Accent };
  m = /^find\s+(.{2,40})$/.exec(q);
  if (m) return { do: "find", text: m[1] };
  return null;
}

/** Everything the terminal can do, for the manual: the line, and what it does. */
export const SHELL: [string, string][] = [
  ["standings 2026 teams", "A window: its name, then names, a year, a choice or a tab in any order"],
  ["chart wins by driver", "Any question as a chart; table shows its records"],
  ["scatter salary vs points", "Two measures against each other"],
  ["race control", `Several windows for one job: ${DESKS.map((d) => d.id).join(", ")}`],
  ["tile, tile main, tile columns", "Arranges the windows"],
  ["close, close all, reopen", "Closes the front window, every one, or brings one back"],
  ["core, windows up", "Puts the windows down, and back"],
  ["keep as monday", "Keeps the open windows under a name; desk monday opens them, forget monday drops them"],
  ["let rivals = compare …", "Keeps a line under a name; the name runs it, drop rivals forgets it"],
  ["a ; b", "Runs one line after the other"],
  ["most wins | chart", `Hands on what a line gave: ${Object.keys(PIPES).join(", ")}, head 5`],
  ["standings | sort wins | head 5", "Works on the rows: sort by a column, where wins > 3, last 5, reverse"],
  ["results of 2026 | where grid > 10 | average", "Adds up what is left: sum, average, median, highest, lowest, bars, spark"],
  ["!!, !stand", "The last line again, or the last one that began so"],
  ["page finances", "Goes to a page of the application"],
  ["look light, accent cyan", "Changes the look"],
  ["find ver", "Everything whose name holds these letters"],
  ["man standings", "What a word does"],
  ["secrets", "Lines this list does not name, and which of them you have found"],
  ["windows, screens, macros, lines, status, cls", "Lists, numbers, an empty terminal"],
];

export type Hint = { line: string; note: string };
/** How a line can go on, with a word on what each does. Names and measures come from the career itself. */
export function hints(c: Core, input: string, macros: Record<string, string>, kept: string[], max = 9): Hint[] {
  const parts = cut(input, ";");
  const own = parts.at(-1)!;
  const before = input.slice(0, input.length - own.length).trimEnd() === input.trimEnd() ? input : input.slice(0, input.lastIndexOf(own));
  const piped = cut(own, "|");
  const put = (l: Hint[]) => l.filter((h) => h.line.trim().toLowerCase() !== own.trim().toLowerCase()).filter((h, i, a) => a.findIndex((x) => x.line === h.line) === i).slice(0, max).map((h) => ({ ...h, line: before + h.line }));
  if (piped.length > 1) {
    const w = piped.at(-1)!.toLowerCase();
    const head = own.slice(0, own.lastIndexOf("|")).trimEnd();
    return put([...Object.entries(PIPES), ["head 5", "The first five rows only"] as const, ["last 5", "The last five rows only"] as const, ["sort points", "By a column, the highest first; up turns it round"] as const, ["where wins > 3", "Only rows that meet a condition; also <, =, != and has"] as const].filter(([k]) => k.startsWith(w)).map(([k, note]) => ({ line: `${head} | ${k}`, note })));
  }
  const q = plain(own);
  if (!q) return [];
  const out: Hint[] = [];
  for (const [k, v] of Object.entries(macros)) if (k.startsWith(q)) out.push({ line: k, note: v });
  const said = new Map(COMMANDS.flatMap(([l, note]) => l.split(", ").map((w) => [w, note] as const)));
  const first = own.trimStart().split(/\s+/).length === 1;
  // A screen that was named already goes on with its own words.
  const def = SCREENS.flatMap((s) => s.words.map((w) => ({ s, w }))).filter(({ s, w }) => s.has(c) && q.startsWith(`${w} `)).sort((a, b) => b.w.length - a.w.length)[0];
  if (def && !def.s.free) {
    const words = own.trimEnd().split(/\s+/);
    const last = /\s$/.test(own) ? "" : plain(words.at(-1)!);
    const head = last ? own.slice(0, own.length - words.at(-1)!.length) : own;
    if (last) {
      const all = [...Object.keys(def.s.words2 ?? {}), ...def.s.views.map(([, l]) => l.toLowerCase()), ...c.nodes.filter((n) => n.k === "season").map((n) => n.a?.[0] ?? n.n)];
      for (const w of all) if (w.startsWith(last) && w !== last) out.push({ line: head + w, note: def.s.label });
    }
  }
  for (const w of screenWords(c, own)) { const d = SCREENS.find((s) => s.words[0] === w)!; out.push({ line: w, note: d.about }); }
  for (const d of DESKS) if (d.id.startsWith(q)) out.push({ line: d.id, note: d.about });
  for (const k of kept) if (first && k.toLowerCase().startsWith(q)) out.push({ line: `desk ${k}`, note: "Your own set of windows" });
  for (const w of commandWords(c, own)) out.push({ line: w, note: said.get(w) ?? "Command" });
  if (q.length > 1) {
    for (const [, words, note] of WORDS) for (const w of words.slice(0, 1)) if (w.startsWith(q)) out.push({ line: w, note });
    for (const [w, note] of [["tile", "Arranges the windows"], ["close all", "Closes every window"], ...PAGES.map((p) => [`page ${p.label.toLowerCase()}`, p.description ?? "Page"]), ...LOOKS.map((l) => [`look ${l}`, "Changes the look"]), ...ACCENTS.map((a) => [`accent ${a.id}`, "Changes the accent"])]) if (w.startsWith(q) && (q.length > 3 || !w.includes(" "))) out.push({ line: w, note });
  }
  const kinds = def?.s.takes?.kinds;
  if (def && !def.s.free) {
    // Only names the window can be about.
    const last = own.split(/\s+/).at(-1)!;
    if (kinds && plain(last).length > 1) for (const i of suggest(c, last, 12)) if (kinds.includes(c.nodes[i].k)) out.push({ line: own.slice(0, own.length - last.length) + c.nodes[i].n, note: KIND_LABEL[c.nodes[i].k][0] });
    return put(out);
  }
  const by = /^(.+\sby\s+)([a-z]*)$/i.exec(own);
  if (by) { for (const [w, note] of [["driver", "One value for each driver"], ["team", "One value for each constructor"], ["race", "One value for each race"], ["season", "One value for each season"], ["circuit", "One value for each circuit"]]) if (w.startsWith(by[2].toLowerCase())) out.push({ line: by[1] + w, note }); if (out.length) return put(out); }
  // The other side of a comparison is a thing, not a measure.
  const other = /^(.+\s(?:vs|versus)\s+|.+\s>\s+)(\S.*)$/i.exec(own);
  if (other) { const one = suggest(c, other[1].replace(/\s+(?:vs|versus|>)\s+$/i, ""), 1)[0]; const like = one == null ? null : c.nodes[one].k; for (const i of suggest(c, other[2], 30)) if (["driver", "team", "season", "circuit"].includes(c.nodes[i].k) && i !== one && (like == null || other[1].includes(">") || c.nodes[i].k === like)) out.push({ line: other[1] + c.nodes[i].n, note: KIND_LABEL[c.nodes[i].k][0] }); if (out.length) return put(out); }
  const names = def ? complete(c, own.slice(def.w.length).trimStart(), 6).map((l) => `${def.w} ${l}`) : complete(c, own, 6);
  const kind = new Map(c.nodes.map((n) => [n.n, KIND_LABEL[n.k][0]]));
  for (const l of names) { const w = plain(l).split(" ").at(-1)!; out.push({ line: l, note: kind.get(l) ?? (MEASURES.some((m) => m.words.some((x) => x === w || x === plain(l))) ? "Measure" : c.sets.some((s) => s.id === l) ? "Kind of record" : def ? def.s.label : "Question") }); }
  return put(out);
}

const ROW_WORDS = ["head", "top", "first", "last", "tail", "bottom", "sort", "order", "where", "only", "with"];
/** What a part of a line is, so that the terminal can colour it. */
export type Ink = "window" | "order" | "measure" | "name" | "number" | "pipe" | "sign" | "text" | "plain" | "bad";
const NAMES = new WeakMap<Core, { names: Set<string>; words: Set<string>; measures: Set<string>; windows: Set<string>; orders: Set<string> }>();
const lexicon = (c: Core) => {
  let l = NAMES.get(c);
  if (l) return l;
  const names = new Set<string>();
  for (const n of c.nodes) if (["driver", "team", "circuit", "race", "staff"].includes(n.k)) for (const t of [n.n, ...(n.a ?? [])]) { const p = plain(t); if (p.length > 1 && !/^\d+$/.test(p)) names.add(p); if (n.k === "driver") names.add(p.split(" ").at(-1)!); }
  const lines = (x: [string, string][]) => x.flatMap(([a]) => a.split(", ").map((w) => plain(w)));
  l = { names, words: new Set(c.sets.flatMap((s) => [s.id, ...s.fields.map((f) => f.k)]).map((x) => x.toLowerCase())), measures: new Set(MEASURES.flatMap((m) => m.words.map(plain))), windows: new Set(SCREENS.flatMap((s) => s.words.map(plain))), orders: new Set([...WORDS.flatMap(([, w]) => w), ...lines(COMMANDS), ...DESKS.map((d) => d.id), "man", "help", "tile", "close", "close all", "desk", "keep as", "forget", "let", "drop", "page", "look", "accent", "find", "secrets"]) };
  NAMES.set(c, l);
  return l;
};
/** Takes a line apart into coloured pieces. Put together again they are the line, sign for sign. */
export function inked(c: Core, line: string): { t: string; is: Ink }[] {
  const l = lexicon(c);
  const out: { t: string; is: Ink }[] = [];
  let piped = false;
  let begins = true;
  for (const part of line.match(/"[^"]*"?|[|;]|[^|;"]+/g) ?? []) {
    if (part === "|" || part === ";") { out.push({ t: part, is: "sign" }); piped = part === "|"; begins = true; continue; }
    if (part.startsWith('"')) { out.push({ t: part, is: "text" }); begins = false; continue; }
    // Words, signs of comparison and what stands between them.
    const bits = part.match(/\s+|[<>=!~]+|[^\s<>=!~]+/g) ?? [];
    for (let i = 0; i < bits.length; ) {
      if (/^\s+$/.test(bits[i])) { out.push({ t: bits[i++], is: "plain" }); continue; }
      if (/^[<>=!~]+$/.test(bits[i])) { out.push({ t: bits[i++], is: "sign" }); continue; }
      if (begins && piped) {
        const w = bits[i].toLowerCase();
        out.push({ t: bits[i++], is: [...Object.keys(PIPE_WORDS), ...ROW_WORDS].some((x) => x === w || (i === bits.length && x.startsWith(w))) ? "pipe" : "bad" });
        begins = false;
        continue;
      }
      let took = 0;
      for (let n = Math.min(9, bits.length - i); n > 0 && !took; n -= 1) {
        if (/^\s+$/.test(bits[i + n - 1])) continue;
        const w = plain(bits.slice(i, i + n).join(""));
        const is: Ink | null = !w ? null : !piped && begins && l.windows.has(w) ? "window" : !piped && begins && l.orders.has(w) ? "order" : l.names.has(w) ? "name" : l.measures.has(w) || l.words.has(w) ? "measure" : n === 1 && /^[\d.,]+(%|s|k|m)?$/.test(w) ? "number" : null;
        if (is) { out.push({ t: bits.slice(i, i + n).join(""), is }); took = n; }
      }
      if (!took) { out.push({ t: bits[i], is: "plain" }); took = 1; }
      i += took;
      begins = false;
    }
  }
  return out;
}

/** What can be done next with a line that gave an answer. `head`: the columns of what it printed. */
export function onward(c: Core, line: string, head: string[] = []): Hint[] {
  const [first] = cut(line, ";").slice(-1);
  const [base, ...pipes] = cut(first, "|");
  if (!base || shell(base) || command(c, base)) return [];
  const window = readScreen(c, base);
  const done = pipes.join(" ").toLowerCase();
  // A figure or a drawing ends a line: what goes on from there goes on from the rows.
  const rows = pipes.filter((p) => /^(sort|where|head|last|reverse|order|only)/i.test(p));
  const on = [base, ...rows].join(" | ");
  const sorts = head.slice(2).filter((h) => /^[A-Za-z][A-Za-z ]+$/.test(h) && !/^(constructor|team|driver|last race|nationality)$/i.test(h)).slice(0, 2).map((h) => [`sort ${h.toLowerCase()}`, `By ${h.toLowerCase()}, the highest first`] as const);
  const all: (readonly [string, string])[] = [...(window ? [["head 10", "Printed here, the first ten rows"] as const] : [["chart", PIPES.chart] as const]), ...sorts, ["bars", PIPES.bars], ["average", PIPES.average], ["highest", PIPES.highest], ["csv", PIPES.csv], ["pin", PIPES.pin]];
  return all.filter(([p]) => !done.includes(p.split(" ")[0]) || p.startsWith("sort ") && !done.includes(p)).slice(0, 6).map(([p, note]) => ({ line: `${p.startsWith("sort ") ? [base, ...rows.filter((r) => !/^(sort|order)/i.test(r))].join(" | ") : on} | ${p}`, note }));
}

/** What a word does, in a few lines. Null: nothing is known about it. */
export function man(c: Core, word: string): string | null {
  const q = plain(word);
  const d = SCREENS.find((s) => s.id === q || s.words.includes(q));
  if (d) {
    const spec = readScreen(c, d.words[0]);
    return [
      `${d.label}: ${d.about}`,
      ``,
      `Words   ${d.words.join(", ")}`,
      `Tabs    ${d.views.map(([, l]) => l.toLowerCase()).join(", ")}`,
      ...(d.season ? ["Year    any season that was run"] : []),
      ...(d.takes ? [`Names   ${d.takes.kinds.map((k) => ({ team: "constructor" } as Record<string, string>)[k] ?? k).join(" or ")}${d.takes.max > 1 ? `, up to ${d.takes.max}` : ""}`] : []),
      ...(d.words2 ? [`Choices ${Object.keys(d.words2).slice(0, 24).join(", ")}`] : []),
      ...(spec || d.free ? [] : ["This career holds nothing for it."]),
    ].join("\n");
  }
  if (Object.hasOwn(PIPE_WORDS, q)) return `| ${q}: ${PIPES[PIPE_WORDS[q]]}`;
  const w = WORDS.find(([, l]) => l.includes(q));
  if (w) return `${w[1].join(", ")}: ${w[2]}`;
  const cmd = [...SHELL, ...COMMANDS].find(([l]) => l.split(", ").some((x) => x === q || x.split(" ")[0] === q));
  if (cmd) return `${cmd[0]}: ${cmd[1]}`;
  const m = MEASURES.find((x) => x.words.includes(q) && c.set(x.set));
  if (m) return `${m.label}: a measure. Ask for it with a name, a year or a circuit beside it, or group it with by team, by race or by season. Words: ${m.words.join(", ")}. Records: ${m.set}.`;
  const s = c.sets.find((x) => x.id === q);
  if (s) return [`${s.label}: ${s.rows.length.toLocaleString("en-GB")} records`, "", ...s.links.map((k) => `${k.padEnd(18)} link`), ...s.fields.map((f) => `${f.k.padEnd(18)} ${f.label}`)].join("\n");
  return null;
}
/** Whether a line does something other than ask or open a window. */
export const isOrder = (c: Core, line: string) => !!command(c, line) || !!shell(line);
