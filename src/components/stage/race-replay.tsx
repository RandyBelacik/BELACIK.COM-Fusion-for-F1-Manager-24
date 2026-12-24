"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { raceMarks, raceMoment, type RaceRun } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { fmtRaceTime } from "@/lib/format";
import { RaceLight, turnsOf } from "./race-light";

/** Seconds of the film from the lights to the flag. */
const FILM = 17;
/** How fast the film runs at each moment: it gathers way after the lights and slows down to the line. */
const rush = (u: number) => Math.min(1, 0.16 + u * 12) * Math.min(1, 0.12 + (1 - u) * 6);
const whole = Array.from({ length: 400 }, (_, i) => 1 / 400 / rush((i + 0.5) / 400)).reduce((a, b) => a + b, 0);
const onward = (u: number, seconds: number) => Math.min(1, u + (rush(u) * whole * seconds) / FILM);

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off";

/**
 * A race from the lights to the flag in seconds. Stored are the grid, the finish, every car's own time and laps and the laps of its
 * stops; between them each car keeps its average pace, and the order says so. It rests at the finish.
 */
export function RaceReplay({ run, label }: { run: RaceRun; label: string }) {
  const [now, setNow] = useState(1);
  const [plays, setPlays] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef(true);
  useEffect(() => {
    if (still()) return;
    // The picture comes out first, then the lights go out.
    const [reset, go] = [setTimeout(() => setNow(0), 60), setTimeout(() => setPlays(true), 1500)];
    return () => { clearTimeout(reset); clearTimeout(go); };
  }, [run]);
  useEffect(() => {
    const near = new IntersectionObserver(([e]) => { seen.current = e.isIntersecting; });
    near.observe(box.current!);
    return () => near.disconnect();
  }, []);
  useEffect(() => {
    if (!plays) return;
    let [raf, was] = [0, performance.now()];
    const step = (t: number) => {
      const dt = Math.min(0.1, (t - was) / 1000);
      was = t;
      if (seen.current) setNow((u) => onward(u, dt));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [plays]);
  const runs = plays && now < 1;
  const m = raceMoment(run, now);
  const marks = useMemo(() => raceMarks(run), [run]);
  const data = useMemo(() => ({ path: run.path, run, now }), [run, now]);
  const lap = Math.min(run.laps, Math.floor(m.lead) + 1);
  const press = () => { if (runs) setPlays(false); else { if (now >= 1) setNow(0); setPlays(true); } };
  const every = run.laps > 40 ? 10 : 5;
  const half = Math.ceil(run.cars.length / 2);
  const place = new Map(m.order.map((i, n) => [i, n]));
  const [Icon, does] = runs ? [Pause, "Pause"] : now >= 1 ? [RotateCcw, "Play the race again"] : [Play, "Play the race"];
  return (
    <>
      <RaceLight data={data} label={label} />
      <p className="replay-lap" aria-hidden>
        <span>{now >= 1 ? "Finish" : now <= 0 ? "Grid" : "Lap"}</span>
        <b>{lap}</b>
        <span className="num">of {run.laps}</span>
        <span className="num">{fmtRaceTime(now >= 1 ? run.ms : Math.floor((now * run.ms) / 1000) * 1000).replace(/\.000$/, "")}</span>
      </p>
      <section className="replay-order" aria-label="Order of the race">
        <h2>{now >= 1 ? "Finish" : now <= 0 ? "Grid" : "Order at average pace"}</h2>
        <ol style={{ "--rows": run.cars.length, "--half": half } as CSSProperties}>
          {run.cars.map((car, i) => {
            const n = place.get(i)!;
            const x = m.cars[i];
            const gap = m.gaps[i];
            const text = x.out ? car.out : now >= 1 ? car.gap : now <= 0 ? "" : x.stop != null ? `Stop ${(x.stop / 1000).toFixed(1)}` : n === 0 ? "Leads" : gap == null ? "—" : "laps" in gap ? `+${gap.laps} ${gap.laps === 1 ? "lap" : "laps"}` : `+${gap.s.toFixed(1)}`;
            return (
              <li key={car.id} data-state={x.out ? "out" : x.stop != null && now < 1 ? "stop" : n < 3 ? "top" : undefined} style={{ "--n": n, "--r": n % half, "--c": n < half ? 0 : 1, "--team": teamColor(car.color) } as CSSProperties}>
                <Link href={`/drivers/${car.id}`} prefetch={false}>
                  <span className="num">{x.out ? "" : n + 1}</span>
                  <i />
                  <b>{car.short}</b>
                  <span className="num">{text}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>
      <div ref={box} className="replay-bar no-print">
        <button type="button" onClick={press} aria-label={does} title={does}><Icon className="size-5" /></button>
        <div className="replay-line" style={{ "--now": now } as CSSProperties}>
          {marks.stops.map((x) => <i key={x.key} title={x.says} style={{ left: `${x.at * 100}%`, background: teamColor(x.color) }} />)}
          {marks.outs.map((x) => <i key={x.key} title={x.says} className="is-out" style={{ left: `${x.at * 100}%` }} />)}
          {Array.from({ length: Math.floor((run.laps - 1) / every) }, (_, i) => (i + 1) * every).map((n) => <span key={n} className="num" style={{ left: `${(n / run.laps) * 100}%` }}>{n}</span>)}
          <input type="range" min={0} max={1} step="any" value={now} aria-label="Moment of the race" aria-valuetext={now >= 1 ? "The finish" : now <= 0 ? "The grid" : `Lap ${lap} of ${run.laps}`} onChange={(e) => { setPlays(false); setNow(Number(e.target.value)); }} />
        </div>
        <p>
          Every car runs at its average pace from its place on the grid{marks.stops.length ? " and stands still for its stored stops, the ticks" : ""}. Gaps are to scale; one turn here is about {Math.round(run.laps / turnsOf(run))} laps.{marks.outs.length ? " A cross: a car out." : ""}
        </p>
      </div>
    </>
  );
}
