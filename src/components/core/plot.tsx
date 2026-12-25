"use client";

import dynamic from "next/dynamic";
import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as Pointer, type ReactNode } from "react";
import clsx from "clsx";
import { resolveSeriesColors, teamColor } from "@/lib/color";
import { median } from "@/lib/analytics/statistics";
import type { Core } from "@/lib/core/model";
import { DRAWINGS, drawingsOf, type Drawing } from "@/lib/core/drawn";
import { brief } from "@/lib/core/screens/base";
import type { Axis, Block, Column, Row } from "@/lib/core/screens/types";
import { blockTable, cellText, valueText } from "@/lib/core/screens/text";
import type { Cell } from "@/lib/core/types";
import { SERIES_COLORS } from "../charts/palette";
import type { Actions } from "./parts";

/** Tables and charts of the windows. What is pointed at in one of them stands out in all of them, and in the Core. */
/** Drawing a poster is only loaded with the first one. */
const Poster = dynamic(() => import("./poster").then((m) => m.Poster), { ssr: false, loading: () => <p className="core-note" role="status">Drawing…</p> });

const Drawn = dynamic(() => import("./drawings").then((m) => m.Drawn), { ssr: false, loading: () => <p className="core-note" role="status">Drawing…</p> });

type Props = Pick<Actions, "open" | "record" | "point"> & { core: Core };
type Of<K extends Block["is"]> = Props & { b: Extract<Block, { is: K }> };

let sheet: CSSStyleSheet | null = null;
/** Lets one thing stand out in every window, without drawing any of them again. */
export function brush(node: number | null) {
  if (typeof CSSStyleSheet === "undefined" || !document.adoptedStyleSheets) return;
  if (!sheet) {
    if (node == null) return;
    sheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
  sheet.replaceSync(node == null || node < 0 ? "" : `.core-plot:not(.core-rows):has([data-n="${node}"]) [data-n]:not([data-n="${node}"]){opacity:.14}.core-rows [data-n="${node}"]{--lit:color-mix(in oklab,var(--color-accent) 16%,transparent);background:var(--lit)}`);
}

export function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, set] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const o = new ResizeObserver(([e]) => set({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  return [ref, size] as const;
}
/** Round steps between two values. */
export function ticks(lo: number, hi: number, n: number): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / Math.max(1, n);
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw * 0.999)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
  return out;
}
const PLACES = [1, 5, 10, 15, 20, 25, 30];
/** `second`: the other side of a comparison. Without a colour the line is drawn in the accent. */
export const stroke = (c: string | null | undefined) => (c === "second" ? "var(--color-second)" : c ? teamColor(c) : "var(--color-accent)");
export const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const axisText = (v: number, a: Axis) => valueText(v, { ...a, unit: a.unit === "%" ? "%" : undefined, signed: false });
/** Labels one above the other, moved apart until none covers another. */
export function spreadOut(ys: number[], gap: number, lo: number, hi: number): number[] {
  const order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b]);
  const out = [...ys];
  let last = lo - gap;
  for (const i of order) last = out[i] = Math.max(ys[i], last + gap);
  last = hi + gap;
  for (const i of [...order].reverse()) last = out[i] = Math.min(out[i], last - gap);
  return out;
}

