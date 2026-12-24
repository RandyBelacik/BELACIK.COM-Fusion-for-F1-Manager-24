"use client";

import clsx from "clsx";
import { useMemo, useState, type ReactNode } from "react";
import { flowOf, rangeOf, ranksOf, streamOf, sumOf, treemap, type Bars, type Drawing, type Lines, type Matrix } from "@/lib/core/drawn";
import type { Block } from "@/lib/core/screens/types";
import { valueText } from "@/lib/core/screens/text";
import type { Actions } from "./parts";
import { Head, KEYS, short, spreadOut, stroke, Tip, useSize } from "./plot";

/** The other drawings of the windows: the same numbers as the usual chart, in a form that shows something else. Loaded when first chosen. */
type Go = Pick<Actions, "open" | "point">;
type Said = { x: number; y: number; head: string; lines: { text: string; value?: string; color?: string }[] } | null;

function Area({ title, label, tall, says, children }: { title?: string; label: string; tall?: number; says: Said; children: (w: number, h: number) => ReactNode }) {
  const [ref, { w, h }] = useSize();
  return (
    <figure className="core-plot is-fluid is-drawn" style={tall ? { minHeight: tall, flexBasis: tall } : undefined}>
      <Head title={title} />
      <div ref={ref} className="core-plot-area">
        {w > 0 && h > 0 && <svg width={w} height={h} role="img" aria-label={`${title ? `${title}: ` : ""}${label}`}>{children(w, h)}</svg>}
        {says && <Tip x={says.x} y={says.y} w={w}><b>{says.head}</b>{says.lines.map((l, i) => <span key={i}>{l.color && <i style={{ background: l.color }} />}{l.text}{l.value && <em>{l.value}</em>}</span>)}</Tip>}
      </div>
    </figure>
  );
}
/** A mark that stands for a thing: it is pointed at, opened, and lit in the other windows too. */
const thing = (go: Go, node: number | undefined, say: (s: Said) => void, says: Said) => ({
  "data-n": node, style: node != null && node >= 0 ? { cursor: "pointer" } : undefined,
  onPointerEnter: () => { say(says); if (node != null && node >= 0) go.point(node); }, onPointerLeave: () => { say(null); go.point(null); },
  onClick: () => { if (node != null && node >= 0) go.open(node); },
});
/** Steps of the axis that have room for their words. */
const stepsOf = (b: Lines, iw: number) => {
  const stops = b.x.flatMap((x, i) => (x.stop ? [{ i, text: x.stop }] : []));
  if (stops.length > 1) return stops;
  const gap = Math.max(1, Math.ceil(b.x.length / Math.max(1, iw / (Math.max(1, ...b.x.map((x) => x.short.length)) * 6.6 + 10))));
  return b.x.flatMap((x, i) => (i % gap === 0 ? [{ i, text: x.short }] : []));
};
const last = (v: (number | null)[]) => v.findLast((x) => x != null) ?? null;

function Heat({ b, ...go }: { b: Lines } & Go) {
  const [said, say] = useState<Said>(null);
  const [lo, hi] = useMemo(() => rangeOf(b), [b]);
  const tall = b.series.length * 19 + 46;
  return (
    <Area title={b.title} says={said} tall={tall} label={`${b.series.length} rows over ${b.x.length} steps, brighter for ${b.y.places ? "a better place" : "a higher value"}`}>
      {(w, h) => {
        const L = w > 420 ? 118 : 74;
        const [cw, ch] = [(w - L - 4) / b.x.length, Math.min(42, (h - 22) / b.series.length)];
        return (
          <>
            {b.series.map((s, k) => (
              <g key={k} data-n={s.node} style={{ color: stroke(s.color) }}>
                <text x={L - 8} y={k * ch + ch / 2 + 3.5} textAnchor="end" className="core-name" fill="currentColor">{short(s.name, w > 420 ? 17 : 10)}</text>
                {s.v.map((v, i) => {
                  if (v == null) return null;
                  const u = hi > lo ? (b.y.places ? (hi - v) / (hi - lo) : (v - lo) / (hi - lo)) : 1;
                  return <rect key={i} {...thing(go, s.node, say, { x: L + (i + 1) * cw, y: k * ch, head: b.x[i].label, lines: [{ text: s.name, value: valueText(v, b.y), color: stroke(s.color) }] })} x={L + i * cw} y={k * ch + 1} width={Math.max(0.6, cw - (cw > 5 ? 1 : 0))} height={Math.max(1, ch - 2)} fill="currentColor" fillOpacity={0.1 + 0.9 * u ** 1.25} />;
                })}
              </g>
            ))}
            {stepsOf(b, w - L).map((x) => <text key={x.i} x={L + x.i * cw} y={b.series.length * ch + 14} className="core-tick">{x.text}</text>)}
          </>
        );
      }}
    </Area>
  );
}

