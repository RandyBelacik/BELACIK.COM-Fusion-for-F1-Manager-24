"use client";

import Link from "next/link";
import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppWindow, ArrowUpRight, ChevronRight } from "lucide-react";
import clsx from "clsx";
import { FAMILY_ORDER } from "@/lib/core/layout";
import type { Answer } from "@/lib/core/ask";
import { recordRow } from "@/lib/core/ask";
import { col, day, fmtCell, neighbours, nodeKey, ofKind, recordDay, recordsUnder, type Core, type RecordRef } from "@/lib/core/model";
import type { Signal } from "@/lib/core/signals";
import { FAMILY_LABEL, KIND_LABEL, NODE_KINDS, type CoreNode, type Family, type NodeKind } from "@/lib/core/types";
import { fmtDate } from "@/lib/format";
import { withSeason } from "@/lib/context";
import { about, type Note } from "@/lib/core/about";
import { windowsAbout } from "@/lib/core/found";
import { profile } from "@/lib/core/profile";
import { readScreen, screenDef, screenOf } from "@/lib/core/screens";
import { Blocks, Columns, Notes } from "./profile-view";

export type Actions = {
  open: (node: number) => void;
  record: (ref: RecordRef) => void;
  run: (line: string) => void;
  point: (node: number | null) => void;
};
type Shared = Actions & { core: Core; seen: ReadonlySet<string> };

/** Hollow: not opened yet. Filled: mapped. */
function Mark({ node, seen }: { node: CoreNode; seen: ReadonlySet<string> }) {
  const known = seen.has(nodeKey(node));
  return <span aria-hidden className={clsx("core-mark", known && "is-seen")} />;
}

function NodeButton({ i, core, seen, open, point, value, share }: Shared & { i: number; value?: ReactNode; share?: number }) {
  const n = core.nodes[i];
  return (
    <button type="button" data-n={i} className="core-row" onClick={() => open(i)} onPointerEnter={() => point(i)} onPointerLeave={() => point(null)} onFocus={() => point(i)} onBlur={() => point(null)}>
      <Mark node={n} seen={seen} />
      <span className="min-w-0 flex-1 truncate" title={n.n}>
        {n.n}
        {!seen.has(nodeKey(n)) && <span className="sr-only">, not opened yet</span>}
      </span>
      {value != null && <span className="core-val">{value}</span>}
      {share != null && <span aria-hidden className="core-bar" style={{ width: `${share * 100}%` }} />}
    </button>
  );
}

const STEP = 24;
/** A long list opens in pieces. */
function Pieces<T>({ items, children, step = STEP }: { items: T[]; children: (x: T, i: number) => ReactNode; step?: number }) {
  const [n, setN] = useState(step);
  return (
    <>
      {items.slice(0, n).map(children)}
      {items.length > n && (
        <li>
          <button type="button" className="core-more" onClick={() => setN(n + step * 4)}>
            {items.length - n} more
          </button>
        </li>
      )}
    </>
  );
}

function Branch({ label, count, children, start, old }: { /** From before the career: goes with the switch. */ old?: boolean; label: ReactNode; count?: ReactNode; children: () => ReactNode; start?: boolean }) {
  const [open, setOpen] = useState(!!start);
  return (
    <li className={old ? "past-only" : undefined}>
      <button type="button" className="core-branch" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronRight aria-hidden className={clsx("size-3 shrink-0 transition-transform", open && "rotate-90")} />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {count != null && <span className="core-val">{count}</span>}
      </button>
      {open && <ul className="core-twig">{children()}</ul>}
    </li>
  );
}

/** A thing in the tree: opens its dossier, and unfolds into everything it is tied to, without an end. */
function Twig({ i, depth, ...p }: Shared & { i: number; depth: number }) {
  const [open, setOpen] = useState(false);
  const n = p.core.nodes[i];
  return (
    <li>
      <div className="flex items-center">
        <button type="button" className="core-fold" aria-expanded={open} aria-label={`What ${n.n} is linked to`} onClick={() => setOpen(!open)}>
          <ChevronRight aria-hidden className={clsx("size-3 transition-transform", open && "rotate-90")} />
        </button>
        <NodeButton {...p} i={i} />
      </div>
      {open && <Ties {...p} i={i} depth={depth + 1} />}
    </li>
  );
}
function Ties({ i, depth, ...p }: Shared & { i: number; depth: number }) {
  const near = useMemo(() => neighbours(p.core, i), [p.core, i]);
  const kinds = NODE_KINDS.map((k) => [k, near.filter((x) => p.core.nodes[x.node].k === k)] as const).filter(([, l]) => l.length);
  if (!kinds.length) return <p className="core-note pl-6">Not linked to anything else.</p>;
  return (
    <ul className="core-twig">
      {kinds.map(([k, list]) => (
        <Branch key={k} label={KIND_LABEL[k][list.length === 1 ? 0 : 1]} count={list.length}>
          {() => <Pieces items={list}>{(x) => <Twig key={x.node} {...p} i={x.node} depth={depth} />}</Pieces>}
        </Branch>
      ))}
    </ul>
  );
}