export const Head = ({ title, right }: { title?: string; right?: ReactNode }) => (title || right ? <figcaption>{title && <span>{title}</span>}{right}</figcaption> : null);
export const Tip = ({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) => <div className="core-tip" style={{ top: Math.max(0, y), ...(x > w / 2 ? { right: w - x + 14 } : { left: x + 14 }) }}>{children}</div>;

function Lines({ b, open, point }: Of<"lines">) {
  const id = useId();
  const [ref, { w, h }] = useSize();
  const [at, setAt] = useState<{ i: number; s: number; y: number } | null>(null);
  const [range, setRange] = useState<[number, number] | null>(null);
  const [from, setFrom] = useState<number | null>(null);
  const [lo, hi] = range && range[1] < b.x.length ? range : [0, b.x.length - 1];
  const wide = w > 360;
  const names = Math.max(0, ...b.series.map((s) => s.name.length));
  const [L, R, T, B] = [b.y.places ? 26 : 46, wide ? Math.min(118, names * 6.4 + 12) : 10, 8, 20];
  const [iw, ih] = [Math.max(1, w - L - R), Math.max(1, h - T - B)];
  const plot = useMemo(() => {
    const seen = b.series.flatMap((s) => s.v.slice(lo, hi + 1).filter((v): v is number => v != null));
    if (!seen.length) return null;
    const [min, max] = [Math.min(...seen), Math.max(...seen)];
    const room = (max - min || Math.abs(max) || 1) * 0.04;
    const [a, z] = b.y.places ? [1, Math.max(max, 5)] : [min >= 0 && min < max * 0.5 ? 0 : min - room, max + room];
    const x = (i: number) => L + (hi > lo ? ((i - lo) / (hi - lo)) * iw : iw / 2);
    const y = (v: number) => (b.y.places ? T + 4 + ((v - a) / (z - a || 1)) * (ih - 8) : T + (1 - (v - a) / (z - a || 1)) * ih);
    // Under a line that counts from nothing the light falls to the floor. Places have no floor.
    const floor = !b.y.places && a === 0 ? T + ih : null;
    const falls = b.series.map((s) => {
      let d = "";
      let from = -1;
      for (let i = lo; i <= hi + 1; i++) {
        const v = i <= hi ? s.v[i] : null;
        if (v != null) { d += from < 0 ? `M${x(i).toFixed(1)} ${floor}V${y(v).toFixed(1)}` : b.steps ? `H${x(i).toFixed(1)}V${y(v).toFixed(1)}` : `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`; if (from < 0) from = i; }
        else if (from >= 0) { d += `L${x(i - 1).toFixed(1)} ${floor}Z`; from = -1; }
      }
      return floor == null ? null : d;
    });
    const paths = b.series.map((s) => {
      let d = "";
      let on = false;
      for (let i = lo; i <= hi; i++) {
        const v = s.v[i];
        if (v == null) { on = false; continue; }
        const [px, py] = [x(i).toFixed(1), y(v).toFixed(1)];
        d += !on ? `M${px} ${py}` : b.steps ? `H${px}V${py}` : `L${px} ${py}`;
        on = true;
      }
      return d;
    });
    // Names at the end of the lines: as many as there is room for, the first ones first.
    const fit = Math.floor(ih / 11.5);
    const ends = b.series.flatMap((s, k) => { const i = s.v.slice(0, hi + 1).findLastIndex((v) => v != null); return i >= lo ? [{ k, y: y(s.v[i]!), x: x(i) }] : []; });
    const loud = ends.filter((e) => !b.series[e.k].quiet);
    const named = (loud.length ? [...loud, ...ends.filter((e) => b.series[e.k].quiet)] : ends).slice(0, fit);
    const ys = spreadOut(named.map((e) => e.y), 11.5, T + 4, T + ih);
    return { x, y, paths, falls, names: named.map((e, i) => ({ ...e, ly: ys[i] })), marks: b.y.places ? PLACES.filter((v) => v <= z) : ticks(a, z, Math.max(2, Math.floor(ih / 44))).filter((v) => b.y.f !== "int" || Number.isInteger(v)) };
  }, [b, lo, hi, L, T, iw, ih]);
  const lit = b.series.filter((s) => !s.quiet).length;
  const sharp = b.x.length <= 40 || hi - lo < 40;
  const gap = Math.max(1, Math.ceil((hi - lo + 1) / Math.max(1, iw / (Math.max(...b.x.map((x) => x.short.length), 1) * 6.6 + 10))));
  // Over several seasons the axis names the years; within one of them, after zooming, its rounds.
  const stops = b.x.flatMap((x, i) => (x.stop && i >= lo && i <= hi ? [{ i, stop: x.stop }] : [])).filter((_, __, l) => l.length > 1 || l[0]?.i > lo || hi - lo > 26);
  const move = (e: Pointer<SVGSVGElement>) => {
    if (!plot) return;
    const box = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    const i = Math.max(lo, Math.min(hi, Math.round(lo + ((px - L) / iw) * (hi - lo))));
    let [s, best] = [-1, Infinity];
    b.series.forEach((x, k) => { const v = x.v[i]; if (v == null) return; const d = Math.abs(plot.y(v) - py); if (d < best) [s, best] = [k, d]; });
    if (at?.i === i && at.s === s) return;
    if (at?.s !== s) point(s >= 0 ? (b.series[s].node ?? null) : null);
    setAt({ i, s, y: py });
  };
  const leave = () => { setAt(null); setFrom(null); point(null); };
  const key = (e: KeyboardEvent) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = Math.max(lo, Math.min(hi, (at?.i ?? hi) + d[0]));
    const s = (((at?.s ?? 0) + d[1] + b.series.length) % b.series.length);
    setAt({ i, s, y: T });
    point(b.series[s].node ?? null);
  };
  const list = at && plot ? b.series.map((s, k) => ({ s, k, v: s.v[at.i] })).filter((r): r is typeof r & { v: number } => r.v != null).sort((p, q) => (b.y.places ? p.v - q.v : q.v - p.v)) : [];
  const rank = list.findIndex((r) => r.k === at?.s);
  const near = list.slice(Math.max(0, Math.min(rank - 4, list.length - 9)), Math.max(9, rank + 5));
  return (
    <figure className="core-plot is-fluid">
      <Head title={b.title} right={range && <button type="button" className="core-tool ml-auto" onClick={() => setRange(null)}>Whole range</button>} />
      <div ref={ref} className="core-plot-area">
        {plot && w > 0 && (
          <svg
            width={w} height={h} tabIndex={0} role="img"
            aria-label={`${b.title ?? "Lines"}: ${b.series.length} lines over ${b.x.length} steps, from ${b.x[0]?.label} to ${b.x.at(-1)?.label}. ${b.series.slice(0, 5).map((s) => `${s.name} ends at ${valueText(s.v.findLast((v) => v != null) ?? 0, b.y)}`).join(", ")}`}
            onPointerMove={move} onPointerLeave={leave} onKeyDown={key} onBlur={leave}
            onPointerDown={(e) => { if (e.button === 0 && e.pointerType === "mouse") setFrom(at?.i ?? null); }}
            onPointerUp={() => {
              const to = at?.i ?? null;
              if (from != null && to != null && Math.abs(to - from) >= 2) setRange([Math.min(from, to), Math.max(from, to)]);
              else if (at && at.s >= 0 && b.series[at.s].node != null) open(b.series[at.s].node!);
              setFrom(null);
            }}
            onDoubleClick={() => setRange(null)}
          >
            {plot.marks.map((v) => <g key={v}><line x1={L} x2={L + iw} y1={plot.y(v)} y2={plot.y(v)} className="core-grid" /><text x={L - 6} y={plot.y(v) + 3.5} textAnchor="end" className="core-tick">{axisText(v, b.y)}</text></g>)}
            {stops.map((s, k) => <g key={s.i} className="core-stop">{s.i > lo && <line x1={plot.x(s.i - 0.5)} x2={plot.x(s.i - 0.5)} y1={T} y2={T + ih + 4} />}{(!k || plot.x(s.i) - plot.x(stops[k - 1].i) > 34) && <text x={s.i > lo ? plot.x(s.i - 0.5) + 4 : L} y={h - 5} className="core-tick">{s.stop}</text>}</g>)}
            {b.x.map((x, i) => (i >= lo && i <= hi && (i - lo) % gap === 0 && !stops.length && (i - gap < lo || b.x[i - gap].short !== x.short) ? <text key={i} x={plot.x(i)} y={h - 5} textAnchor="middle" className={clsx("core-tick", at?.i === i && "is-at")}>{x.short}</text> : null))}
            {from != null && at && <rect x={Math.min(plot.x(from), plot.x(at.i))} width={Math.abs(plot.x(at.i) - plot.x(from))} y={T} height={ih} className="core-span" />}
            {at && <line x1={plot.x(at.i)} x2={plot.x(at.i)} y1={T} y2={T + ih} className="core-cross" />}
            {b.series.map((s, k) => (
              <g key={k} data-n={s.node} className={clsx(s.quiet && at?.s !== k && "is-quiet")} style={{ color: stroke(s.color) }}>
                {plot.falls[k] && (lit <= 3 ? !s.quiet : at?.s === k) && (
                  <>
                    <linearGradient id={`${id}${k}`} x1="0" x2="0" y1={T} y2={T + ih} gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="currentColor" stopOpacity={lit > 1 ? 0.24 : 0.4} /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient>
                    <path d={plot.falls[k]} fill={`url(#${id}${k})`} className="core-fall" />
                  </>
                )}
                {((!s.quiet && lit <= 12) || at?.s === k) && <path d={plot.paths[k]} fill="none" stroke="currentColor" className="core-glow" />}
                <path d={plot.paths[k]} fill="none" stroke="currentColor" strokeWidth={at?.s === k ? 2.6 : 1.6} strokeDasharray={s.dash ? "5 3" : undefined} strokeLinejoin="round" />
                {sharp && b.series.length <= 6 && s.v.map((v, i) => (v != null && i >= lo && i <= hi ? <circle key={i} cx={plot.x(i)} cy={plot.y(v)} r={2} fill="currentColor" /> : null))}
                {at && s.v[at.i] != null && <circle cx={plot.x(at.i)} cy={plot.y(s.v[at.i]!)} r={at.s === k ? 4 : 2.2} fill="currentColor" />}
              </g>
            ))}
            {wide && plot.names.map((n) => <g key={n.k} data-n={b.series[n.k].node} className={clsx(b.series[n.k].quiet && at?.s !== n.k && "is-quiet is-word")} style={{ color: stroke(b.series[n.k].color) }}><path d={`M${n.x + 3} ${n.y}L${L + iw + 7} ${n.ly - 3.5}`} stroke="currentColor" strokeWidth={0.75} opacity={0.5} /><text x={L + iw + 10} y={n.ly} fill="currentColor" className={clsx("core-name", at?.s === n.k && "is-at")}>{short(b.series[n.k].name, 17)}</text></g>)}
          </svg>
        )}
        {!plot && <p className="core-note">No values in this range.</p>}
        {at && plot && list.length > 0 && (
          <Tip x={plot.x(at.i)} y={Math.min(at.y - 10, h - Math.min(9, near.length) * 17 - 40)} w={w}>
            <b>{b.x[at.i].label}</b>
            {near.map((r) => <span key={r.k} data-on={r.k === at.s || undefined}><i style={{ background: stroke(r.s.color) }} />{short(r.s.name, 22)}<em>{valueText(r.v, b.y)}</em></span>)}
          </Tip>
        )}
      </div>
    </figure>
  );
}