function Small({ b, ...go }: { b: Lines } & Go) {
  const [ref, { w }] = useSize();
  const [lo, hi] = useMemo(() => rangeOf(b), [b]);
  const n = Math.max(2, Math.floor(w / 150));
  const [cw, ch] = [w / n - 10, 62];
  const x = (i: number) => (i / Math.max(1, b.x.length - 1)) * cw;
  const y = (v: number) => 4 + (hi > lo ? (b.y.places ? (v - lo) / (hi - lo) : (hi - v) / (hi - lo)) : 0.5) * (ch - 8);
  const course = (v: (number | null)[]) => { let d = ""; let on = false; v.forEach((q, i) => { if (q == null) { on = false; return; } d += `${on ? "L" : "M"}${x(i).toFixed(1)} ${y(q).toFixed(1)}`; on = true; }); return d; };
  const all = useMemo(() => (w ? b.series.map((s) => course(s.v)) : []), [b, w]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <figure className="core-plot is-small">
      <Head title={b.title} />
      <div ref={ref} className="core-small" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {w > 0 && b.series.map((s, k) => {
          const end = last(s.v);
          const body = (
            <>
              <span><b>{s.name}</b><em>{end == null ? "—" : valueText(end, b.y)}</em></span>
              <svg width={cw} height={ch} role="img" aria-label={`${s.name}: ${end == null ? "no value" : `ends at ${valueText(end, b.y)}`}`} style={{ color: stroke(s.color) }}>
                <g className="core-others">{all.map((d, o) => (o === k ? null : <path key={o} d={d} />))}</g>
                <path d={all[k]} fill="none" stroke="currentColor" className="core-glow" />
                <path d={all[k]} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
                {s.v.filter((v) => v != null).length === 1 && s.v.map((v, i) => (v == null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={2.5} fill="currentColor" />))}
              </svg>
            </>
          );
          return s.node != null && s.node >= 0 ? <button key={k} type="button" data-n={s.node} onClick={() => go.open(s.node!)} onPointerEnter={() => go.point(s.node!)} onPointerLeave={() => go.point(null)}>{body}</button> : <div key={k}>{body}</div>;
        })}
      </div>
    </figure>
  );
}

