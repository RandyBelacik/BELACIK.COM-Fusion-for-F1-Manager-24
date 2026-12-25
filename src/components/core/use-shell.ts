"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance } from "@/lib/appearance";
import { ask, plain, type Answer } from "@/lib/core/ask";
import { command, COMMANDS, type Command } from "@/lib/core/commands";
import { fmtCell, recordsUnder, type Core } from "@/lib/core/model";
import { available, DESKS, readScreen, sayScreen, screenOf, whyNone, type Spec } from "@/lib/core/screens";
import { blockTable, cellText, formOf, rowsText, screenText } from "@/lib/core/screens/text";
import { FAMILY_LABEL, KIND_LABEL } from "@/lib/core/types";
import { meant } from "@/lib/core/meant";
import { secret, secretList, SECRET_IDS } from "@/lib/core/secrets";
import { sense } from "@/lib/core/sense";
import { man, shell, SHELL, isWork, pipeText, steps, work, PIPES, type Pipe, type Shell } from "@/lib/core/shell";
import { arrange, closeAll, closeWindow, cycle, fill, front, keep, lowerAll, NO_WINDOWS, openWindow, parseKept, parseWindows, raiseAll, recall, reopen, type Kept, type Windows } from "@/lib/core/windows";
import { useStored } from "@/lib/use-stored";
import { copyText, exportCsv, screenTitle } from "./windows";
import type { Log } from "./terminal";

const NONE: string[] = [];
const NO_MACROS: Record<string, string> = {};
const NO_KEPT: Kept[] = [];
const parseLines = (raw: unknown, fallback: string[]) => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string").slice(-200) : fallback);
const parseFound = (raw: unknown, fallback: string[]) => (Array.isArray(raw) ? SECRET_IDS.filter((s) => raw.includes(s)) : fallback);
const parseMacros = (raw: unknown, fallback: Record<string, string>) => (raw && typeof raw === "object" && !Array.isArray(raw) ? Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => /^[\w-]{1,24}$/.test(e[0]) && typeof e[1] === "string").slice(0, 60)) : fallback);
const DONE: Partial<Record<Command["do"], string>> = {
  clear: "Let go of everything.", drift: "On to something you have not opened.", replay: "The career runs.", grow: "Builds the Core again.", show: "The show begins.", board: "The board is open.", picture: "", record: "", alone: "Only what is chosen, or everything again.", full: "", manual: "The manual is open.", tune: "The controls of the picture are open.", colour: "Coloured.", axes: "The space has new axes.", range: "Only this part of the career.", style: "Another picture.", follow: "", sound: "Heard, or silent again.", ambient: "The shapes run by themselves.", frame: "Draw a frame around the points.", pin: "", table: "",
};
let count = 0;

/** The windows of a career, kept in this browser. */
export function useWindows(core: Core) {
  const [state, store] = useStored<Windows>(`core:windows:${core.career.id}`, NO_WINDOWS, parseWindows);
  const [kept, setKept] = useStored<Kept[]>("core:desks", NO_KEPT, parseKept);
  // Several changes can fall into one event; each has to see the one before.
  const now = useRef({ of: state, is: state });
  const set = useCallback((f: (d: Windows) => Windows) => {
    if (now.current.of !== state) now.current = { of: state, is: state };
    const next = f(now.current.is);
    if (next === now.current.is) return;
    now.current.is = next;
    store(next);
  }, [state, store]);
  return { state, set, kept, setKept };
}
export type Desk = ReturnType<typeof useWindows>;

export type ShellActs = {
  core: Core;
  desk: Desk;
  /** The day the picture stands at. */
  until: number;
  act: (c: Command) => void;
  openScreen: (s: Spec, again?: boolean) => void;
  openNode: (i: number) => void;
  showAnswer: (a: Answer, line: string) => void;
  pin: (key: { node?: number; line?: string }) => void;
  isolate: () => void;
  say: (text: string) => void;
  menu: () => void;
  link: () => void;
};

