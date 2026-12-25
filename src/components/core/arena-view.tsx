"use client";

import { Orbit, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, type CSSProperties, type RefObject } from "react";
import { fmtPoints } from "@/lib/format";
import type { Core } from "@/lib/core/model";
import { leaders, runAt, type Run } from "@/lib/core/run";
import { inkNow } from "../stage/canvas";
import { drawArena, tonesOf } from "./arena";
import { counted, type Reel } from "./reel";
import { useVolume } from "./use-sound";

/** Follows the reel without a render for every frame. */
export function useReel(reel: Reel, f: () => void) {
  const now = useRef(f);
  useEffect(() => { now.current = f; });
  useEffect(() => { now.current(); return reel.hear(() => now.current()); }, [reel]);
}
export type Room = [x: number, y: number, w: number, h: number];

/** More pixels than this are not worth their time. */
const MOST = 2_600_000;
/** The picture of the arena over the Core. It draws whenever the reel moves on, and once more when its place or the look changes. */
export function Arena({ core, run, reel, rounds, room, canvas, keep = 1 }: { /** How much of its colour the chosen light leaves. */ keep?: number; core: Core; run: Run; reel: Reel; rounds: number; room: RefObject<Room | null>; canvas: RefObject<HTMLCanvasElement | null> }) {
  const draw = useRef<() => void>(() => {});
  useEffect(() => {
    const el = canvas.current!;
    const tones = tonesOf(core, run);
    let ink = inkNow(el);
    let [look, eye]: [[number, number], [number, number]] = [[0, 0], [0, 0]];
    let [w, h, last, gone] = [0, 0, 0, false];
    /** Sharpness as a share of the best, taken down when the frames come too slowly. */
    let [fine, slow] = [1, 0];
    const fit = () => {
      const k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(MOST / Math.max(1, w * h))) * fine;
      [el.width, el.height] = [Math.round(w * k), Math.round(h * k)];
    };
    const began = performance.now();
    draw.current = () => {
      if (!w || !h || gone) return;
      const t = performance.now();
      // Once everything stands, half of the frames are enough.
      if (reel.back >= 1 && t - last < 30) return;
      const dt = Math.min(0.1, (t - last) / 1000);
      if (last && reel.back < 1) slow = t - last > 30 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 14 && fine > 0.45) { [fine, slow] = [fine * 0.75, 0]; fit(); }
      last = t;
      eye = [eye[0] + (look[0] - eye[0]) * Math.min(1, dt * 4), eye[1] + (look[1] - eye[1]) * Math.min(1, dt * 4)];
      drawArena(el, [w, h], ink, eye, (t - began) / 1000, { core, run, tones: ink.paper ? tones.light : tones.dark, u: reel.run === run ? (reel.u ?? run.steps.length) : run.steps.length, back: reel.run === run ? reel.back : 1, ...(reel.run === run && reel.u !== null && reel.u < run.steps.length ? { since: reel.s - reel.before, before: reel.before } : {}), rounds, box: room.current ?? [0, 0, w, h] });
      el.dataset.on = "";
    };
    const size = new ResizeObserver(([e]) => {
      [w, h] = [e.contentRect.width, e.contentRect.height];
      fit();
      last = 0;
      draw.current();
    });
    const looks = new MutationObserver(() => { ink = inkNow(el); last = 0; draw.current(); });
    const move = (e: PointerEvent) => { if (e.pointerType === "mouse") look = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1]; };
    const begin = () => { if (!gone) { ink = inkNow(el); size.observe(el); } };
    Promise.all([`800 40px ${ink.sans}`, `500 12px ${ink.mono}`].map((x) => document.fonts.load(x))).then(begin, begin);
    looks.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look", "data-accent", "data-shine"] });
    window.addEventListener("pointermove", move, { passive: true });
    const off = reel.hear(() => draw.current());
    // The panels beside it come and go: the free place is measured by the stage, a moment later.
    const later = setInterval(() => { if (reel.back >= 1) draw.current(); }, 400);
    return () => { gone = true; off(); clearInterval(later); size.disconnect(); looks.disconnect(); window.removeEventListener("pointermove", move); };
  }, [core, run, reel, rounds, room, canvas]);
  return <canvas ref={canvas} className="core-arena" style={keep < 0.95 ? { filter: `saturate(${keep})` } : undefined} aria-hidden />;
}