function Ranks({ b, ...go }: { b: Lines } & Go) {
  const [said, say] = useState<Said>(null);
  const ranks = useMemo(() => ranksOf(b), [b]);
  const most = b.series.length;
  // Those who are level share a place; drawn, they stand one below the other so that none hides another.
  const rows = useMemo(() => ranks.map((r, k) => r.map((v, i) => (v == null ? null : v + ranks.slice(0, k).filter((o) => o[i] === v).length))), [ranks]);
  return (
    <Area title={b.title} says={said} tall={Math.max(220, most * 17 + 30)} label={`the order by points among ${most}, over ${b.x.length} steps`}>
      {(w, h) => {
        const R = w > 420 ? 128 : 56;
        const iw = w - R - 26;
        const x = (i: number) => 22 + (i / Math.max(1, b.x.length - 1)) * iw;
        const step = (h - 30) / Math.max(1, most);
        const y = (r: number) => (r - 0.5) * step;
        const wide = Math.max(2, Math.min(9, step * 0.44));
        const named = b.series.flatMap((s, k) => { const i = rows[k].findLastIndex((r) => r != null); return i < 0 ? [] : [{ k, i, y: y(rows[k][i]!) }]; });
        const ys = spreadOut(named.map((e) => e.y), Math.min(12, step), 6, h - 26);
        return (
          <>
            {Array.from({ length: most }, (_, r) => ((r === 0 || (r + 1) % 5 === 0) ? <text key={r} x={14} y={y(r + 1) + 3.5} textAnchor="end" className="core-tick">{r + 1}</text> : null))}
            {b.series.map((s, k) => {
              let d = "";
              rows[k].forEach((r, i) => { if (r == null) return; const was = i ? rows[k][i - 1] : null; const m = was == null ? 0 : (x(i) - x(i - 1)) / 2; d += was == null ? `M${x(i).toFixed(1)} ${y(r).toFixed(1)}` : `C${(x(i) - m).toFixed(1)} ${y(was).toFixed(1)} ${(x(i) - m).toFixed(1)} ${y(r).toFixed(1)} ${x(i).toFixed(1)} ${y(r).toFixed(1)}`; });
              const e = named.findIndex((q) => q.k === k);
              if (e < 0) return null;
              return (
                <g key={k} {...thing(go, s.node, say, { x: x(named[e].i), y: named[e].y, head: s.name, lines: [{ text: "Place among those shown", value: String(ranks[k][named[e].i]) }, { text: "Points", value: valueText(last(s.v) ?? 0, b.y) }] })} color={stroke(s.color)}>
                  <path d={d} fill="none" stroke="var(--color-bg)" strokeWidth={wide + 3} strokeLinecap="round" />
                  <path d={d} fill="none" stroke="currentColor" strokeWidth={wide} strokeLinecap="round" opacity={0.92} />
                  <circle cx={x(named[e].i)} cy={named[e].y} r={wide * 0.8} fill="currentColor" />
                  <text x={x(named[e].i) + 12} y={ys[e] + 3.5} className="core-name" fill="currentColor">{short(s.name, w > 420 ? 17 : 6)}</text>
                </g>
              );
            })}
            {stepsOf(b, iw).map((s) => <text key={s.i} x={x(s.i)} y={h - 6} className="core-tick">{s.text}</text>)}
          </>
        );
      }}
    </Area>
  );
}