export const KEYS = ["var(--color-accent)", "var(--fam-people)", "var(--fam-money)", "var(--fam-before)", "var(--fam-archive)", "var(--color-context)", "var(--color-warn)", "var(--color-data)"];
function Bars({ b, open, point }: Of<"bars">) {
  const total = (v: number[]) => v.reduce((a, x) => a + (b.signed ? x : Math.max(0, x)), 0);
  const most = Math.max(1e-9, ...b.items.map((i) => Math.abs(total(i.v))));
  const some = b.items.some((i) => total(i.v) < 0);
  const [all, setAll] = useState(false);
  const list = all ? b.items : b.items.slice(0, 60);
  return (
    <figure className="core-plot core-rows">
      <Head title={b.title} />
      {b.keys && <p className="core-keys">{b.keys.map((k, i) => <span key={k.name}><i style={{ background: k.color ? stroke(k.color) : KEYS[i % KEYS.length] }} />{k.name}</span>)}</p>}
      <ul className={clsx("core-bars", b.signed && some && "is-both")}>
        {list.map((i, k) => {
          const t = total(i.v);
          const body = (
            <>
              <span className="core-bars-name">{i.label}</span>
              <span aria-hidden className="core-bars-track">
                {b.keys && !b.signed ? i.v.map((v, n) => <i key={n} style={{ width: `${(Math.max(0, v) / most) * 100}%`, background: b.keys![n]?.color ? stroke(b.keys![n].color) : KEYS[n % KEYS.length] }} title={`${b.keys![n]?.name}: ${valueText(v, b)}`} />) : <i data-below={t < 0 || undefined} style={{ width: `${(Math.abs(t) / most) * (b.signed && some ? 50 : 100)}%`, background: stroke(i.color) }} />}
              </span>
              <span className="core-val">{i.text ?? valueText(t, b)}</span>
            </>
          );
          return (
            <li key={k} data-n={i.node} title={b.keys && i.v.length > 1 ? i.v.map((v, n) => `${b.keys![n]?.name}: ${valueText(v, b)}`).join("\n") : undefined}>
              {i.node != null && i.node >= 0 ? <button type="button" onClick={() => open(i.node!)} onPointerEnter={() => point(i.node!)} onPointerLeave={() => point(null)} onFocus={() => point(i.node!)} onBlur={() => point(null)}>{body}</button> : <div>{body}</div>}
            </li>
          );
        })}
      </ul>
      {b.items.length > list.length && <button type="button" className="core-more" onClick={() => setAll(true)}>{b.items.length - list.length} more</button>}
    </figure>
  );
}

