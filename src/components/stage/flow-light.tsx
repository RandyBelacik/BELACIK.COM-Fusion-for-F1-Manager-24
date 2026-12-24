"use client";

import { useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { fmtMoney } from "@/lib/format";
import { Light, type Art } from "./canvas";
import { clamp, halo, mix, plain, shine, smooth, type Pen } from "./light";
import "./stage-ops.css";

/** One reason why money came or went. */
export type FlowPart = { name: string; amount: number };
export type FlowData = {
  into: FlowPart[];
  out: FlowPart[];
  /** Money of one line of light. */
  unit: number;
  /** Which part is pointed at on the page: its side and its place in the list. */
  near: [side: 0 | 1, i: number] | null;
};

/** Room for the words at both ends, in pixels: the same as the columns in stage-ops.css. */
const EDGE = 236;
/** The picture is taller than the words by this much at either end, so that its light can fade out. */
const PAD = 44;
const PITCH = 2.3;

/** How many lines each part has, and where its lines meet the others in the middle. */
function lay(p: { w: number; h: number }, d: FlowData) {
  const [a, b] = [d.into, d.out].map((side) => side.map((x) => x.amount / d.unit));
  const [n, m] = [a, b].map((s) => s.reduce((x, y) => x + y, 0));
  const high = p.h - PAD * 2;
  const pitch = Math.min(1.7, (high * 0.5) / Math.max(1, n, m));
  const middle = p.w / 2;
  const side = (parts: number[], all: number, from: number) => {
    let past = 0;
    return parts.map((lines, i) => {
      const slot = high / parts.length;
      const step = Math.min(PITCH, (slot * 0.84) / Math.max(1, lines));
      const at = { lines, x: from, y: PAD + slot * (i + 0.5), half: (lines * step) / 2, cy: p.h / 2 + (past + lines / 2 - all / 2) * pitch, chalf: (lines * pitch) / 2 };
      past += lines;
      return at;
    });
  };
  return { middle, pitch, n, m, sides: [side(a, n, EDGE), side(b, m, p.w - EDGE)] as const };
}
type Strand = ReturnType<typeof lay>["sides"][0][number];
/** The height of a stream at a place between its end and the middle, 0 to 1. */
const bend = (t: number) => t * t * (3 - 2 * t);

function paint(p: Pen, d: FlowData) {
  const { c, w, h, ink, grow } = p;
  const l = lay(p, d);
  const [green, red] = ink.paper ? ["#27692f", "#b52f1b"] : ["#7cc47f", "#ff7350"];
  const [side, part] = p.at >= 0 ? [p.at >= 1000 ? 1 : 0, p.at % 1000] : (d.near ?? [-1, -1]);
  // The money runs from the left to the right, and so does the light.
  c.save();
  c.beginPath(); c.rect(0, 0, w * smooth(grow * 1.15), h); c.clip();
  shine(p);
  const run = (s: Strand, k: number, wide: number) => {
    // A line for each unit; the last one of a part is as strong as what is left of it.
    const many = Math.max(1, Math.ceil(s.lines));
    c.beginPath();
    for (let i = 0; i < many; i++) {
      const at = many > 1 ? (i / (many - 1)) * 2 - 1 : 0;
      const [y0, y1] = [s.y + at * s.half, s.cy + at * s.chalf];
      const hand = (l.middle - s.x) * 0.5;
      c.moveTo(s.x, y0);
      c.bezierCurveTo(s.x + hand, y0, l.middle - hand, y1, l.middle, y1);
    }
    c.lineWidth = wide; c.globalAlpha = k * Math.min(1, 0.35 + s.lines);
    c.stroke();
  };
  l.sides.forEach((all, q) => {
    const hue = q ? red : green;
    const [x0, x1] = [all[0]?.x ?? 0, l.middle];
    const tone = c.createLinearGradient(x0, 0, x1, 0);
    tone.addColorStop(0, `${hue}40`); tone.addColorStop(0.45, hue); tone.addColorStop(1, ink.paper ? ink.fg : "#fff6f2");
    // A brighter place that travels with the money.
    const t = ((p.t * 0.16 + (q ? 0.5 : 0)) % 1.3) - 0.15;
    const go = q ? 1 - t : t;
    const wave = c.createLinearGradient(x0, 0, x1, 0);
    for (const [o, a] of [[-0.14, "00"], [0, "cc"], [0.14, "00"]] as const) wave.addColorStop(clamp(go + o), `#ffffff${clamp(go + o) === go + o ? a : "00"}`);
    all.forEach((s, i) => {
      const on = side < 0 || (side === q && part === i);
      const k = on ? 1 : 0.16;
      c.strokeStyle = tone;
      run(s, (ink.paper ? 0.75 : 0.62) * k, ink.paper ? 0.9 : 1);
      if (!ink.paper && on && p.t > 0) { c.strokeStyle = wave; run(s, 0.5, 1); }
      // Its mouth at the words.
      c.globalAlpha = k; c.fillStyle = hue; c.fillRect(q ? s.x : s.x - 3, s.y - Math.max(1, s.half), 3, Math.max(2, s.half * 2));
    });
  });
  c.restore();
  // Where all of it meets. What stands over on one side was left over, or came from what was there before.
  const a = smooth(grow * 3 - 1.4);
  const tall = (Math.max(l.n, l.m) * l.pitch) / 2 + 10;
  shine(p);
  c.globalAlpha = a; c.fillStyle = ink.fg; c.fillRect(l.middle - 0.75, h / 2 - tall, 1.5, tall * 2);
  if (!ink.paper) { c.save(); c.translate(l.middle, h / 2); c.scale(0.16, 1); halo(p, 0, 0, tall * 1.7, "#ffd9e6", 0.5 * a); c.restore(); }
  c.globalAlpha = 1;
  plain(p);
}

/** The stream at a place, or -1; those that go out are numbered from 1000. */
function hit(x: number, y: number, w: number, h: number, d: FlowData): number {
  const l = lay({ w, h }, d);
  const q = x > l.middle ? 1 : 0;
  const t = bend(clamp((x - (q ? w - EDGE : EDGE)) / (l.middle - (q ? w - EDGE : EDGE))));
  let [best, found] = [Infinity, -1];
  l.sides[q].forEach((s, i) => { const off = Math.abs(y - mix(s.y, s.cy, t)) - mix(s.half, s.chalf, t); if (off < 7 && off < best) [best, found] = [off, i]; });
  return found < 0 ? -1 : found + q * 1000;
}

const art: Art<FlowData> = { paint, hit, alive: true, takes: 2.2, rest: 0, bloom: 0.5 };

const STEPS = [1, 2, 5];
/** A round sum for one line, so that the larger side has at most 220 of them. */
function unitOf(total: number): number {
  for (let k = 1; k < 1e12; k *= 10) for (const s of STEPS) if (total / (s * k) <= 220) return s * k;
  return total;
}
/** The largest parts by name and the rest as one. */
function short(parts: FlowPart[], most = 8): FlowPart[] {
  const all = parts.filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount);
  if (all.length <= most) return all;
  const rest = all.slice(most - 1);
  return [...all.slice(0, most - 1), { name: `${rest.length} smaller reasons`, amount: rest.reduce((n, x) => n + x.amount, 0) }];
}

