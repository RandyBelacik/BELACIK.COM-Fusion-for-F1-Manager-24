"use client";

import Link from "next/link";
import { useId, useState, type CSSProperties } from "react";
import { teamColor } from "@/lib/color";
import "./stage-people.css";

export type StreamLine = { id: number; name: string; href: string | null; color: string | null; share: number[] };
export type StreamRace = { year: number; round: number; href: string };

const [W, H] = [1000, 360];
const pct = (x: number) => (x > 0 && x < 0.005 ? "<1%" : `${Math.round(x * 100)}%`);

/** Who took the points: every band is a side, as wide as its share. The mouse, or the arrow keys, read one race; without it the newest one stands beside the bands. */
export function PointStream({ title, lines, races, rest }: { title: string; lines: StreamLine[]; races: StreamRace[]; /** How many stand together in the last band. */ rest: number }) {
  const [on, setOn] = useState<number | null>(null);
  const [lit, setLit] = useState<number | null>(null);
  const id = useId();
  const n = races.length;
  if (n < 2) return null;
  const at = on ?? n - 1;
  const x = (i: number) => (i / (n - 1)) * W;
  // The bands from top to bottom, each beginning where the one above it ends.
  const tops: number[][] = [races.map(() => 0)];
  for (const l of lines) tops.push(tops.at(-1)!.map((y, i) => y + l.share[i]));
  /** From race to race in a soft curve that never leaves the two heights it joins. */
  const curve = (ys: number[], back = false) => {
    const p = ys.map((y, i): [number, number] => [x(i), y * H]);
    if (back) p.reverse();
    return p.map(([a, b], i) => (i ? `C${((p[i - 1][0] + a) / 2).toFixed(1)} ${p[i - 1][1].toFixed(1)} ${((p[i - 1][0] + a) / 2).toFixed(1)} ${b.toFixed(1)} ${a.toFixed(1)} ${b.toFixed(1)}` : `${a.toFixed(1)} ${b.toFixed(1)}`)).join("");
  };
  const seasons = races.flatMap((r, i) => (i === 0 || races[i - 1].year !== r.year ? [i] : []));
  const move = (e: { currentTarget: Element; clientX: number }) => { const b = e.currentTarget.getBoundingClientRect(); setOn(Math.round(Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) * (n - 1))); };
  const race = races[at];
  return (
    <section className="stream" aria-labelledby={id}>
      <header>
        <h2 id={id}>{title}</h2>
        <p>Share of all points over the last five race weekends of the season. The wider a band, the more of them.</p>
      </header>
      <div className="stream-in">
        <div
          className="stream-art" tabIndex={0} role="slider" aria-label="Race" aria-valuemin={1} aria-valuemax={n} aria-valuenow={at + 1}
          aria-valuetext={`${race.year}, round ${race.round}: ${lines.filter((l) => l.share[at] > 0).map((l) => `${l.name} ${pct(l.share[at])}`).join(", ")}`}
          onPointerMove={move} onPointerDown={move} onPointerLeave={() => setOn(null)} onBlur={() => setOn(null)}
          onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowLeft: -1, Home: -n, End: n }[e.key]; if (d) { e.preventDefault(); setOn(Math.min(n - 1, Math.max(0, at + d))); } }}
        >
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden data-lit={lit != null || undefined}>
            {lines.map((l, k) => (
              <g key={l.id} style={{ "--c": teamColor(l.color), "--i": k } as CSSProperties} data-on={lit === l.id || undefined} data-rest={l.href ? undefined : ""}>
                <path className="stream-band" d={`M${curve(tops[k])}L${curve(tops[k + 1], true)}Z`} />
                <path className="stream-edge" d={`M${curve(tops[k])}`} vectorEffect="non-scaling-stroke" />
              </g>
            ))}
          </svg>
          {seasons.map((i) => <span key={i} className="stream-year" style={{ left: `${(x(i) / W) * 100}%` }}>{races[i].year}</span>)}
          <i aria-hidden className="stream-at" data-on={on != null || undefined} style={{ left: `${(x(at) / W) * 100}%` }} />
        </div>
        <div className="stream-side">
          <p><Link href={race.href} prefetch={false}>{race.year}, round {race.round}</Link></p>
          <ol>
            {lines.map((l) => (
              <li key={l.id} style={{ "--c": teamColor(l.color) } as CSSProperties} data-none={l.share[at] > 0 ? undefined : ""} onPointerEnter={() => setLit(l.id)} onPointerLeave={() => setLit(null)}>
                <i aria-hidden style={{ width: `${l.share[at] * 100}%` }} />
                {l.href ? <Link href={l.href} prefetch={false}>{l.name}</Link> : <span>{l.name}, {rest}</span>}
                <b>{pct(l.share[at])}</b>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
