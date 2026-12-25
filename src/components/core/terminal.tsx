"use client";

import { ChevronsDown, ChevronsUp, Copy, CornerDownLeft, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { fmtCell, ofKind, type Core } from "@/lib/core/model";
import { colour } from "@/lib/core/screens/base";
import type { Found } from "@/lib/core/secrets";
import { onward, type Draw, type Grid } from "@/lib/core/shell";
import { Ink } from "./ink";
import { stroke } from "./plot";
import { Art, LampTest, Play } from "./secret";

export type LogRow = { label: string; sub?: string; value?: string; /** 0 to 1, against the first. */ share?: number; node?: number; /** A line to run. */ line?: string };
export type Log = { id: number; line: string; /** What the line did, in a sentence. */ say?: string; text?: string; /** The same as the text, for a table or a drawing. */ grid?: Grid & { more: number }; draw?: Draw; rows?: LogRow[]; bad?: boolean; tries?: string[]; /** Nothing but the terminal shows it, so it is said as well. */ silent?: boolean; art?: Found["art"]; play?: Found["play"]; game?: Found["game"]; /** Has no other place than the terminal, so that it opens. */ shows?: boolean };

const [LOW, HIGH] = [16, 78];
const clamp = (n: number) => Math.min(HIGH, Math.max(LOW, Math.round(n)));
const fig = (v: number) => v.toLocaleString("en-GB", { maximumFractionDigits: 3 });
/** An entry as text, for the clipboard. */
const textOf = (l: Log) => [`> ${l.line}`, l.say, l.text, ...(l.rows ?? []).map((r) => [r.label, r.sub, r.value].filter(Boolean).join("  "))].filter(Boolean).join("\n");
const copy = (text: string) => navigator.clipboard?.writeText(text).catch(() => {});

type Ways = { run: (line: string) => void; open: (i: number) => void; point: (i: number | null) => void };
type Known = (name: string) => number | undefined;

const Name = ({ core, text, known, ways }: { core: Core; text: string; known: Known; ways: Ways }) => {
  const i = known(text);
  return i == null ? text : <button type="button" onClick={() => ways.open(i)} onPointerEnter={() => ways.point(i)} onPointerLeave={() => ways.point(null)} style={{ "--own": stroke(colour(core, i)) } as React.CSSProperties} className="core-term-name">{text}</button>;
};

function Drawn({ core, d, known, ways }: { core: Core; d: Draw; known: Known; ways: Ways }) {
  if (d.is === "figure") return <p className="core-term-figure"><b>{d.value}</b><span>{d.label}{d.who && <em><Name core={core} text={d.who} known={known} ways={ways} /></em>}<small>{d.note}</small></span></p>;
  if (d.is === "sparks") return (
    <table className="core-term-table"><tbody>
      {d.rows.map((r) => {
        const own = r.v.filter((x): x is number => x != null);
        const [lo, hi] = [Math.min(...own), Math.max(...own)];
        const n = Math.max(1, r.v.length - 1);
        let pen = false;
        const path = r.v.map((x, i) => { if (x == null) { pen = false; return ""; } const p = `${pen ? "L" : "M"}${((i / n) * 240).toFixed(1)} ${(hi === lo ? 10 : 18 - ((x - lo) / (hi - lo)) * 16).toFixed(1)}`; pen = true; return p; }).join("");
        return <tr key={r.name}><th scope="row">{r.name}</th><td><svg aria-hidden viewBox="0 0 240 20" className="core-term-spark"><path d={path} /></svg></td><td data-num>{r.low} to {r.high}</td></tr>;
      })}
    </tbody></table>
  );
  const most = Math.max(1e-9, ...d.rows.map((r) => Math.abs(r.v)));
  return (
    <>
      <p className="core-term-note">{d.label}</p>
      <ol className="core-term-bars">
        {d.rows.map((r, i) => { const n = known(r.name); return <li key={i} style={{ "--own": n == null ? "var(--color-accent)" : stroke(colour(core, n)), "--at": i } as React.CSSProperties}><span><Name core={core} text={r.name} known={known} ways={ways} /></span><i aria-hidden><i data-below={r.v < 0 || undefined} style={{ width: `${(Math.abs(r.v) / most) * 100}%` }} /></i><b>{r.text}</b></li>; })}
      </ol>
      {d.more > 0 && <p className="core-term-note">{d.more} more. chart shows them all.</p>}
    </>
  );
}

function Rows({ core, g, known, ways }: { core: Core; g: Grid & { more: number }; known: Known; ways: Ways }) {
  // A column without anything in it only takes room.
  const use = g.head.flatMap((_, k) => (g.rows.some((r) => r[k] != null && r[k] !== "") ? [k] : []));
  const number = use.map((k) => g.rows.some((r) => typeof r[k] === "number"));
  return (
    <>
      <table className="core-term-table">
        <thead><tr>{use.map((k, j) => <th key={k} scope="col" data-num={number[j] || undefined}>{g.head[k]}</th>)}</tr></thead>
        <tbody>{g.rows.map((r, i) => <tr key={i}>{use.map((k, j) => { const v = r[k]; return <td key={k} data-num={number[j] || undefined}>{v == null || v === "" ? <span className="sr-only">no value</span> : typeof v === "number" ? (g.form?.(k, v) ?? fig(v)) : <Name core={core} text={String(v)} known={known} ways={ways} />}</td>; })}</tr>)}</tbody>
      </table>
      {g.more > 0 && <p className="core-term-note">{g.more} more rows</p>}
    </>
  );
}

const Line = ({ core, line, note, run }: { core: Core; line: string; note?: string; run: (line: string) => void }) => <li><button type="button" onClick={() => run(line)}><span><Ink core={core} line={line} /></span>{note && <small>{note}</small>}</button></li>;

const Tool = ({ label, act, children }: { label: string; act: () => void; children: ReactNode }) => <button type="button" className="core-tool" aria-label={label} title={label} onClick={act}>{children}</button>;

/** The first look at an empty terminal: whose career it is, and lines to begin with. */
function Welcome({ core, run }: { core: Core; run: (line: string) => void }) {
  const has = (set: string) => !!core.set(set);
  const year = ofKind(core, "season").map((i) => core.nodes[i].a?.[0] ?? core.nodes[i].n).at(-1);
  const groups: [string, [string, string][]][] = [
    ["Ask", [["most wins", "A measure, best first"], ...(has("stops") ? [["slowest pit stop", "One record, and whose it is"] as [string, string]] : []), ["youngest driver", "Everyday words work too"]]],
    ["Open", [[`standings${year ? ` ${year}` : ""}`, "A window, with a year"], ["chart wins by driver", "Any measure as a chart"], ["race control", "Several windows for one job"]]],
    ["Work with it", [["most wins | bars", "The sign | hands an answer on"], ["standings | sort wins | head 5", "Sort, filter and cut the rows"], ["standings | average", "Or make one figure of them"]]],
    ["Find your way", [["screens", "Every window there is"], ["man terminal", "Everything a line can do"], ["status", "The career in numbers"]]],
  ];
  return (
    <div className="core-term-hello">
      <p><b>{core.career.name}</b><span>{core.total.toLocaleString("en-GB")} records in {core.sets.length} kinds, state of {fmtCell(core.career.asOf ?? null, "date")}. Build {process.env.NEXT_PUBLIC_BUILD_VERSION || "0.1.dev"}</span></p>
      <div>{groups.map(([title, l]) => <section key={title} aria-label={title}><h3>{title}</h3><ul>{l.map(([line, note]) => <Line key={line} core={core} line={line} note={note} run={run} />)}</ul></section>)}</div>
    </div>
  );
}

/** What was typed and what came of it. Names open their file, lines run again, and beside the last answer stands what can be done with it. */
export function Terminal({ core, log, run, open, point, close, tall, setTall }: { core: Core; log: Log[]; close: () => void; tall: number; setTall: (n: number) => void } & Ways) {
  const end = useRef<HTMLDivElement>(null);
  // The newest line stands at the top of what is seen when its answer is longer than the room.
  useEffect(() => {
    const el = end.current;
    const last = el?.querySelector<HTMLElement>(".core-term-entry:last-of-type");
    if (el) el.scrollTop = last && last.offsetHeight > el.clientHeight ? last.offsetTop - el.offsetTop - 8 : el.scrollHeight;
  }, [log, tall]);
  const ways = { run, open, point };
  const names = useMemo(() => new Map(core.nodes.flatMap((n, i) => (n.k === "driver" || n.k === "team" || n.k === "circuit" ? [[n.n, i] as const] : []))), [core]);
  const short = useMemo(() => { const m = new Map<string, number>(); for (const i of ofKind(core, "driver")) { const s = core.nodes[i].n.split(" ").at(-1)!; m.set(s, m.has(s) ? -1 : i); } return m; }, [core]);
  const known: Known = (t) => names.get(t) ?? ((short.get(t) ?? -1) >= 0 ? short.get(t) : undefined);
  const last = log.at(-1);
  const next = useMemo(() => (last && !last.bad ? onward(core, last.line, last.grid?.head) : []), [core, last]);
  const big = tall > 60;
  return (
    <section aria-label="Terminal" className="core-term" style={{ height: `${tall}dvh` }}>
      <span
        role="separator" aria-orientation="horizontal" aria-label="Height of the terminal" aria-valuenow={tall} aria-valuemin={LOW} aria-valuemax={HIGH} tabIndex={0} className="core-term-grip"
        onKeyDown={(e) => { const d = { ArrowUp: 4, ArrowDown: -4 }[e.key]; if (d) { e.preventDefault(); setTall(clamp(tall + d)); } }}
        onPointerDown={(e) => {
          e.preventDefault();
          const el = e.currentTarget;
          const [y, was, room] = [e.clientY, tall, (el.closest<HTMLElement>(".core-stage") ?? document.documentElement).clientHeight];
          el.setPointerCapture(e.pointerId);
          const move = (m: PointerEvent) => setTall(clamp(was + ((y - m.clientY) / room) * 100));
          const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerup", up);
          el.addEventListener("pointercancel", up);
        }}
      />
      <header>
        <span>Terminal</span>
        <span className="core-val max-md:hidden"><kbd>Tab</kbd> completes, <kbd>↑</kbd> earlier lines, <kbd>Ctrl R</kbd> searches them, <kbd>Ctrl L</kbd> empties</span>
        <span className="ml-auto flex">
          {log.length > 0 && <Tool label="Copy everything as text" act={() => copy(log.map(textOf).join("\n\n"))}><Copy aria-hidden className="size-4" /></Tool>}
          <Tool label={big ? "Lower" : "Taller"} act={() => setTall(big ? 38 : 72)}>{big ? <ChevronsDown aria-hidden className="size-4" /> : <ChevronsUp aria-hidden className="size-4" />}</Tool>
          <Tool label="Close the terminal" act={close}><X aria-hidden className="size-4" /></Tool>
        </span>
      </header>
      <div className="core-term-body">
        <div ref={end} className="core-term-log" role="log" aria-label="Lines and answers" tabIndex={0}>
          {!log.length && <Welcome core={core} run={run} />}
          {log.map((l, n) => (
            <div key={l.id} className="core-term-entry" data-bad={l.bad || undefined} data-now={n === log.length - 1 || undefined}>
              <p className="core-term-line">
                <span aria-hidden>{String(n + 1).padStart(2, "0")}</span>
                <button type="button" title="Run again" onClick={() => run(l.line)}><Ink core={core} line={l.line} /></button>
                <span className="core-term-acts"><Tool label="Run again" act={() => run(l.line)}><RotateCcw aria-hidden className="size-3.5" /></Tool><Tool label="Copy as text" act={() => copy(textOf(l))}><Copy aria-hidden className="size-3.5" /></Tool></span>
              </p>
              <div className="core-term-answer">
                {l.say && <p className="core-term-say">{l.say}</p>}
                {l.draw ? <Drawn core={core} d={l.draw} known={known} ways={ways} /> : l.grid?.rows.length ? <Rows core={core} g={l.grid} known={known} ways={ways} /> : l.text && <pre>{l.text}</pre>}
                {l.art && <Art rows={l.art} />}
                {l.play && <Play {...l.play} />}
                {l.game === "lamps" && <LampTest />}
                {l.rows && (
                  <ul className="core-term-rows">
                    {l.rows.map((r, i) => {
                      const inner = <><span>{r.label}{r.sub && <small>{r.sub}</small>}</span>{r.value != null && <b>{r.value}</b>}</>;
                      return <li key={i} data-n={r.node} style={r.node != null && r.node >= 0 ? ({ "--own": stroke(colour(core, r.node)), ...(r.share != null ? { "--share": r.share } : {}) } as React.CSSProperties) : undefined}>{r.node != null && r.node >= 0 ? <button type="button" onClick={() => open(r.node!)} onPointerEnter={() => point(r.node!)} onPointerLeave={() => point(null)}>{inner}</button> : r.line ? <button type="button" onClick={() => run(r.line!)}>{inner}</button> : <div>{inner}</div>}</li>;
                    })}
                  </ul>
                )}
                {l.tries && l.tries.length > 0 && <ul className="core-term-next">{l.tries.map((t) => <Line key={t} core={core} line={t} run={run} />)}</ul>}
              </div>
            </div>
          ))}
        </div>
        {next.length > 0 && (
          <aside aria-label="Next with this answer" className="core-term-side">
            <h3><CornerDownLeft aria-hidden className="size-3.5" />Next with this answer</h3>
            <ul className="core-term-next">{next.map((h) => <li key={h.line}><button type="button" onClick={() => run(h.line)}><span><Ink core={core} line={`| ${h.line.slice(h.line.lastIndexOf("|") + 1).trim()}`} /></span><small>{h.note}</small></button></li>)}</ul>
          </aside>
        )}
      </div>
    </section>
  );
}
