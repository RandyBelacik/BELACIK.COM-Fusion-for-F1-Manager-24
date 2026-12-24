"use client";

import type { CSSProperties, PointerEvent } from "react";
import { teamColor } from "@/lib/color";
import { fmtPoints } from "@/lib/format";
import { totalsOf } from "@/lib/share/beside";
import type { ShareCard } from "@/lib/share/card";

const nice = (top: number) => { const step = 10 ** Math.floor(Math.log10(Math.max(1, top / 3))); const by = [1, 2, 5, 10].find((k) => (k * step * 4) >= top)! * step; return Array.from({ length: Math.floor(top / by) + 1 }, (_, i) => i * by); };

/** The points race by race. Drawing over it chooses how many races count, as the line under the picture does. */
export function Lines({ cards, colours, n, choose }: { cards: ShareCard[]; colours: string[]; n: number; choose: (n: number) => void }) {
  const totals = cards.map(totalsOf);
  const most = Math.max(...cards.map((c) => c.races.length));
  const top = Math.max(1, ...totals.map((t) => t.at(-1) ?? 0));
  const x = (i: number) => (i / most) * 1000;
  const y = (v: number) => 400 - (v / top) * 392;
  const pick = (e: PointerEvent<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(); choose(Math.max(1, Math.min(most, Math.round(((e.clientX - b.left) / b.width) * most)))); };
  // Names at the end of the lines, moved apart where they would lie on each other.
  const ends = cards.map((c, i) => { const k = Math.min(n, c.races.length); return { i, name: c.name, v: totals[i][k - 1], y: y(totals[i][k - 1]) / 4 }; }).sort((a, b) => a.y - b.y);
  ends.forEach((e, i) => { if (i) e.y = Math.max(e.y, ends[i - 1].y + 11); });
  const over = Math.max(0, (ends.at(-1)?.y ?? 0) - 97);
  return (
    <figure className="share-lines">
      <div className="share-plot" onPointerDown={(e) => { if (e.pointerType === "mouse") e.currentTarget.setPointerCapture(e.pointerId); pick(e); }} onPointerMove={(e) => { if (e.buttons) pick(e); }}>
        {nice(top).map((v) => <span key={v} aria-hidden className="share-tick" style={{ top: `${y(v) / 4}%` }}><i>{fmtPoints(v)}</i></span>)}
        <svg viewBox="0 0 1000 400" preserveAspectRatio="none" role="img" aria-label={`Points after each race: ${cards.map((c, i) => `${c.name} ${fmtPoints(totals[i].at(-1))} after ${c.races.length}`).join(", ")}`}>
          <clipPath id="share-until"><rect x="-5" y="-10" width={x(n) + 5} height="420" /></clipPath>
          {[0.32, 1].map((a) => (
            <g key={a} opacity={a} clipPath={a === 1 ? "url(#share-until)" : undefined}>
              {cards.map((c, i) => (
                <g key={i} fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: teamColor(colours[i]) }}>
                  <path vectorEffect="non-scaling-stroke" strokeWidth={a === 1 ? 3 : 1.5} d={`M0 400${totals[i].map((v, k) => `L${x(k + 1).toFixed(1)} ${y(v).toFixed(1)}`).join("")}`} />
                  {a === 1 && <path className="share-wins" vectorEffect="non-scaling-stroke" strokeWidth={8} d={c.races.map((r, k) => (r.places[0] === 1 ? `M${x(k + 1).toFixed(1)} ${y(totals[i][k]).toFixed(1)}h0` : "")).join("") || "M-9 -9h0"} />}
                </g>
              ))}
            </g>
          ))}
        </svg>
        <span aria-hidden className="share-now" style={{ left: `${(n / most) * 100}%` }} />
        {ends.map((e) => <span key={e.i} aria-hidden className="share-end" data-side={n / most > 0.6 ? "left" : "right"} style={{ left: `${(n / most) * 100}%`, top: `${e.y - over}%`, "--c": teamColor(colours[e.i]) } as CSSProperties}><bdi>{e.name}</bdi> <b>{fmtPoints(e.v)}</b></span>)}
      </div>
      <figcaption><span>First race</span><span>A dot is a win. Drag to choose how many races count.</span><span>Race {most}</span></figcaption>
    </figure>
  );
}