function Scatter({ b, open, point }: Of<"scatter">) {
  const [ref, { w, h }] = useSize();
  const [on, setOn] = useState<number | null>(null);
  const [L, R, T, B] = [52, 14, 10, 34];
  const [iw, ih] = [Math.max(1, w - L - R), Math.max(1, h - T - B)];
  const p = useMemo(() => {
    const scale = (v: number[], a: Axis): [number, number] => { const [lo, hi] = [Math.min(...v), Math.max(...v)]; const m = (hi - lo || Math.abs(hi) || 1) * 0.06; return a.places ? [hi + m, lo - m] : [lo >= 0 && lo < hi * 0.35 ? -m * 0.5 : lo - m, hi + m]; };
    const [x0, x1] = scale(b.points.map((q) => q.x), b.x);
    const [y0, y1] = scale(b.points.map((q) => q.y), b.y);
    const x = (v: number) => L + ((v - x0) / (x1 - x0)) * iw;
    const y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * ih;
    // Names that would cover another name or a mark stay away until the mark is pointed at.
    const taken: [number, number, number, number][] = b.points.map((q) => [x(q.x) - 5, y(q.y) - 5, 10, 10]);
    const names = b.points.map((q) => {
      const width = q.label.length * 6.1;
      for (const [dx, dy] of [[8, 4], [-8 - width, 4], [-width / 2, -9], [-width / 2, 17]]) {
        const box: [number, number, number, number] = [x(q.x) + dx, y(q.y) + dy - 9, width, 11];
        if (box[0] < L || box[0] + width > L + iw + R || box[1] < 0 || box[1] + 11 > T + ih + 3 || taken.some((t) => box[0] < t[0] + t[2] && t[0] < box[0] + box[2] && box[1] < t[1] + t[3] && t[1] < box[1] + box[3])) continue;
        taken.push(box);
        return [box[0], y(q.y) + dy];
      }
      return null;
    });
    const range = (a: number, z: number): [number, number] => [Math.min(a, z), Math.max(a, z)];
    return { x, y, names, mx: median(b.points.map((q) => q.x)), my: median(b.points.map((q) => q.y)), tx: ticks(...range(x0, x1), Math.max(2, Math.floor(iw / 90))), ty: ticks(...range(y0, y1), Math.max(2, Math.floor(ih / 48))) };
  }, [b, iw, ih, L, R, T]);
  const lit = on == null ? null : b.points[on];
  return (
    <figure className="core-plot is-fluid">
      <Head title={b.title} />
      <div ref={ref} className="core-plot-area">
        {w > 0 && b.points.length > 0 && (
          <svg width={w} height={h} role="img" aria-label={`${b.points.length} marks: ${b.x.label} across, ${b.y.label} up`}>
            {p.ty.map((v) => <g key={v}><line x1={L} x2={L + iw} y1={p.y(v)} y2={p.y(v)} className="core-grid" /><text x={L - 6} y={p.y(v) + 3.5} textAnchor="end" className="core-tick">{axisText(v, b.y)}</text></g>)}
            {p.tx.map((v) => <text key={v} x={p.x(v)} y={h - 20} textAnchor="middle" className="core-tick">{axisText(v, b.x)}</text>)}
            <text x={L + iw} y={h - 5} textAnchor="end" className="core-tick is-at">{b.x.label}</text>
            <text x={L + 4} y={T + 8} className="core-tick is-at">{b.y.label}</text>
            {p.mx != null && p.my != null && b.points.length > 4 && <g><line x1={p.x(p.mx)} x2={p.x(p.mx)} y1={T} y2={T + ih} className="core-mid" /><line x1={L} x2={L + iw} y1={p.y(p.my)} y2={p.y(p.my)} className="core-mid" /></g>}
            {lit && <path d={`M${L} ${p.y(lit.y)}H${p.x(lit.x)}V${T + ih}`} className="core-cross" fill="none" />}
            {b.points.map((q, i) => (
              <g key={i} data-n={q.node} style={{ color: stroke(q.color) }} className="cursor-pointer" onPointerEnter={() => { setOn(i); point(q.node); }} onPointerLeave={() => { setOn(null); point(null); }} onClick={() => open(q.node)}>
                <circle cx={p.x(q.x)} cy={p.y(q.y)} r={13} fill="transparent" />
                <circle cx={p.x(q.x)} cy={p.y(q.y)} r={on === i ? 6.5 : 4.5} fill="currentColor" stroke="var(--color-bg)" />
                {p.names[i] && <text x={p.names[i]![0]} y={p.names[i]![1]} className="core-name" fill="var(--color-fg-2)">{q.label}</text>}
              </g>
            ))}
          </svg>
        )}
        {lit && <Tip x={p.x(lit.x)} y={p.y(lit.y) - 12} w={w}><b>{lit.label}</b><span>{b.x.label}<em>{valueText(lit.x, b.x)}</em></span><span>{b.y.label}<em>{valueText(lit.y, b.y)}</em></span></Tip>}
      </div>
    </figure>
  );
}