/** What came in on the left, what went out on the right, every line of light the same sum of money. */
export function MoneyFlow({ into, out: spent, who }: { into: FlowPart[]; out: FlowPart[]; /** Whose money it is and since when. */ who: string }) {
  const [near, setNear] = useState<FlowData["near"]>(null);
  const [under, setUnder] = useState(-1);
  const [a, b] = [into, spent].map((x) => x.reduce((n, y) => n + y.amount, 0));
  const made = useMemo(() => ({ into: short(into), out: short(spent), unit: unitOf(Math.max(a, b)) }), [into, spent, a, b]);
  const data = useMemo<FlowData>(() => ({ ...made, near }), [made, near]);
  if (!a && !b) return null;
  const sides = [made.into, made.out];
  const most = Math.max(...sides.flat().map((x) => x.amount));
  const point = (e: PointerEvent) => {
    const el = e.target as Element;
    if (!(el instanceof HTMLCanvasElement)) return setUnder(-1);
    const box = el.getBoundingClientRect();
    setUnder(hit(e.clientX - box.left, e.clientY - box.top, box.width, box.height, data));
  };
  return (
    <section className="money-flow" aria-label="Where the money came from and where it went">
      <div className="money-heads">
        {[a, b].map((x, q) => (
          <h2 key={q} className={q ? "is-out" : "is-in"}>
            <span className="money-total">{fmtMoney(x)}</span>
            <span>{q ? "went out" : "came in"}</span>
          </h2>
        ))}
      </div>
      <div className="money-body" onPointerMove={point} onPointerLeave={() => { setUnder(-1); setNear(null); }}>
        <Light data={data} art={art} className="money-art" label={`${fmtMoney(a)} came in and ${fmtMoney(b)} went out. The parts stand beside the picture.`} />
        {sides.map((side, q) => (
          <ul key={q} className={q ? "is-out" : "is-in"} style={{ "--n": side.length } as CSSProperties}>
            {side.map((x, i) => (
              <li key={x.name} data-row data-lit={under === i + q * 1000 || (near?.[0] === q && near[1] === i) || undefined} onPointerEnter={() => setNear([q as 0 | 1, i])} onPointerLeave={() => setNear(null)} style={{ "--size": Math.sqrt(x.amount / most), "--at": x.amount / most } as CSSProperties}>
                <span className="money-sum">{fmtMoney(x.amount)}</span>
                <span className="money-name">{x.name}</span>
              </li>
            ))}
          </ul>
        ))}
      </div>
      <p className="money-note">
        {who} Every line of light is {fmtMoney(made.unit)}.
      </p>
    </section>
  );
}
