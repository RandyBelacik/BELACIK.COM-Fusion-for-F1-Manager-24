"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { teamColor } from "@/lib/color";
import { orderAt, pathOf, scaleOf, type RatingData } from "@/lib/rating";

/** Lines drawn strong, and places in the list beside them. */
const [STRONG, PLACES] = [5, 8];

/**
 * The rating of everyone after every race. The drawing is made once, on the server, and never painted again by itself: it is uncovered by
 * moving two boxes against each other, which the browser does without drawing anything. The pointer or the slider goes back to any race.
 */
export function RatingChart({ data, view }: { data: RatingData; view: string }) {
  const n = data.races.length;
  const [set, setSet] = useState(n);
  const [over, setOver] = useState<number | null>(null);
  const [who, setWho] = useState<number | null>(null);
  const k = over ?? set;
  const { paths, scale } = useMemo(() => { const s = scaleOf(data); return { scale: s, paths: data.lines.map((l) => pathOf(data, l, s.y)) }; }, [data]);
  const order = useMemo(() => orderAt(data, k), [data, k]);
  const strong = new Set(order.slice(0, STRONG).map((o) => o.i));
  const at = (e: PointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(); return Math.max(1, Math.min(n, Math.round(((e.clientX - b.left) / b.width) * n))); };
  const share = k / n;
  const hue = (i: number) => teamColor(data.lines[i].color);
  const drawn = data.lines.map((_, i) => i).sort((a, b) => Number(a === who) - Number(b === who) || Number(strong.has(a)) - Number(strong.has(b)) || b - a);
  return (
    <div className="pr-chart">
      <div className="pr-plot">
        <div className="pr-scale" aria-hidden>{scale.ticks.map((v) => <span key={v} data-zero={v === data.zero || undefined} style={{ top: `${scale.y(v) * 100}%` }}>{v}</span>)}</div>
        <div className="pr-field" onPointerMove={(e) => (e.buttons && e.pointerType !== "mouse" ? setSet(at(e)) : e.pointerType === "mouse" && setOver(at(e)))} onPointerLeave={() => setOver(null)} onClick={(e) => setSet(at(e as unknown as PointerEvent<HTMLElement>))}>
          <div className="pr-uncover"><div>
            {data.years.map((y, i) => <i key={y.year} className="pr-year" style={{ left: `${(y.at / n) * 100}%`, width: `${(((data.years[i + 1]?.at ?? n) - y.at) / n) * 100}%` }}><b>{y.year}</b></i>)}
            <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden data-one={who != null || undefined}>
              {drawn.map((i) => <g key={data.lines[i].id} style={{ stroke: hue(i) }} data-strong={strong.has(i) || undefined} data-on={i === who || undefined}><path className="pr-glow" d={paths[i]} /><path d={paths[i]} /></g>)}
            </svg>
            <div className="pr-later" style={{ transform: `scaleX(${1 - share})` }} />
            <div className="pr-now" style={{ transform: `translateX(${share * 100}%)` }}>
              {order.slice(0, STRONG).map(({ i, v }) => <u key={data.lines[i].id} style={{ top: `${scale.y(v) * 100}%`, background: hue(i) }} />)}
            </div>
          </div></div>
        </div>
        <input className="pr-scrub no-print" type="range" min={1} max={n} value={k} aria-label="Race" aria-valuetext={`After ${data.races[k - 1]}`} onChange={(e) => { setOver(null); setSet(Number(e.target.value)); }} style={{ "--at": `${((k - 1) / Math.max(1, n - 1)) * 100}%` } as CSSProperties} />
      </div>
      <div className="pr-order">
        <p><span>After race {k} of {n}</span>{data.races[k - 1]}</p>
        <ol style={{ "--places": Math.min(PLACES, data.lines.length) } as CSSProperties} onPointerLeave={() => setWho(null)}>
          {order.map(({ i, v }, p) => p < PLACES && (
            <li key={data.lines[i].id} style={{ transform: `translateY(${p * 100}%)` }}>
              <Link href={`/drivers/${data.lines[i].id}?season=${view}`} title={data.lines[i].name} onPointerEnter={() => setWho(i)} onFocus={() => setWho(i)} onBlur={() => setWho(null)}>
                <span>{p + 1}</span><i style={{ background: hue(i) }} /><b>{data.lines[i].short}</b><em>{Math.round(v).toLocaleString("en-GB")}</em>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