function Radar({ b, open, point }: Of<"radar">) {
  const [ref, { w, h }] = useSize();
  const [on, setOn] = useState<number | null>(null);
  const n = b.axes.length;
  const r = Math.max(20, Math.min(w / 2 - 74, h / 2 - 22));
  const [cx, cy] = [w / 2, h / 2];
  const at = (i: number, k: number): [number, number] => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]; };
  const ring = (k: number) => `${b.axes.map((_, i) => at(i, k).map((v) => v.toFixed(1)).join(" ")).join("L").replace(/^/, "M")}Z`;
  // Values close to the top are told apart better when the middle of the drawing is not zero; the rings say so.
  const all = b.series.flatMap((s) => s.v.map((v, i) => (v == null ? 1 : v / b.axes[i].max)));
  const floor = b.axes[0]?.max === 100 && Math.min(...all) > 0.55 ? 0.5 : 0;
  const word = floor ? "The middle of the drawing is 50." : null;
  const k = (v: number, i: number) => Math.max(0, (v / b.axes[i].max - floor) / (1 - floor));
  return (
    <figure className="core-plot is-fluid is-radar">
      <Head title={b.title} />
      <p className="core-keys">{b.series.map((s, i) => <button key={i} type="button" data-n={s.node} onClick={() => s.node != null && open(s.node)} onPointerEnter={() => { setOn(i); point(s.node ?? null); }} onPointerLeave={() => { setOn(null); point(null); }}><i style={{ background: stroke(s.color) }} data-dash={s.dash || undefined} />{s.name}</button>)}</p>
      <div ref={ref} className="core-plot-area">
        {w > 0 && n > 2 && (
          <svg width={w} height={h} role="img" aria-label={b.series.map((s) => `${s.name}: ${b.axes.map((a, i) => `${a.label} ${s.v[i] == null ? "unknown" : Math.round(s.v[i]! * (a.max === 1 ? 100 : 1))}`).join(", ")}`).join(". ")}>
            {[0.25, 0.5, 0.75, 1].map((q) => <path key={q} d={ring(q)} className="core-grid" fill="none" />)}
            {b.axes.map((a, i) => { const [x, y] = at(i, 1); const [tx, ty] = at(i, 1 + 11 / r); return <g key={a.label}><line x1={cx} y1={cy} x2={x} y2={y} className="core-grid" /><text x={tx} y={ty + 3.5} textAnchor={Math.abs(tx - cx) < 8 ? "middle" : tx > cx ? "start" : "end"} className="core-tick">{short(a.label, 16)}</text></g>; })}
            {b.axes[0].max === 100 && [0.5, 1].map((q) => <text key={q} x={cx + 3} y={at(0, q)[1] + 10} className="core-tick">{Math.round((floor + q * (1 - floor)) * 100)}</text>)}
            {b.series.map((s, j) => (
              <g key={j} data-n={s.node} style={{ color: stroke(s.color) }}>
                <path d={`M${s.v.map((v, i) => at(i, v == null ? 0 : k(v, i)).map((x) => x.toFixed(1)).join(" ")).join("L")}Z`} fill="currentColor" fillOpacity={on === j ? 0.28 : 0.09} stroke="currentColor" strokeWidth={on === j ? 2.5 : 1.6} strokeDasharray={s.dash ? "5 3" : undefined} strokeLinejoin="round" />
                {on === j && s.v.map((v, i) => { if (v == null) return null; const [x, y] = at(i, k(v, i)); return <g key={i}><circle cx={x} cy={y} r={3} fill="currentColor" /><text x={x} y={y - 6} textAnchor="middle" className="core-tick is-at">{Math.round(v * (b.axes[i].max === 1 ? 100 : 1))}</text></g>; })}
              </g>
            ))}
          </svg>
        )}
      </div>
      {word && <p className="core-plot-note">{word}</p>}
    </figure>
  );
}