function Stream({ b, ...go }: { b: Lines } & Go) {
  const [at, setAt] = useState<{ i: number; k: number; y: number } | null>(null);
  const { bands, most } = useMemo(() => streamOf(b), [b]);
  const n = b.x.length;
  return (
    <Area title={b.title} tall={260} label={`the points of ${b.series.length} on top of each other over ${n} steps`} says={null}>
      {(w, h) => {
        const x = (i: number) => 8 + (i / Math.max(1, n - 1)) * (w - 16);
        const y = (v: number) => (h - 22) / 2 + (v / Math.max(1, most)) * (h - 34);
        return (
          <>
            {bands.map((band, k) => {
              // One piece for every stretch without a gap.
              let d = "";
              for (let i = 0; i < n; i++) {
                if (!band[i] || (i && band[i - 1])) continue;
                let z = i;
                while (z + 1 < n && band[z + 1]) z++;
                const edge = (from: number, to: number, side: 0 | 1) => { let e = ""; const dir = Math.sign(to - from); for (let j = from; j !== to; j += dir) { const m = (x(j) + x(j + dir)) / 2; e += `C${m.toFixed(1)} ${y(band[j]![side]).toFixed(1)} ${m.toFixed(1)} ${y(band[j + dir]![side]).toFixed(1)} ${x(j + dir).toFixed(1)} ${y(band[j + dir]![side]).toFixed(1)}`; } return e; };
                if (z > i) d += `M${x(i).toFixed(1)} ${y(band[i]![0]).toFixed(1)}${edge(i, z, 0)}L${x(z).toFixed(1)} ${y(band[z]![1]).toFixed(1)}${edge(z, i, 1)}Z`;
              }
              const s = b.series[k];
              const wide = band.reduce<{ i: number; v: number }>((a, q, i) => (q && i > n * 0.08 && i < n * 0.86 && q[1] - q[0] > a.v ? { i, v: q[1] - q[0] } : a), { i: -1, v: 0 });
              const room = (wide.v / Math.max(1, most)) * (h - 34);
              return (
                <g key={k} data-n={s.node} color={stroke(s.color)}>
                  <path
                    d={d} fill="currentColor" fillOpacity={at?.k === k ? 1 : 0.78} stroke="var(--color-bg)" strokeWidth={1} style={{ cursor: s.node != null ? "pointer" : undefined }}
                    onPointerMove={(e) => { const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect(); setAt({ i: Math.min(n - 1, Math.max(0, Math.round(((e.clientX - r.left - 8) / (w - 16)) * (n - 1)))), k, y: e.clientY - r.top }); go.point(s.node ?? null); }}
                    onPointerLeave={() => { setAt(null); go.point(null); }} onClick={() => { if (s.node != null) go.open(s.node); }}
                  />
                  {room > 19 && wide.i >= 0 && <text x={x(wide.i)} y={y((band[wide.i]![0] + band[wide.i]![1]) / 2) + 4} textAnchor="middle" className="core-on">{short(s.name, 18)}</text>}
                </g>
              );
            })}
            {at && <line x1={x(at.i)} x2={x(at.i)} y1={0} y2={h - 20} className="core-cross" />}
            {stepsOf(b, w).map((s) => <text key={s.i} x={x(s.i)} y={h - 5} textAnchor={s.i === n - 1 ? "end" : undefined} className="core-tick">{s.text}</text>)}
            {at && <foreignObject x={0} y={0} width={w} height={h} style={{ pointerEvents: "none", overflow: "visible" }}><div style={{ position: "relative", height: h }}><Tip x={x(at.i)} y={at.y - 12} w={w}><b>{b.x[at.i].label}</b><span><i style={{ background: stroke(b.series[at.k].color) }} />{b.series[at.k].name}<em>{valueText(b.series[at.k].v[at.i] ?? 0, b.y)}</em></span><span>All of them<em>{valueText(sumOf(b.series.map((s) => s.v[at.i] ?? 0)), b.y)}</em></span></Tip></div></foreignObject>}
          </>
        );
      }}
    </Area>
  );
}

/** The parts of a bar, for the words beside it. */
const parts = (b: Bars, v: number[]) => (b.keys && v.length > 1 ? b.keys.flatMap((k, n) => (v[n] ? [{ text: k.name, value: valueText(v[n], b), color: k.color ? stroke(k.color) : KEYS[n % KEYS.length] }] : [])) : []);

function Shares({ b, ...go }: { b: Bars } & Go) {
  const [said, say] = useState<Said>(null);
  const totals = b.items.map((i) => sumOf(i.v));
  const all = sumOf(totals);
  return (
    <Area title={b.title} says={said} tall={280} label={`${b.items.length} areas, each as large as its share; the largest is ${b.items[totals.indexOf(Math.max(...totals))]?.label}`}>
      {(w, h) => treemap(totals, w, h).map((r) => {
        const i = b.items[r.i];
        const text = i.text ?? valueText(totals[r.i], b);
        const share = `${((totals[r.i] / all) * 100).toFixed(1)} %`;
        const big = Math.min(26, r.w / 7, r.h / 3.2);
        return (
          <g key={r.i} {...thing(go, i.node, say, { x: r.x + r.w / 2, y: r.y + 8, head: i.label, lines: [{ text: "Value", value: text }, { text: "Share", value: share }, ...parts(b, i.v)] })} color={i.color === undefined ? KEYS[0] : stroke(i.color)}>
            <rect x={r.x + 1} y={r.y + 1} width={Math.max(0, r.w - 2)} height={Math.max(0, r.h - 2)} fill="currentColor" fillOpacity={0.2} />
            <rect x={r.x + 1} y={r.y + 1} width={Math.max(0, r.w - 2)} height={Math.min(3, Math.max(0, r.h - 2))} fill="currentColor" />
            {r.w > 46 && r.h > 24 && <text x={r.x + 8} y={r.y + 18} className="core-in">{short(i.label, Math.max(3, Math.floor((r.w - 14) / 6.6)))}</text>}
            {big > 11 && r.h > 50 && <text x={r.x + 8} y={r.y + r.h - 9} className="core-in is-big" style={{ fontSize: big }}>{text}</text>}
          </g>
        );
      })}
    </Area>
  );
}

