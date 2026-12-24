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
} as const;
export type Pipe = keyof typeof PIPES | { head: number };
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
const PIPE_WORDS: Record<string, keyof typeof PIPES> = { table: "table", records: "table", window: "table", chart: "chart", graph: "chart", plot: "chart", text: "text", print: "text", csv: "csv", save: "csv", copy: "copy", count: "count", wc: "count", pin: "pin", isolate: "isolate", alone: "isolate", full: "full" };
/** Takes a typed line apart. */
export function steps(input: string): Step[] {
  return cut(input, ";").filter(Boolean).slice(0, 12).map((part) => {
    const [line, ...rest] = cut(part, "|");
    const pipes: Pipe[] = [];
    for (const w of rest) {
      const head = /^(?:head|top|first)\s+(\d{1,3})$/i.exec(w);
      const p = w.toLowerCase();
      if (head) pipes.push({ head: Math.max(1, Number(head[1])) });
      else if (Object.hasOwn(PIPE_WORDS, p)) pipes.push(PIPE_WORDS[p]);
      else return { line, pipes, bad: w || "nothing" };
    }
    return { line, pipes };
  });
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
  ["page finances", "Goes to a page of the application"],
  ["look light, accent cyan", "Changes the look"],
  ["find ver", "Everything whose name holds these letters"],
  ["man standings", "What a word does"],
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
    return put([...Object.entries(PIPES), ["head 5", "The first five rows only"] as const].filter(([k]) => k.startsWith(w)).map(([k, note]) => ({ line: `${head} | ${k}`, note })));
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
  const names = def ? complete(c, own.slice(def.w.length).trimStart(), 6).map((l) => `${def.w} ${l}`) : complete(c, own, 6);
  const kind = new Map(c.nodes.map((n) => [n.n, KIND_LABEL[n.k][0]]));
  for (const l of names) { const w = plain(l).split(" ").at(-1)!; out.push({ line: l, note: kind.get(l) ?? (MEASURES.some((m) => m.words.some((x) => x === w || x === plain(l))) ? "Measure" : c.sets.some((s) => s.id === l) ? "Kind of record" : def ? def.s.label : "Question") }); }
  return put(out);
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