function Matrix({ b, open, point }: Of<"matrix">) {
  return (
    <figure className="core-plot core-rows">
      <Head title={b.title} />
      {b.legend && <p className="core-keys">{b.legend.map(([t, l]) => <span key={l}><i data-tone={t} />{l}</span>)}</p>}
      <div className="core-matrix" tabIndex={0} role="group" aria-label={b.title ?? "Matrix"}>
        <table>
          <thead><tr><th scope="col">{b.corner}</th>{b.cols.map((k, i) => <th key={i} scope="col" title={k.label} data-stop={k.stop}>{k.node != null ? <button type="button" aria-label={`${k.short}, ${k.label}`} onClick={() => open(k.node!)} onPointerEnter={() => point(k.node!)} onPointerLeave={() => point(null)}>{short(k.short, 13)}</button> : short(k.short, 13)}</th>)}</tr></thead>
          <tbody>
            {b.rows.map((r, i) => (
              <tr key={i} data-n={r.node}>
                <th scope="row">{r.node != null ? <button type="button" onClick={() => open(r.node!)} onPointerEnter={() => point(r.node!)} onPointerLeave={() => point(null)}><i style={{ background: r.color ? stroke(r.color) : "transparent" }} />{r.label}</button> : <span>{r.label}</span>}</th>
                {b.cells[i].map((x, j) => <td key={j} data-tone={x?.tone} data-stop={b.cols[j].stop ? "" : undefined} data-strong={x?.strong || undefined} title={x ? `${r.label}, ${b.cols[j].label}: ${x.tip}` : undefined}>{x ? (x.node != null ? <button type="button" onClick={() => open(x.node!)}>{x.t}</button> : x.t) : <span aria-hidden>·</span>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

function Spread({ b, open, point }: Of<"spread">) {
  const v = b.items.flatMap((i) => i.v.map((x) => x.v));
  if (!v.length) return <p className="core-note">No values.</p>;
  const [lo, hi] = [Math.min(...v), Math.max(...v)];
  const m = (hi - lo || 1) * 0.03;
  const x = (n: number) => { const s = (n - lo + m) / (hi - lo + 2 * m); return (b.y.places ? 1 - s : s) * 100; };
  const at = (l: number[], q: number) => { const i = (l.length - 1) * q; const f = Math.floor(i); return l[f] + (l[Math.min(l.length - 1, f + 1)] - l[f]) * (i - f); };
  return (
    <figure className="core-plot core-rows">
      <Head title={b.title} />
      <ul className="core-spread">
        {b.items.map((i) => {
          const s = i.v.map((q) => q.v).sort((p, q) => p - q);
          return (
            <li key={i.node} data-n={i.node} style={{ color: stroke(i.color) }}>
              <button type="button" onClick={() => open(i.node)} onPointerEnter={() => point(i.node)} onPointerLeave={() => point(null)}>{i.label}</button>
              <span className="core-spread-track">
                {s.length > 2 && <i className="is-box" style={{ left: `${Math.min(x(at(s, 0.25)), x(at(s, 0.75)))}%`, width: `${Math.abs(x(at(s, 0.75)) - x(at(s, 0.25)))}%` }} />}
                {i.v.map((q, k) => <i key={k} title={`${q.tip}: ${valueText(q.v, b.y)}`} style={{ left: `${x(q.v)}%` }} />)}
                {s.length > 0 && <b style={{ left: `${x(at(s, 0.5))}%` }} />}
              </span>
              <span className="core-val">{s.length ? valueText(at(s, 0.5), b.y) : "—"}</span>
            </li>
          );
        })}
      </ul>
      <p className="core-spread-axis"><span>{valueText(b.y.places ? hi : lo, b.y)}</span><span>{valueText(b.y.places ? lo : hi, b.y)}</span></p>
    </figure>
  );
}

const PAGE = 80;
const isNum = (k: Column) => k.f !== "node" && k.f !== "text" && k.f !== "bool";
/** Two rows against each other: one line for each measure, the seam where the two meet. */
function Against({ core, b, open }: Of<"table">) {
  const [x, y] = b.rows;
  const [one, two] = resolveSeriesColors([x, y].map((r, i) => ({ team: i, color: r.color ?? null })), SERIES_COLORS).colors.map(stroke);
  const key = b.cols.findIndex((k) => k.f === "node");
  const lines = b.cols.flatMap((k, i) => (i === key || (x.v[i] == null && y.v[i] == null) ? [] : [{ k, a: x.v[i] ?? null, z: y.v[i] ?? null }]));
  return (
    <figure className="core-plot core-rows is-table is-against">
      <Head title={b.title} />
      <table className="core-duel is-wide" style={{ "--side-a": one, "--side-b": two } as CSSProperties}>
        <thead>
          <tr>{[x, null, y].map((r, i) => <th key={i} scope="col">{r ? <button type="button" onClick={() => r.node != null && open(r.node)} title={cellText(core, r.v[key] ?? null, b.cols[key])}>{r.node != null ? brief(core, r.node) : cellText(core, r.v[key] ?? null, b.cols[key])}</button> : <span className="sr-only">Measure</span>}</th>)}</tr>
        </thead>
        <tbody>
          {lines.map(({ k, a, z }) => {
            const [p, q] = typeof a === "number" && typeof z === "number" && k.best && a >= 0 && z >= 0 && a + z > 0 ? (k.best === "low" ? [z, a] : [a, z]) : [0, 0];
            const say = (v: Cell, less: boolean) => <td className={clsx(less && "is-less")}>{cellText(core, v, k) || <span className="text-fg-3">—</span>}</td>;
            return (
              <tr key={k.label} title={k.tip}>
                {say(a, p < q)}
                <th scope="row">{k.label}{p + q > 0 && <span aria-hidden className="core-split"><i style={{ width: `${(p / (p + q)) * 100}%` }} /></span>}</th>
                {say(z, q < p)}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="core-plot-note">The longer side of a line is the better one.</p>
    </figure>
  );
}

function Grid({ core, b, find, open, record, point }: Of<"table"> & { find: string }) {
  const [sort, setSort] = useState<{ c: number; down: boolean } | null>(null);
  const [n, setN] = useState(PAGE);
  const q = find.trim().toLowerCase();
  const rows = useMemo(() => {
    let l: Row[] = b.rows;
    if (q) l = l.filter((r) => b.cols.some((k, i) => cellText(core, r.v[i] ?? null, k).toLowerCase().includes(q)));
    if (sort) {
      const k = b.cols[sort.c];
      const v = (r: Row): Cell => (k?.f === "node" ? cellText(core, r.v[sort.c] ?? null, k) || null : (r.v[sort.c] ?? null));
      // What is missing stays at the end, whichever way it is sorted.
      l = [...l].sort((a, z) => { const [x, y] = [v(a), v(z)]; if (x == null || y == null) return Number(x == null) - Number(y == null); return (typeof x === "string" ? x.localeCompare(String(y), "en", { numeric: true }) : Number(x) - Number(y)) * (sort.down ? -1 : 1); });
    }
    return l;
  }, [core, b, q, sort]);
  const facts = useMemo(() => b.cols.map((k, i) => {
    if (!k.best && !k.bar) return null;
    const v = b.rows.flatMap((r) => (typeof r.v[i] === "number" ? [r.v[i] as number] : []));
    if (!v.length) return null;
    const [lo, hi] = [Math.min(...v), Math.max(...v)];
    const best = k.best && lo !== hi ? (k.best === "high" ? hi : lo) : null;
    // A value that many share is not a best worth marking.
    return { best: v.filter((x) => x === best).length <= 3 ? best : null, most: Math.max(Math.abs(hi), Math.abs(lo), 1e-9) };
  }), [b]);
  const refs = b.rows.some((r) => r.ref);
  const key = b.cols.findIndex((k) => k.f === "node");
  const first = (k: Column) => isNum(k) && k.best !== "low";
  return (
    <figure className="core-plot core-rows is-table">
      <Head title={b.title} />
      <table className="core-gridtable">
        <thead>
          <tr>
            {b.cols.map((k, i) => (
              <th key={i} scope="col" title={k.tip} aria-sort={sort?.c === i ? (sort.down ? "descending" : "ascending") : undefined} className={isNum(k) ? "is-num" : i === key ? "is-key" : undefined}>
                <button type="button" aria-label={k.label || k.tip || `Column ${i + 1}`} onClick={() => setSort(sort?.c !== i ? { c: i, down: first(k) } : sort.down === first(k) ? { c: i, down: !sort.down } : null)}>
                  {k.label || "#"}{sort?.c === i && (sort.down ? <ArrowDown aria-hidden className="size-3" /> : <ArrowUp aria-hidden className="size-3" />)}
                </button>
              </th>
            ))}
            {refs && <th aria-label="Record" />}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, n).map((r, i) => (
            <tr key={i} data-n={r.node} onPointerEnter={() => r.node != null && point(r.node)} onPointerLeave={() => point(null)}>
              {b.cols.map((k, j) => {
                const v = r.v[j] ?? null;
                const f = facts[j];
                const text = cellText(core, v, k);
                if (k.f === "node") return <td key={j} className={clsx("is-node", j === key && "is-key")} title={text || undefined}>{typeof v === "string" ? <span className="is-other">{v}</span> : text ? <button type="button" onClick={() => open(v as number)}>{v === r.node && r.color !== undefined && <i style={{ background: r.color ? stroke(r.color) : "transparent" }} />}{text}</button> : <span className="text-fg-3">—</span>}</td>;
                return (
                  <td key={j} className={clsx(isNum(k) && "is-num", f?.best != null && v === f.best && "is-best", v === 0 && !k.signed && "is-nil", k.signed && typeof v === "number" && v !== 0 && (v > 0 ? "is-up" : "is-down"))}>
                    {r.fill?.[j] != null && <i aria-hidden className={clsx("core-cellbar is-left", r.fill[j] === 1 && "is-most")} style={{ width: `${r.fill[j] * 60}%` }} />}
                    {f && k.bar && typeof v === "number" && <i aria-hidden className="core-cellbar" style={{ width: `${(Math.abs(v) / f.most) * 100}%` }} />}
                    {text ? <span title={r.least?.[j] && `At least. ${r.least[j]}`}>{text}{r.least?.[j] && <><span aria-hidden className="text-fg-3">+</span><span className="sr-only"> at least</span></>}</span> : <span className="text-fg-3">—</span>}
                  </td>
                );
              })}
              {refs && <td className="is-ref">{r.ref && <button type="button" aria-label="Open the record" title="The record behind this row" onClick={() => record(r.ref!)}><ChevronRight aria-hidden className="size-3.5" /></button>}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > n && <button type="button" className="core-more" onClick={() => setN(n + PAGE * 4)}>{(rows.length - n).toLocaleString("en-GB")} more</button>}
      {!rows.length && <p className="core-note p-2">{q ? `No row holds “${find}”.` : "No rows."}</p>}
    </figure>
  );
}

/** The numbers behind a chart. */
function Numbers({ core, b }: { core: Core; b: Block }) {
  const t = useMemo(() => blockTable(core, b), [core, b]);
  const show = (v: string | number | boolean | null) => (v == null ? "—" : typeof v === "number" ? v.toLocaleString("en-GB", { maximumFractionDigits: 3 }) : String(v));
  return (
    <figure className="core-plot core-rows is-table">
      <Head title={"title" in b ? b.title : undefined} />
      <table className="core-gridtable">
        <thead><tr>{t.head.map((k, i) => <th key={i} scope="col" className={i ? "is-num" : undefined}><span>{k}</span></th>)}</tr></thead>
        <tbody>{t.rows.slice(0, 600).map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={j ? "is-num" : undefined}>{show(v)}</td>)}</tr>)}</tbody>
      </table>
      {t.rows.length > 600 && <p className="core-note">The first 600 of {t.rows.length.toLocaleString("en-GB")} rows. The CSV file holds all of them.</p>}
    </figure>
  );
}

const Figures = ({ b, open }: Of<"figures">) => (
  <dl className="core-figures">{b.items.map((i) => <div key={i.label}><dt>{i.label}</dt><dd>{i.node != null && i.node >= 0 ? <button type="button" onClick={() => open(i.node!)}>{i.value}</button> : i.value}{i.sub && <small>{i.sub}</small>}</dd></div>)}</dl>
);

export function Plot({ b, find, numbers, ...p }: Props & { b: Block; find: string; numbers: boolean }) {
  const [asked, setAs] = useState<Drawing | null>(null);
  const kinds = useMemo(() => drawingsOf(b), [b]);
  // What was chosen stays while the window shows something that can be drawn so.
  const as = asked && kinds.includes(asked) ? asked : kinds[0];
  const body = (() => {
    if (numbers && !["table", "figures", "poster"].includes(b.is)) return <Numbers core={p.core} b={b} />;
    if (as && as !== kinds[0]) return <Drawn b={b} as={as} open={p.open} point={p.point} />;
    switch (b.is) {
      case "figures": return <Figures b={b} {...p} />;
      case "table": return b.against && !find ? <Against b={b} {...p} /> : <Grid b={b} find={find} {...p} />;
      case "lines": return <Lines b={b} {...p} />;
      case "bars": return <Bars b={b} {...p} />;
      case "scatter": return <Scatter b={b} {...p} />;
      case "radar": return <Radar b={b} {...p} />;
      case "matrix": return <Matrix b={b} {...p} />;
      case "spread": return <Spread b={b} {...p} />;
      case "poster": return <Poster core={p.core} node={b.node} until={b.until} asked={b.design} open={p.open} />;
    }
  })();
  return <>{!numbers && kinds.length > 1 && <div role="group" aria-label={`Drawing${"title" in b && b.title ? ` of ${b.title}` : ""}`} className="core-drawings" data-print-skip>{kinds.map((k) => <button key={k} type="button" title={DRAWINGS[k].says} aria-pressed={as === k} onClick={() => setAs(k)}>{DRAWINGS[k].label}</button>)}</div>}{body}{"note" in b && b.note && <p className="core-plot-note">{b.note}</p>}</>;
}