function Fan({ b, ...go }: { b: Bars } & Go) {
  const [said, say] = useState<Said>(null);
  const list = b.items.slice(0, 72);
  const most = Math.max(1e-9, ...list.map((i) => sumOf(i.v)));
  return (
    <Area title={b.title} says={said} tall={400} label={`${list.length} rays clockwise from the top; the longest is ${list.reduce((a, i) => (sumOf(i.v) > sumOf(a.v) ? i : a), list[0])?.label}`}>
      {(w, h) => {
        const words = w > 380;
        const R = Math.max(40, Math.min(w / 2 - (words ? 92 : 8), h / 2 - (words ? 78 : 14)));
        const r0 = R * 0.3;
        const [cx, cy] = [w / 2, h / 2];
        const gap = (Math.PI * 2) / list.length;
        const wide = Math.max(1.5, Math.min(12, r0 * gap * 0.72));
        const every = Math.max(1, Math.ceil(13 / (R * gap)));
        return (
          <>
            {[0.5, 1].map((u) => <g key={u}><circle cx={cx} cy={cy} r={r0 + (R - r0) * u} fill="none" className="core-grid" /><text x={cx + 4} y={cy - r0 - (R - r0) * u - 3} className="core-tick">{valueText(most * u, b)}</text></g>)}
            {list.map((i, k) => {
              const a = -Math.PI / 2 + (k + 0.5) * gap;
              const [c, s] = [Math.cos(a), Math.sin(a)];
              const end = r0 + (R - r0) * (sumOf(i.v) / most);
              let from = r0;
              const left = c < 0;
              return (
                <g key={k} {...thing(go, i.node, say, { x: cx + c * end, y: cy + s * end - 10, head: i.label, lines: [{ text: "Value", value: i.text ?? valueText(sumOf(i.v), b) }, ...parts(b, i.v)] })}>
                  <line x1={cx + c * r0} y1={cy + s * r0} x2={cx + c * R} y2={cy + s * R} stroke="transparent" strokeWidth={Math.max(wide, 8)} />
                  {(b.keys && i.v.length > 1 ? i.v : [sumOf(i.v)]).map((v, n) => { const to = from + (R - r0) * (v / most); const el = <line key={n} x1={cx + c * from} y1={cy + s * from} x2={cx + c * to} y2={cy + s * to} stroke={b.keys && i.v.length > 1 ? (b.keys[n]?.color ? stroke(b.keys[n].color) : KEYS[n % KEYS.length]) : stroke(i.color)} strokeWidth={wide} />; from = to; return v > 0 ? el : null; })}
                  {words && k % every === 0 && <text transform={`translate(${cx + c * (end + 7)} ${cy + s * (end + 7)}) rotate(${(a * 180) / Math.PI + (left ? 180 : 0)})`} textAnchor={left ? "end" : "start"} dy="0.32em" className="core-in is-ray">{short(i.label, 15)}</text>}
                </g>
              );
            })}
          </>
        );
      }}
    </Area>
  );
}