/** Reads lines and carries them out. Every line leaves its answer in the terminal, whether that is open or not. */
export function useShell(x: ShellActs) {
  const { core, desk, until } = x;
  const router = useRouter();
  const [lines, setLines] = useStored<string[]>("core:lines", NONE, parseLines);
  const [macros, setMacros] = useStored("core:macros", NO_MACROS, parseMacros);
  const [look, setLook] = useStored(APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance);
  const [log, setLog] = useState<Log[]>([]);
  const [open, setOpen] = useState(false);
  const [found, setFound] = useStored("core:secrets", NONE, parseFound);

  const deskOf = (name: string): string => {
    const q = name.trim().toLowerCase();
    const own = desk.kept.find((k) => k.name.toLowerCase() === q);
    if (own) { desk.set((d) => recall(d, own)); return `${own.name}: ${own.list.length} windows.`; }
    const p = DESKS.find((d) => d.id === q || d.label.toLowerCase() === q);
    if (!p) return "";
    const specs = p.lines.flatMap((l) => readScreen(core, l) ?? []).filter((s) => screenOf(core, s, until));
    desk.set((d) => { const bare = arrange(closeAll(d), "grid"); const all = specs.reduce((a, s) => openWindow(a, s, true), bare); return { ...all, order: [...all.order].reverse() }; });
    return `${p.label}: ${p.about.toLowerCase()}.`;
  };

  type Out = Omit<Log, "id" | "line">;
  const no = (say: string, tries?: string[]): Out => ({ bad: true, say, tries, silent: true });
  const order = (s: Shell): Out => {
    const d = desk.state;
    switch (s.do) {
      case "arrange": desk.set((w) => arrange(w, s.way)); return { say: d.list.length ? "Arranged." : "No window is open." };
      case "close": {
        if (s.what === "all") { desk.set(closeAll); return { say: `${d.list.length} closed. reopen brings back the last.` }; }
        const w = s.what === "front" ? front(d) : d.list.find((k) => screenTitle(core, k.spec, until).toLowerCase().includes(s.what) || k.spec.id === s.what || sayScreen(core, k.spec) === s.what);
        if (!w) { if (s.what === "front") { x.act({ do: "clear" }); return { say: DONE.clear }; } return no(`No open window is called "${s.what}".`, ["windows"]); }
        desk.set((k) => closeWindow(k, w.id));
        return { say: `Closed: ${screenTitle(core, w.spec, until)}.` };
      }
      case "reopen": { const last = d.gone.at(-1); desk.set(reopen); return last ? { say: `Back: ${screenTitle(core, last, until)}.` } : no("Nothing was closed."); }
      case "down": desk.set(lowerAll); return { say: "The windows are down. windows up brings them back." };
      case "up": desk.set(raiseAll); return { say: `${d.list.length} windows.` };
      case "fill": { const w = front(d); if (!w) return no("No window is open."); desk.set((k) => fill(k, w.id)); return { say: d.full === w.id ? "Back to its size." : "Fills the area." }; }
      case "next": desk.set((k) => cycle(k)); return {};
      case "previous": desk.set((k) => cycle(k, true)); return {};
      case "desk": { const t = deskOf(s.name); return t ? { say: t } : no(`No set of windows is called "${s.name}".`, DESKS.map((k) => k.id)); }
      case "keep": if (!d.list.length) return no("No window is open."); desk.setKept([...desk.kept.filter((k) => k.name.toLowerCase() !== s.name.toLowerCase()), keep(d, s.name)]); return { say: `Kept. desk ${s.name.toLowerCase()} opens it.` };
      case "forget": { const rest = desk.kept.filter((k) => k.name.toLowerCase() !== s.name.toLowerCase()); if (rest.length === desk.kept.length) return no(`No set of windows is called "${s.name}".`); desk.setKept(rest); return { say: "Forgotten." }; }
      case "windows": return d.list.length ? { rows: d.list.map((w) => ({ label: screenTitle(core, w.spec, until), sub: w.low ? "down" : d.order.at(-1) === w.id ? "in front" : undefined, value: sayScreen(core, w.spec), line: sayScreen(core, w.spec) })) } : { say: "No window is open.", tries: ["standings", "race control", "screens"] };
      case "screens": return { rows: available(core).map((k) => ({ label: k.words[0], sub: k.about, line: k.id === "scatter" ? "scatter salary vs points" : k.id === "answer" ? "chart wins by driver" : k.id === "records" ? "records results" : k.words[0] })) };
      case "history": return lines.length ? { rows: lines.slice(-30).map((l) => ({ label: l, line: l })) } : { say: "Nothing yet." };
      case "macros": return Object.keys(macros).length ? { rows: Object.entries(macros).map(([k, l]) => ({ label: k, value: l, line: k })) } : { say: "None yet. let rivals = compare … keeps a line under a name." };
      case "macro": if (command(core, s.name) || shell(s.name) || readScreen(core, s.name)) return no(`"${s.name}" is a word of the console already.`); setMacros({ ...macros, [s.name]: s.line }); return { say: `${s.name} now runs: ${s.line}` };
      case "unmacro": { if (!Object.hasOwn(macros, s.name)) return no(`Nothing is kept under "${s.name}".`); setMacros(Object.fromEntries(Object.entries(macros).filter(([k]) => k !== s.name))); return { say: "Forgotten." }; }
      case "man": {
        if (/^(terminal|console|shell|all)$/.test(s.word)) return { rows: [...SHELL, ...COMMANDS].map(([l, t]) => ({ label: l, value: t })) };
        const t = man(core, s.word);
        return t ? { text: t } : no(`Nothing is known about "${s.word}".`, ["man standings", "man wins", "man terminal"]);
      }
      case "page": router.push(s.href); return { say: `Goes to ${s.label}.` };
      case "look": setLook({ ...look, ...(s.look ? { look: s.look } : {}), ...(s.accent ? { accent: s.accent } : {}) }); return { say: "Changed." };
      case "find": {
        const q = plain(s.text);
        const hit = core.nodes.flatMap((n, i) => (n.k !== "table" && plain(n.n).includes(q) ? [i] : []));
        return hit.length ? { say: `${hit.length.toLocaleString("en-GB")} ${hit.length === 1 ? "thing" : "things"}`, rows: hit.sort((a, b) => core.touching[b].length - core.touching[a].length).slice(0, 25).map((i) => ({ label: core.nodes[i].n, sub: KIND_LABEL[core.nodes[i].k][0].toLowerCase(), value: core.touching[i].length.toLocaleString("en-GB"), node: i })) } : no(`No name holds "${s.text}".`);
      }
      case "wipe": setTimeout(() => setLog([])); return {};
      case "terminal": setOpen((o) => !o); return {};
      case "link": x.link(); return {};
      case "menu": x.menu(); return {};
      case "status": {
        const fam = [...Map.groupBy(core.sets, (k) => k.family)].map(([f, l]) => ({ label: FAMILY_LABEL[f], value: l.reduce((a, k) => a + k.rows.length, 0).toLocaleString("en-GB"), sub: `${l.length} ${l.length === 1 ? "kind" : "kinds"}` }));
        return { say: `${core.career.name}${core.career.demo ? ", fictional demo" : ""}. State of ${fmtCell(core.career.asOf ?? null, "date")}.`, rows: [{ label: "Records", value: core.total.toLocaleString("en-GB") }, { label: "Things", value: core.nodes.filter((n) => n.k !== "table").length.toLocaleString("en-GB") }, ...fam, { label: "Windows", value: String(d.list.length), sub: d.list.some((w) => w.low) ? `${d.list.filter((w) => w.low).length} down` : undefined }] };
      }
    }
  };

  const one = (line: string, pipes: Pipe[], bad?: string): Out => {
    if (bad) return no(`"${bad}" cannot follow the sign |. These can: ${Object.keys(PIPES).join(", ")}, head 5, last 5, sort points, where wins > 3.`);
    if (!line) return {};
    if (!pipes.length) {
      const c = command(core, line);
      if (c) { x.act(c); return { say: DONE[c.do] ?? "" }; }
      const s = shell(line);
      if (s) return order(s);
      if (/^(?:secrets?|easter eggs?)$/i.test(line)) return { ...secretList(found), shows: true };
      const hidden = secret(core, line);
      if (hidden) {
        const { id, then, ...out } = hidden;
        const all = [...new Set([...found, id])];
        if (all.length > found.length) setFound(all);
        // What it sets off waits until its pictures have run.
        if (then) setTimeout(() => x.act(then), out.play ? out.play.ms * out.play.list.length : 0);
        return { ...out, say: [out.say, all.length > found.length ? `Secret ${all.length} of ${SECRET_IDS.length}. secrets lists them.` : ""].filter(Boolean).join(" "), shows: true };
      }
    }
    const spec = readScreen(core, line);
    const head = pipes.find((p): p is { head: number } => typeof p === "object" && "head" in p)?.head;
    const works = pipes.some(isWork);
    const printed = (o: ReturnType<typeof work>, title: string): Out => (o.bad ? no(o.bad) : { say: title, draw: o.draw, grid: o.text ? undefined : { ...o.grid, rows: o.grid.rows.slice(0, 60), more: Math.max(0, o.grid.rows.length - 60) }, text: o.text ?? (o.grid.rows.length ? rowsText(o.grid.head, o.grid.rows.slice(0, 60).map((r) => r.map((v, k) => (v == null ? "" : typeof v === "number" ? (o.grid.form?.(k, v) ?? v.toLocaleString("en-GB", { maximumFractionDigits: 3 })) : String(v)))), o.grid.head.map((_, k) => o.grid.rows.some((r) => typeof r[k] === "number"))) + (o.grid.rows.length > 60 ? `\n… ${o.grid.rows.length - 60} more` : "") : "No row is left.") });
    const has = (p: Pipe) => pipes.includes(p);
    const say: string[] = [];
    const prints = has("text") || head != null;
    // What is only printed, saved or counted opens nothing.
    const quiet = pipes.length > 0 && !["table", "chart", "pin", "isolate", "full"].some((p) => has(p as Pipe));
    if (spec) {
      const sc = screenOf(core, spec, until);
      if (!sc) { const why = whyNone(core, spec); return no(why.say, why.instead ? [sayScreen(core, why.instead)] : undefined); }
      if (!sc.views.length && sc.hints) return no(sc.sub ?? sc.title, sc.hints);
      if (!quiet) x.openScreen(spec);
      if (works || (head != null && !has("text") && !has("csv") && !has("copy") && !has("count"))) {
        // Dates and money are read as they are shown, everything else keeps its number.
        const block = (sc.views.find((v) => v.id === spec.view) ?? sc.views[0])?.blocks.find((b) => b.is !== "figures" && b.is !== "poster") ?? sc.views[0]?.blocks[0];
        if (!block) return no("This window holds no rows.");
        const t = blockTable(core, block);
        const rows = block.is === "table" ? t.rows.map((r, j) => r.map((v, k) => (block.cols[k].f === "date" ? cellText(core, block.rows[j].v[k] ?? null, block.cols[k]) || null : v))) : t.rows;
        return printed(work({ head: t.head, rows, form: formOf(block) }, pipes), `${sc.title}${sc.sub ? `. ${sc.sub}` : ""}`);
      }
      if (has("full")) desk.set((d) => { const w = front(d); return w && d.full !== w.id ? fill(d, w.id) : d; });
      if (has("csv")) exportCsv(core, sc, spec, (t) => say.push(t));
      if (has("copy")) copyText(screenText(core, sc, spec.view, head ?? 200), x.say, "Copied as text.");
      if (has("count")) say.push(`${(sc.refs?.length ?? 0).toLocaleString("en-GB")} records`);
      if (has("pin")) x.pin({ line });
      if (has("isolate")) x.isolate();
      return { say: say.join(" ") || (prints ? undefined : `${sc.title}${sc.sub ? `. ${sc.sub}` : ""}`), text: prints ? screenText(core, sc, spec.view, head ?? 40) : undefined };
    }
    const a = ask(core, line);
    // The beginning of one name only is that name; of several it stays a question.
    const only = a.kind === "miss" ? sense(core, line) : null;
    if (only?.nodes.length === 1 && only.best >= 0 && !quiet) { x.openNode(only.best); return { say: `Read as ${core.nodes[only.best].n}.` }; }
    const other = a.kind === "miss" ? meant(core, line) : null;
    if (other && line !== other) { const o = one(other, pipes); if (!quiet) x.say(`Read as: ${other}`); return { ...o, say: [`Read as ${other}.`, o.say].filter(Boolean).join(" ") }; }
    if (a.kind === "miss") { if (!quiet) x.showAnswer(a, line); return { bad: true, say: a.read || a.title, tries: a.hints }; }
    const answer: Spec = a.kind === "node" && a.focus != null ? { id: "records", q: line } : { id: "answer", q: line };
    if (has("table")) x.openScreen({ id: "records", q: line });
    if (has("chart")) x.openScreen(answer);
    if (!quiet && !has("table") && !has("chart")) { if (a.kind === "node" && a.focus != null) x.openNode(a.focus); else x.showAnswer(a, line); }
    if (has("full")) desk.set((d) => { const w = front(d); return w && d.full !== w.id ? fill(d, w.id) : d; });
    if (has("pin")) x.pin(a.kind === "node" ? { node: a.focus } : { line });
    if (has("isolate")) x.isolate();
    if (has("count")) say.push(`${(a.kind === "node" && a.focus != null ? recordsUnder(core, a.focus) : a.refs).length.toLocaleString("en-GB")} records`);
    if (has("csv") || has("copy")) {
      const sc = screenOf(core, answer, until);
      if (sc && has("csv")) exportCsv(core, sc, answer, (t) => say.push(t));
      if (sc && has("copy")) copyText(screenText(core, sc, undefined, head ?? 200), x.say, "Copied as text.");
    }
    if (works && a.rows.length) {
      // All rows of the question, not only those that are listed first.
      const sc = screenOf(core, { id: "answer", q: line }, until);
      const block = sc?.views.flatMap((v) => v.blocks).find((b) => b.is === "bars" || b.is === "table");
      const t = block && blockTable(core, block);
      return printed(work(t ? { ...t, head: t.head.map((h) => (h === "Value" ? a.title : h)), form: formOf(block) } : { head: ["Name", a.title], rows: a.rows.map((r) => [r.label, r.n ?? r.value]) }, pipes), `${a.title}. Read as ${a.read}`);
    }
    if (quiet && !prints) return { say: say.join(" ") };
    if (a.kind === "node" && a.focus != null) return { say: `${core.nodes[a.focus].n}: ${KIND_LABEL[core.nodes[a.focus].k][0].toLowerCase()}, ${recordsUnder(core, a.focus).length.toLocaleString("en-GB")} records.${say.length ? ` ${say.join(" ")}` : ""}` };
    return { say: [`${a.title}${a.value ? `: ${a.value}` : ""}${a.lead ? `, ${a.lead}` : ""}.`, ...say, `Read as ${a.read}`].join(" "), rows: a.rows.slice(0, head ?? (has("text") ? 40 : 10)).map((r) => ({ label: r.label, sub: r.sub, value: r.value, node: r.node, share: r.share })) };
  };

  const run = (input: string) => {
    const typed = input.trim();
    if (!typed) return;
    const line = typed === "!!" ? (lines.at(-1) ?? "") : /^![^!=\s]/.test(typed) ? (lines.findLast((l) => l.toLowerCase().startsWith(typed.slice(1).toLowerCase())) ?? "") : typed;
    if (!line) return x.say("No earlier line begins so.");
    setLines([...lines.filter((l) => l !== line), line].slice(-200));
    const out: Log[] = [];
    const walk = (text: string, depth: number) => {
      for (const s of steps(text)) {
        const own = s.line.toLowerCase();
        if (Object.hasOwn(macros, own) && depth < 4 && !s.pipes.length) walk(macros[own], depth + 1);
        else out.push({ id: ++count, line: [s.line, ...s.pipes.map(pipeText), ...(s.bad ? [s.bad] : [])].join(" | "), ...one(s.line, s.pipes, s.bad) });
      }
    };
    walk(line, 0);
    setLog((l) => [...l, ...out].slice(-200));
    const last = out.at(-1);
    // An answer that has no panel of its own is said, whether the terminal is open or not.
    if (last?.bad && last.say && (last.silent || open || out.length > 1 || last.line.includes("|"))) x.say(last.tries?.length === 1 ? `${last.say} Try: ${last.tries[0]}` : last.say);
    else if (out.length === 1 && last?.say && line.includes("|")) x.say(last.say);
    // A list or a text has no other place than the terminal.
    if (out.some((o) => o.text || o.shows || (o.rows && shell(o.line)))) setOpen(true);
  };
  return { run, lines, macros, log, open, setOpen, desk: deskOf };
}