/** Everything the career holds as a tree that unfolds at every level. */
export const IndexTree = memo(function IndexTree({ off, toggle, ...p }: Shared & { off: ReadonlySet<Family>; toggle: (f: Family) => void }) {
  const { core, seen } = p;
  const kinds = NODE_KINDS.filter((k) => core.nodes.some((n) => n.k === k));
  const order: NodeKind[] = ["team", "driver", "race", "design", "staff", "circuit", "season", "past", "former", "table"];
  return (
    <>
      <h2 className="core-head">Things</h2>
      <ul className="core-tree">
        {order.filter((k) => kinds.includes(k)).map((k) => {
          const all = ofKind(core, k);
          const known = all.filter((i) => seen.has(nodeKey(core.nodes[i]))).length;
          const sorted = k === "team" || k === "driver" ? [...all].sort((a, b) => core.touching[b].length - core.touching[a].length) : k === "race" || k === "season" ? [...all].reverse() : all;
          return (
            <Branch key={k} old={k === "past" || k === "former"} label={KIND_LABEL[k][1]} count={<>{known > 0 && <b className="text-accent">{known}/</b>}{all.length}</>}>
              {() => <Pieces items={sorted}>{(i) => <Twig key={i} {...p} i={i} depth={0} />}</Pieces>}
            </Branch>
          );
        })}
      </ul>
      <h2 className="core-head mt-4">Records</h2>
      <ul className="core-tree">
        {FAMILY_ORDER.map((f) => {
          const sets = core.sets.filter((s) => s.family === f);
          if (!sets.length) return null;
          return (
            <li key={f} className="core-family" data-family={f}>
              <label className="core-switch">
                <input type="checkbox" checked={!off.has(f)} onChange={() => toggle(f)} />
                <span className="flex-1">{FAMILY_LABEL[f]}</span>
                <span className="core-val">{sets.reduce((a, s) => a + s.rows.length, 0).toLocaleString("en-GB")}</span>
              </label>
              <ul>
                {sets.map((s) => (
                  <li key={s.id}>
                    <button type="button" className="core-row" onClick={() => p.run(`records ${s.id}`)} title="Every one of them as a table">
                      <span className="min-w-0 flex-1 truncate">{s.label}</span>
                      <span className="core-val">{s.rows.length.toLocaleString("en-GB")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </>
  );
});

/** Lines worth asking about a thing. They show what the console understands. */
function questions(core: Core, i: number): string[] {
  const n = core.nodes[i];
  const near = neighbours(core, i);
  if (n.k === "driver") {
    const s = core.set("results");
    const last = s?.rows.filter((r) => r[0] === i).at(-1);
    const mate = last && s!.rows.find((r) => r[2] === last[2] && r[1] === last[1] && r[0] !== i);
    return [`${n.n} points`, `${n.n} wins`, ...(mate ? [`${n.n} vs ${core.nodes[mate[0] as number].n}`] : []), `${n.n} places gained`];
  }
  if (n.k === "team") {
    const rival = near.length ? ofKind(core, "team").find((t) => t !== i && core.touching[t].length > 0) : undefined;
    return [`${n.n} points by driver`, `${n.n} spending`, `${n.n} pit stops by race`, ...(rival != null ? [`${n.n} vs ${core.nodes[rival].n}`] : [])];
  }
  if (n.k === "past" || n.k === "former") return [`pastresults ${n.k === "past" ? n.a![0] : n.n}`, `finals ${n.k === "past" ? n.a![0] : n.n}`];
  if (n.k === "circuit") return [`${n.n} wins`, `${n.n} lap`, `${n.n} poles`];
  if (n.k === "season") return [`${n.a![0]} wins`, `${n.a![0]} points by team`, `${n.a![0]} retirements`];
  if (n.k === "race") return [`${n.n} points`, `${n.n} pit stops by driver`];
  return [];
}

/** The file on one thing: stored facts, every record that names it, everything it is tied to. */
export function Dossier({ i, season, archiveOwn, core, noted, note, ...p }: Shared & { i: number; season: string | null; archiveOwn: boolean; noted: string | null; note: (n: Note) => void }) {
  const n = core.nodes[i];
  const near = useMemo(() => neighbours(core, i), [core, i]);
  const groups = useMemo(() => {
    const m = new Map<number, RecordRef[]>();
    for (const r of recordsUnder(core, i)) (m.get(r[0]) ?? m.set(r[0], []).get(r[0])!).push(r);
    return [...m];
  }, [core, i]);
  const facts = (n.facts ?? []).filter(([, v]) => v != null && v !== "");
  const kinds = NODE_KINDS.map((k) => [k, near.filter((x) => core.nodes[x.node].k === k)] as const).filter(([, l]) => l.length);
  const known = near.filter((x) => p.seen.has(nodeKey(core.nodes[x.node]))).length;
  const ask = questions(core, i);
  const shown = useMemo(() => windowsAbout(core, i).flatMap((line) => { const s = readScreen(core, line); return s && screenOf(core, s)?.views.length ? [{ line, label: screenDef(s.id)!.label }] : []; }), [core, i]);
  const blocks = useMemo(() => profile(core, i), [core, i]);
  const notes = useMemo(() => about(core, i), [core, i]);
  return (
    <div className="core-file" key={i}>
      <p className="core-kind">
        {KIND_LABEL[n.k][0]}
        {n.d && <>, {n.d}</>}
      </p>
      <h2 className="core-title" style={{ overflowWrap: "anywhere" }}>{n.n}</h2>
      <p className="core-read">{n.k === "season" || n.k === "circuit" ? `${recordsUnder(core, i).length.toLocaleString("en-GB")} records of its race weekends.` : `${core.touching[i].length.toLocaleString("en-GB")} ${core.touching[i].length === 1 ? "record names" : "records name"} it.`} {near.length ? `Linked to ${near.length}, ${known} of them opened.` : ""}</p>
      {n.href && (
        <Link href={withSeason(n.href, season)} className="core-link">
          {n.k === "table" ? "Open the data explorer" : n.k === "design" ? "Open the car of the constructor" : "Open the full page"} <ArrowUpRight aria-hidden className="size-3.5" />
        </Link>
      )}
      {shown.length > 0 && (
        <ul className="core-shown" aria-label="Windows about it">
          {shown.map(({ line, label }) => <li key={line}><button type="button" className="core-ask" title={`Opens a window. In the console: ${line}`} onClick={() => p.run(line)}><AppWindow aria-hidden className="size-3" />{label}</button></li>)}
        </ul>
      )}
      <Blocks list={blocks.slice(0, 1)} core={core} open={p.open} point={p.point} />
      <Notes list={notes} active={noted} show={note} />
      <Blocks list={blocks.slice(1)} core={core} open={p.open} point={p.point} />
      {facts.length > 0 && (
        <><h3 className="core-head">Stored facts</h3><dl className="core-facts">
          {facts.map(([l, v, f]) => (
            <div key={l} className={f === "text" && String(v).length > 28 ? "is-long" : undefined}>
              <dt>{l}</dt>
              <dd>{fmtCell(v, f)}</dd>
            </div>
          ))}
        </dl></>
      )}
      {n.k === "table" && !archiveOwn && <p className="core-note">This career did not come from a save file. The tables are those of the saves examined for the field registry.</p>}
      {ask.length > 0 && (
        <>
          <h3 className="core-head">Ask</h3>
          <ul className="flex flex-wrap gap-1.5">
            {ask.map((q) => (
              <li key={q}><button type="button" className="core-ask" onClick={() => p.run(q)}>{q}</button></li>
            ))}
          </ul>
        </>
      )}
      {groups.length > 0 && (
        <>
          <h3 className="core-head">Stored about it</h3>
          <ul className="core-tree">
            {groups.map(([si, refs]) => (
              <Branch key={si} old={core.sets[si].family === "before"} label={<><span aria-hidden className="core-dot" data-family={core.sets[si].family} />{core.sets[si].label}</>} count={refs.length.toLocaleString("en-GB")} start={groups.length === 1}>
                {() => (
                  <Pieces items={[...refs].reverse()} step={12}>
                    {(ref) => {
                      const row = recordRow(core, ref, n.k);
                      return <li key={ref[1]}><RecordButton core={core} refTo={ref} label={row.label} sub={row.sub} value={row.value} onOpen={p.record} /></li>;
                    }}
                  </Pieces>
                )}
              </Branch>
            ))}
          </ul>
        </>
      )}
      {kinds.length > 0 && (
        <>
          <h3 className="core-head">Linked to</h3>
          <ul className="core-tree">
            {kinds.map(([k, list]) => (
              <Branch key={k} label={KIND_LABEL[k][list.length === 1 ? 0 : 1]} count={list.length} start={list.length <= 4}>
                {() => <Pieces items={list} step={12}>{(x) => <li key={x.node}><NodeButton {...p} core={core} i={x.node} value={x.records || undefined} share={list[0].records ? x.records / list[0].records : undefined} /></li>}</Pieces>}
              </Branch>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function RecordButton({ refTo, label, sub, value, onOpen }: { core: Core; refTo: RecordRef; label: string; sub?: string; value: string; onOpen: (r: RecordRef) => void }) {
  return (
    <button type="button" className="core-record" onClick={() => onOpen(refTo)}>
      <span className="block truncate text-fg">{label}</span>
      <span className="block truncate text-fg-3">{[sub, value].filter(Boolean).join(" · ")}</span>
    </button>
  );
}

/** One stored row, every value of it, empty ones included. */
export function RecordFile({ refTo, ...p }: Shared & { refTo: RecordRef }) {
  const { core } = p;
  const s = core.sets[refTo[0]];
  const row = s.rows[refTo[1]];
  const d = recordDay(core, s, row);
  return (
    <div className="core-file">
      <p className="core-kind">One record of {s.rows.length.toLocaleString("en-GB")}</p>
      <h2 className="core-title">{s.label}</h2>
      {d != null && <p className="core-note">{fmtDate(new Date(d * 86_400_000).toISOString().slice(0, 10))}</p>}
      <h3 className="core-head">Links together</h3>
      <ul className="core-tree">
        {s.links.map((_, i) => ((row[i] as number) >= 0 ? <li key={i}><NodeButton {...p} i={row[i] as number} value={KIND_LABEL[core.nodes[row[i] as number].k][0]} /></li> : null))}
      </ul>
      <h3 className="core-head">Stored values</h3>
      <dl className="core-facts">
        {s.fields.map((f) => {
          const v = row[col(s, f.k)];
          return (
            <div key={f.k} className={f.f === "text" && String(v ?? "").length > 28 ? "is-long" : undefined}>
              <dt>{f.label}</dt>
              <dd className={v == null ? "text-fg-3" : undefined}>{fmtCell(v, f.f)}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

export function AnswerFile({ a, line, ...p }: Shared & { a: Answer; line: string }) {
  const { core } = p;
  return (
    <div className="core-file">
      <p className="core-kind">&gt; {line}</p>
      <h2 className="core-title">{a.title}</h2>
      {a.value && a.kind !== "path" && <p className="core-figure">{a.value}{a.lead && <span>{a.lead}</span>}</p>}
      <p className="core-read">{a.kind === "miss" ? a.read : <>Read as <span>{a.read}</span></>}</p>
      {a.notes.map((n) => <p key={n} className="core-note is-warn">{n}</p>)}
      {a.course && <Columns rows={a.course} core={core} open={p.open} point={p.point} />}
      {a.kind === "versus" ? (
        <table className="core-duel">
          <thead><tr><th scope="col">{a.sides![0]}</th><th scope="col"><span className="sr-only">Measure</span></th><th scope="col">{a.sides![1]}</th></tr></thead>
          <tbody>
            {a.rows.map((r) => {
              const [x, y] = r.value.split(" : ");
              return (
                <tr key={r.label}>
                  <td>{x}</td>
                  <th scope="row">{r.label}{r.share != null && <span aria-hidden className="core-split"><i style={{ width: `${r.share * 100}%` }} /></span>}</th>
                  <td>{y}</td>
                </tr>
              );
            })}
          </tbody>
          <caption className="caption-bottom pt-2 text-left text-fg-3">The longer side of a bar is the better one.</caption>
        </table>
      ) : a.rows.length > 0 ? (
        <ol className={clsx("core-answer", a.kind === "path" && "is-path")}>
          {a.rows.map((r, i) => (
            <li key={i}>
              <button type="button" data-n={r.node} className="core-row is-tall" onClick={() => (r.node != null && a.kind !== "records" ? p.open(r.node) : r.ref ? p.record(r.ref) : r.node != null && p.open(r.node))} onPointerEnter={() => p.point(r.node ?? null)} onPointerLeave={() => p.point(null)}>
                {r.node != null && a.kind !== "records" && <Mark node={core.nodes[r.node]} seen={p.seen} />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{r.label}</span>
                  {(r.sub || a.kind === "records" || a.kind === "path") && <span className="block truncate text-fg-3">{a.kind === "records" || a.kind === "path" ? [r.sub, r.value].filter(Boolean).join(" · ") : r.sub}</span>}
                </span>
                {a.kind === "rank" && <span className="core-val">{r.value}</span>}
                {r.share != null && <span aria-hidden className="core-bar" style={{ width: `${r.share * 100}%` }} />}
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      {a.more > 0 && <p className="core-note">{a.more.toLocaleString("en-GB")} more. {a.refs.length + a.nodes.length > 0 ? "All of them are lit in the Core." : ""}</p>}
      {a.hints.length > 0 && (
        <>
          <h3 className="core-head">Try</h3>
          <ul className="flex flex-wrap gap-1.5">{a.hints.map((q) => <li key={q}><button type="button" className="core-ask" onClick={() => p.run(q)}>{q}</button></li>)}</ul>
        </>
      )}
    </div>
  );
}

export function SignalList({ list, show, active, lit }: { list: Signal[]; show: (s: Signal) => void; active: string | null; /** The one the Core shows by itself at the moment. */ lit?: string }) {
  return (
    <>
      <p className="core-kind">Found by rules, not by a language model</p>
      <h2 className="core-title">What the Core noticed</h2>
      <ul className="mt-3 space-y-px">
        {list.map((s) => (
          <li key={s.id}>
            <button type="button" className="core-signal" data-lit={lit === s.id || undefined} aria-pressed={active === s.id} onClick={() => show(s)} title={s.rule}>
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-fg-3">{s.title}</span>
                <b>{s.value}</b>
              </span>
              <span className="mt-0.5 block text-fg">{s.text}</span>
              {active === s.id && <span className="mt-1.5 block text-fg-3">{s.rule} {s.refs.length.toLocaleString("en-GB")} {s.refs.length === 1 ? "record is" : "records are"} lit.{s.line && <><br />Same thing in the console: <code>{s.line}</code></>}</span>}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Records per slice of time, stacked by family, with a cursor that rewinds the career. */
export function Timeline({ core, now, span, year, setNow, setYear, setRange, point }: { /** The race of the day under the pointer. */ point: (i: number | null) => void; /** A part of the axis, drawn with Shift held. */ setRange: (r: [number, number]) => void; core: Core; now: number; /** The year in view as a part of the axis. */ span: [number, number] | null; year: number | null; setNow: (t: number) => void; setYear: (y: number) => void }) {
  const BINS = 160;
  const { paths, years, held } = useMemo(() => {
    const bins = FAMILY_ORDER.map(() => new Float32Array(BINS));
    const [lo, hi] = core.span;
    for (const s of core.sets) {
      if (s.family === "archive" || s.family === "before") continue;
      const f = FAMILY_ORDER.indexOf(s.family);
      for (const r of s.rows) {
        const d = recordDay(core, s, r);
        if (d == null || d < lo || d > hi) continue;
        bins[f][Math.min(BINS - 1, Math.floor(((d - lo) / (hi - lo)) * BINS))]++;
      }
    }
    // Square root, so a quiet winter stays visible beside a race weekend.
    const top = Math.sqrt(Math.max(1, ...Array.from({ length: BINS }, (_, i) => bins.reduce((a, b) => a + b[i], 0))));
    const base = new Float32Array(BINS);
    const paths = bins.map((b) => {
      let d = "";
      for (let i = 0; i < BINS; i++) {
        if (!b[i]) continue;
        const y0 = (Math.sqrt(base[i]) / top) * 100;
        base[i] += b[i];
        const y1 = (Math.sqrt(base[i]) / top) * 100;
        d += `M${i + 0.12} ${100 - y0}V${100 - y1}h.76V${100 - y0}z`;
      }
      return d;
    });
    const a = new Date(lo * 86_400_000).getUTCFullYear();
    const z = new Date(hi * 86_400_000).getUTCFullYear();
    const years = Array.from({ length: z - a + 1 }, (_, i) => a + i).map((y) => ({ y, t: Math.max(0, (day(`${y}-01-01`) - lo) / (hi - lo)) }));
    // What a column of the axis holds: how many records, and the races of its days.
    const held = Array.from({ length: BINS }, (_, i) => ({ n: bins.reduce((a, b) => a + b[i], 0), races: [] as number[] }));
    core.nodes.forEach((n, i) => { if (n.k !== "race" || !n.t) return; const t = (day(n.t) - lo) / (hi - lo); if (t >= 0 && t <= 1) held[Math.min(BINS - 1, Math.floor(t * BINS))].races.push(i); });
    return { paths, years, held };
  }, [core]);
  const [draft, setDraft] = useState<[number, number] | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const column = over == null ? null : Math.min(BINS - 1, Math.floor(over * BINS));
  const race = column == null ? -1 : (held[column].races[0] ?? -1);
  // The race under the pointer is shown in the Core as long as the pointer stays on its days.
  useEffect(() => { if (race < 0) return; point(race); return () => point(null); }, [race, point]);
  const at = Math.min(span?.[1] ?? 1, now);
  const date = fmtDate(new Date((core.span[0] + at * (core.span[1] - core.span[0])) * 86_400_000).toISOString().slice(0, 10));
  return (
    <div
      className="core-time"
      title="Drag for a day. Hold Shift and drag for a part of the career"
      onPointerMove={(e) => { if (e.pointerType !== "mouse") return; const b = e.currentTarget.getBoundingClientRect(); setOver(e.buttons ? null : Math.min(1, Math.max(0, (e.clientX - b.left) / b.width))); }}
      onPointerLeave={() => setOver(null)}
      onPointerDownCapture={(e) => {
        if (!e.shiftKey || e.button) return;
        e.preventDefault();
        e.stopPropagation();
        const [el, box] = [e.currentTarget, e.currentTarget.getBoundingClientRect()];
        const at = (x: number) => Math.min(1, Math.max(0, (x - box.left) / box.width));
        const from = at(e.clientX);
        el.setPointerCapture(e.pointerId);
        const move = (p: PointerEvent) => setDraft([Math.min(from, at(p.clientX)), Math.max(from, at(p.clientX))]);
        const up = (p: PointerEvent) => {
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerup", up);
          el.removeEventListener("pointercancel", up);
          setDraft(null);
          const r: [number, number] = [Math.min(from, at(p.clientX)), Math.max(from, at(p.clientX))];
          if (p.type === "pointerup" && r[1] - r[0] > 0.008) setRange(r);
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
      }}
    >
      <svg viewBox={`0 0 ${BINS} 100`} preserveAspectRatio="none" aria-hidden>
        {paths.map((d, i) => <path key={i} d={d} data-family={FAMILY_ORDER[i]} />)}
      </svg>
      {column != null && <span aria-hidden className="core-day" style={{ left: `${(column / BINS) * 100}%`, width: `${100 / BINS}%` }} />}
      {column != null && (
        <span aria-hidden className="core-day-tip" style={column > BINS / 2 ? { right: `${(1 - column / BINS) * 100}%` } : { left: `${((column + 1) / BINS) * 100}%` }}>
          {[fmtDate(new Date((core.span[0] + over! * (core.span[1] - core.span[0])) * 86_400_000).toISOString().slice(0, 10)), ...held[column].races.map((i) => core.nodes[i].a?.[0] ?? core.nodes[i].n), held[column].n ? `${held[column].n.toLocaleString("en-GB")} ${held[column].n === 1 ? "record" : "records"}` : "no records"].join(", ")}
        </span>
      )}
      {draft && <span aria-hidden className="core-draft" style={{ left: `${draft[0] * 100}%`, width: `${(draft[1] - draft[0]) * 100}%` }} />}
      {span && <span aria-hidden className="core-veil is-before" style={{ width: `${span[0] * 100}%` }} />}
      <span aria-hidden className="core-veil" style={{ left: `${at * 100}%` }} />
      <input type="range" min={0} max={1000} value={Math.round(at * 1000)} aria-label="Career up to" aria-valuetext={date} onChange={(e) => setNow(Number(e.target.value) >= 1000 ? 2 : Number(e.target.value) / 1000)} />
      {years.map(({ y, t }) => <button key={y} type="button" className="core-year" aria-pressed={y === year} title={y === year ? "The whole career" : `Only ${y}`} style={{ left: `${t * 100}%` }} onClick={() => setYear(y)}>{y}</button>)}
    </div>
  );
}