const [W, H] = [1000, 40];
/** The lead after every round, as a strip that can be taken by hand: above the line for the first side, below it for the second. */
export function Course({ run, reel, rounds, seek, playing, play, still }: { run: Run; reel: Reel; rounds: number; seek: (u: number) => void; playing: boolean; play?: () => void; still: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const n = run.steps.length;
  const lead = leaders(run);
  const most = Math.max(1, ...run.steps.map(({ points: [a, b] }) => Math.abs(a - b)));
  const wide = W / Math.max(rounds, n);
  const words = (u: number) => { const { points: [a, b], gap } = counted(runAt(run, u)); return u < 1 ? "Before the first race" : `${run.steps[Math.min(n, Math.round(u)) - 1].label}: ${run.names[0]} ${a}, ${run.names[1]} ${b}, ${gap === "level" ? gap : `${gap.slice(1)} points apart`}`; };
  useReel(reel, () => {
    const el = root.current;
    if (!el) return;
    const u = reel.run === run ? (reel.u ?? n) : n;
    el.style.setProperty("--way", String(u / Math.max(rounds, n)));
    const input = el.querySelector("input")!;
    if (document.activeElement !== input || !input.matches(":active")) input.value = String(u);
    const text = words(Math.round(u));
    if (input.getAttribute("aria-valuetext") !== text) input.setAttribute("aria-valuetext", text);
    const no = el.querySelector("[data-no]")!;
    const at = `${Math.floor(u + 1e-6)} / ${Math.max(rounds, n)}`;
    if (no.textContent !== at) no.textContent = at;
  });
  const marks = run.steps.map(({ race, points: [a, b], won }, i) => { const v = ((a - b) / most) * (H / 2 - 3); return <path key={race} data-side={lead[i] ? "b" : "a"} data-won={won >= 0 || undefined} d={`M${(i + 0.5) * wide} ${H / 2}v${-(Math.abs(v) < 1 ? (lead[i] ? -1 : 1) : v)}`} />; });
  return (
    <div ref={root} className="arena-course" style={{ "--n": Math.max(rounds, n) } as CSSProperties}>
      {play && !still && <button type="button" className="core-play" aria-label={playing ? "Pause" : "Run it again"} onClick={play}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</button>}
      <span className="arena-strip">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden><g>{marks}</g><g className="is-run">{marks}</g></svg>
        <input type="range" min={0} max={n} step="any" defaultValue={n} aria-label={`Lead after every ${run.kind === "season" ? "round" : "race weekend"}`} style={{ width: `${(n / Math.max(rounds, n)) * 100}%` }}
          onChange={(e) => seek(Number(e.target.value))}
          onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key]; if (d) { e.preventDefault(); seek(Math.min(n, Math.max(0, Math.round(Number(e.currentTarget.value)) + d))); } }} />
      </span>
      <span data-no className="core-val" aria-hidden />
    </div>
  );
}

/** Lets the Core be heard: a tone for every race. */
export function SoundButton({ heard, setHeard, className }: { heard: boolean; setHeard: (on: boolean) => void; className: string }) {
  const words = heard ? "Turn the sound off" : "Turn the sound on: a tone for every race, the higher the larger the lead or the better the place";
  const [level, setLevel] = useVolume();
  return <span className="core-sound"><button type="button" className={className} aria-pressed={heard} aria-label={heard ? "Turn the sound off" : "Turn the sound on"} title={words} onClick={() => setHeard(!heard)}>{heard ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}</button>{heard && <input type="range" min={0} max={1} step={0.05} value={level} aria-label="Volume" title={`Volume ${Math.round(level * 100)}`} style={{ "--at": level } as CSSProperties} onChange={(e) => setLevel(Number(e.target.value))} />}</span>;
}

/** Under the arena while a duel stands in front: run it again, go to any race, or watch it in the shape of the Core instead. */
export function ArenaBar({ core: inCore, setCore, heard, setHeard, ...course }: { core: boolean; setCore: (on: boolean) => void; heard: boolean; setHeard: (on: boolean) => void } & Parameters<typeof Course>[0]) {
  return (
    <div className="arena-bar">
      {!inCore && <Course {...course} />}
      <SoundButton heard={heard} setHeard={setHeard} className="core-tool" />
      <button type="button" className="core-tool" aria-pressed={inCore} title={inCore ? "The two side by side" : "The two as lights in the shape of the Core"} onClick={() => setCore(!inCore)}><Orbit aria-hidden className="size-3.5" />{inCore ? "Side by side" : "In the Core"}</button>
    </div>
  );
}

/** What the picture shows, for those who do not see it. */
export const sayRun = (run: Run) => { const { points: [a, b], label } = run.steps.at(-1)!; const wins = [0, 1].map((k) => run.steps.filter((x) => x.won === k).length); return `After ${label}: ${run.names[0]} ${fmtPoints(a)} points${run.kind === "season" ? "" : ` and ${wins[0]} wins`}, ${run.names[1]} ${fmtPoints(b)} points${run.kind === "season" ? "" : ` and ${wins[1]} wins`}.`; };