function Flow({ b, ...go }: { b: Matrix } & Go) {
  const [on, setOn] = useState<{ side: "from" | "to"; i: number } | null>(null);
  const [said, say] = useState<Said>(null);
  const f = useMemo(() => flowOf(b), [b]);
  // Columns past the rows, such as the one of the retired, have no place to be better or worse than.
  const places = b.cols.filter((c) => /^\d+$/.test(c.short)).length;
  return (
    <Area title={b.title} says={said} tall={Math.max(420, b.rows.length * 22)} label={`${f.total} ways from ${b.rows.length} rows to ${b.cols.length} columns; bands that rise gained places`}>
      {(w, h) => {
        const gap = 5;
        const k = (h - 24 - gap * (Math.max(b.rows.length, b.cols.length) - 1)) / Math.max(1, f.total);
        const stack = (v: number[]) => { let at = 20; return v.map((n) => { const y = at; at += n * k + gap; return y; }); };
        const [L, R] = [stack(f.out), stack(f.into)];
        const [x0, x1] = [44, w - 44];
        const mid = (x0 + x1) / 2;
        return (
          <>
            <text x={x0} y={11} textAnchor="end" className="core-tick">{b.corner}</text><text x={x1} y={11} className="core-tick">Finish</text>
            {f.ways.map((q, i) => {
              const [a, z, t] = [L[q.from] + q.a * k, R[q.to] + q.b * k, q.n * k];
              const lit = !on || (on.side === "from" ? on.i === q.from : on.i === q.to);
              const kind = q.to >= places ? "out" : q.to < q.from ? "up" : q.to > q.from ? "down" : "same";
              const cell = b.cells[q.from][q.to]!;
              return <path key={i} data-way={kind} className="core-way" opacity={lit ? (on ? 0.9 : 0.5) : 0.05} d={`M${x0} ${a}C${mid} ${a} ${mid} ${z} ${x1} ${z}V${z + t}C${mid} ${z + t} ${mid} ${a + t} ${x0} ${a + t}Z`} onPointerEnter={() => say({ x: mid, y: (a + z) / 2, head: `${b.rows[q.from].label} to ${b.cols[q.to].label.replace("Finished ", "")}`, lines: [{ text: cell.tip.replace(/^.*?: /, "") }] })} onPointerLeave={() => say(null)} onClick={() => { if (cell.node != null) go.open(cell.node); }} />;
            })}
            {([["from", L, f.out, b.rows.map((r) => r.label), x0], ["to", R, f.into, b.cols.map((c) => c.short), x1]] as const).map(([side, ys, n, names, x]) => names.map((name, i) => (n[i] ? (
              <g key={side + i} onPointerEnter={() => setOn({ side, i })} onPointerLeave={() => setOn(null)}>
                <rect x={side === "from" ? 0 : x} y={ys[i] - gap / 2} width={44} height={n[i] * k + gap} fill="transparent" />
                <rect x={side === "from" ? x - 4 : x} y={ys[i]} width={4} height={Math.max(1, n[i] * k)} className={clsx("core-stand", on?.side === side && on.i === i && "is-at")} />
                <text x={side === "from" ? x - 9 : x + 9} y={ys[i] + (n[i] * k) / 2 + 3.5} textAnchor={side === "from" ? "end" : "start"} className="core-tick">{name}</text>
              </g>
            ) : null)))}
          </>
        );
      }}
    </Area>
  );
}

export function Drawn({ b, as, open, point }: { b: Block; as: Drawing } & Go) {
  const go = { open, point };
  if (b.is === "lines") return as === "heat" ? <Heat b={b} {...go} /> : as === "small" ? <Small b={b} {...go} /> : as === "ranks" ? <Ranks b={b} {...go} /> : <Stream b={b} {...go} />;
  if (b.is === "bars") return as === "area" ? <Shares b={b} {...go} /> : <Fan b={b} {...go} />;
  return b.is === "matrix" ? <Flow b={b} {...go} /> : null;
}
