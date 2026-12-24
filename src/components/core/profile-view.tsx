"use client";

import { useState } from "react";
import { fmtCell, type Core } from "@/lib/core/model";
import type { Answer } from "@/lib/core/ask";
import type { Block } from "@/lib/core/profile";
import type { Note } from "@/lib/core/about";
import type { Actions } from "./parts";

type Props = Pick<Actions, "open" | "point"> & { core: Core };
const W = 300;
const H = 74;

/** Values in the order of time. The place of a value is its height; a gap is a value that is not there. */
function Line({ b, open, point }: Omit<Props, "core"> & { b: Extract<Block, { is: "line" }> }) {
  const [at, setAt] = useState<number | null>(null);
  const known = b.points.flatMap((p) => (p.v == null ? [] : [p.v]));
  if (!known.length) return null;
  const [lo, hi] = b.places ? [1, Math.max(20, ...known)] : [Math.min(0, ...known), Math.max(...known, 1)];
  const x = (i: number) => (b.points.length < 2 ? W / 2 : 4 + (i / (b.points.length - 1)) * (W - 8));
  const y = (v: number) => (b.places ? 5 + ((v - lo) / (hi - lo)) * (H - 10) : H - 5 - ((v - lo) / (hi - lo || 1)) * (H - 10));
  let d = "";
  b.points.forEach((p, i) => { if (p.v != null) d += `${i && b.points[i - 1].v != null ? "L" : "M"}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`; });
  const say = (v: number | null) => (v == null ? "not classified" : b.places ? `P${v}` : fmtCell(v, b.f));
  const shown = at == null ? null : b.points[at];
  return (
    <figure className="core-chart">
      <figcaption>
        <span>{b.title}</span>
        <span className="core-val">{shown ? `${shown.label}: ${say(shown.v)}` : b.places ? "best at the top" : say(known.at(-1)!)}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${b.title}: ${b.points.length} values, from ${say(b.points[0].v)} to ${say(b.points.at(-1)!.v)}`} onPointerLeave={() => { setAt(null); point(null); }}>
        {(b.places ? [1, 10, 20] : [hi, lo]).filter((v) => v >= lo && v <= hi).map((v) => <line key={v} x1="0" x2={W} y1={y(v)} y2={y(v)} className="core-grid" />)}
        <path d={d} className="core-line" />
        {b.points.map((p, i) => (
          <g key={i} onPointerEnter={() => { setAt(i); point(p.node ?? null); }} onClick={() => p.node != null && open(p.node)} className={p.node != null ? "cursor-pointer" : undefined}>
            <rect x={x(i) - (W / b.points.length) / 2} y="0" width={W / b.points.length} height={H} fill="transparent" />
            {p.v == null ? <path d={`M${x(i) - 2} ${H - 5}l4 4m0-4l-4 4`} className="core-out" /> : (at === i || b.points.length < 30 || (b.places && p.v === 1)) && <circle cx={x(i)} cy={y(p.v)} r={at === i ? 3.4 : 2} className={b.places && p.v === 1 ? "core-top-dot" : "core-dot-line"} />}
          </g>
        ))}
      </svg>
    </figure>
  );
}

export function Blocks({ list, ...p }: Props & { list: Block[] }) {
  return list.map((b, i) => <One key={i} b={b} {...p} />);
}

const SHORT = 6;
function One({ b, ...p }: Props & { b: Block }) {
  const [all, setAll] = useState(false);
  if (b.is === "numbers") return <dl className="core-count">{b.items.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>;
  if (b.is === "line") return <Line b={b} open={p.open} point={p.point} />;
  if (b.is === "outline")
    return (
      <figure className="core-outline">
        <svg viewBox="0 0 200 200" role="img" aria-label="Outline of the circuit"><path d={b.path} className="is-wide" /><path d={b.path} /></svg>
        <figcaption>Outline from {b.cc ? <><a href="https://github.com/julesr0y/f1-circuits-svg" target="_blank" rel="noreferrer">f1-circuits-svg</a> (CC BY 4.0)</> : <a href="https://github.com/bacinger/f1-circuits" target="_blank" rel="noreferrer">f1-circuits</a>}, not from the save</figcaption>
      </figure>
    );
  const rows = b.is === "bars" ? b.items : b.rows;
  const more = rows.length > SHORT + 2 && !all;
  return (
    <section>
      <h3 className="core-head">{b.title}</h3>
      {b.is === "bars" ? (
        <ul className="core-gauges">
          {(more ? b.items.slice(0, SHORT) : b.items).map((x) => (
            <li key={x.label}>
              <span className="flex justify-between gap-3"><span className="min-w-0 truncate">{x.label}</span><span className="core-val">{x.text}</span></span>
              <span aria-hidden className="core-gauge"><i style={{ width: `${Math.min(100, (x.v / x.max) * 100)}%` }} />{x.to != null && x.to > x.v && <b style={{ left: `${Math.min(100, (x.to / x.max) * 100)}%` }} />}</span>
            </li>
          ))}
        </ul>
      ) : (
        <ol className="core-table-mini">
          {(more ? b.rows.slice(0, SHORT) : b.rows).map((x, i) => (
            <li key={i}>
              <button type="button" data-n={x.node} className="core-row" onClick={() => p.open(x.node)} onPointerEnter={() => p.point(x.node)} onPointerLeave={() => p.point(null)}>
                <span className="core-place" data-place={x.at}>{x.at}</span>
                <span className="min-w-0 flex-1 truncate">{p.core.nodes[x.node].n}{x.sub && <span className="text-fg-3"> {x.sub}</span>}</span>
                <span className="core-val">{x.text}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {more && <button type="button" className="core-more" onClick={() => setAll(true)}>{rows.length - SHORT} more</button>}
      {b.is === "bars" && b.note && <p className="core-note text-fg-3">{b.note}</p>}
    </section>
  );
}

/** What stands out about the thing in view. A note lights the records it rests on. */
export function Notes({ list, show, active }: { list: Note[]; show: (n: Note) => void; active?: string | null }) {
  if (!list.length) return null;
  return (
    <section>
      <h3 className="core-head">What stands out</h3>
      <ul className="space-y-px">
        {list.map((n) => (
          <li key={n.id}>
            <button type="button" className="core-signal" aria-pressed={active === n.id} title={n.rule} onClick={() => show(n)}>
              <span className="flex items-baseline justify-between gap-3"><span className="text-fg-3">{n.title}</span><b>{n.value}</b></span>
              <span className="block text-fg">{n.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A grouped answer over races or seasons as columns, in the order of time. Values below zero hang from the line. */
export function Columns({ rows, core, open, point }: Props & { rows: NonNullable<Answer["course"]> }) {
  const [at, setAt] = useState<number | null>(null);
  const w = W / rows.length;
  const hi = Math.max(0, ...rows.map((r) => r.n ?? 0));
  const lo = Math.min(0, ...rows.map((r) => r.n ?? 0));
  const top = rows.reduce((a, b) => ((b.n ?? -Infinity) > (a.n ?? -Infinity) ? b : a));
  const y = (v: number) => 3 + ((hi - v) / (hi - lo || 1)) * (H - 6);
  return (
    <figure className="core-chart">
      <figcaption><span>In the order of time</span><span className="core-val">{at != null ? `${core.nodes[rows[at].node].n}: ${rows[at].value}` : ""}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${rows.length} values from ${rows[0].label} to ${rows.at(-1)!.label}, highest ${top.value}`} onPointerLeave={() => { setAt(null); point(null); }}>
        {rows.map((r, i) => (
          <g key={i} className="cursor-pointer" onPointerEnter={() => { setAt(i); point(r.node); }} onClick={() => open(r.node)}>
            <rect x={i * w} y="0" width={w} height={H} fill="transparent" />
            {r.n != null && <rect x={i * w + w * 0.12} width={w * 0.76} y={Math.min(y(0), y(r.n))} height={Math.max(1, Math.abs(y(r.n) - y(0)))} className={at === i ? "core-col is-at" : "core-col"} />}
          </g>
        ))}
        <line x1="0" x2={W} y1={y(0)} y2={y(0)} className="core-grid" />
      </svg>
    </figure>
  );
}
