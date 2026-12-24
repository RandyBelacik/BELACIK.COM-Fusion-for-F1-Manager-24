"use client";

import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { fmtPoints } from "@/lib/format";
import { runAt } from "@/lib/core/run";
import type { Duel, Scene } from "@/lib/core/story";
import { counted, secondsOf, type Reel } from "./reel";

const times = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
/** Follows the reel without a render for every frame. */
function useReel(reel: Reel, f: () => void) {
  const now = useRef(f);
  useEffect(() => { now.current = f; });
  useEffect(() => { now.current(); return reel.hear(() => now.current()); }, [reel]);
}
const put = (el: Element | null | undefined, text: string) => { if (el && el.textContent !== text) el.textContent = text; };

/** Words that rise out of the line they stand on, one after the other. */
function Rising({ text }: { text: string }) {
  return text.split(" ").map((w, i) => <span key={i} className="film-word" style={{ "--i": i } as CSSProperties}><span>{w}</span>{" "}</span>);
}

/** A figure that is counted up to what it is. What stands around the number stays. */
function Figure({ text, reel, seconds }: { text: string; reel: Reel; seconds: number }) {
  const el = useRef<HTMLSpanElement>(null);
  const m = /\d[\d,]*(?:\.\d+)?/.exec(text);
  const end = m ? Number(m[0].replaceAll(",", "")) : 0;
  const digits = m?.[0].split(".")[1]?.length ?? 0;
  useReel(reel, () => {
    if (!m || !el.current) return;
    const x = reel.share ? Math.min(1, reel.s / seconds) : 1;
    put(el.current, x >= 1 ? m[0] : (end * (1 - (1 - x) ** 3)).toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits }));
  });
  if (!m || end < 2) return <>{text}</>;
  return <><span className="sr-only">{text}</span><span aria-hidden>{text.slice(0, m.index)}<span ref={el}>{m[0]}</span><small>{text.slice(m.index + m[0].length)}</small></span></>;
}

const [W, H] = [1000, 120];
/** The two at the top of a season: what both have after every round, in step with their lights in the picture. */
export function Rivals({ duel, name, reel }: { duel: Duel; name: (node: number) => string; reel: Reel }) {
  const root = useRef<HTMLDivElement>(null);
  const run = duel.run;
  const steps = duel.sides[0].course.length;
  const top = Math.max(1, ...duel.sides.flatMap((x) => x.course));
  const rounds = Math.max(duel.rounds, steps);
  const line = (v: number[]) => v.map((p, i) => `L${((i + 1) / rounds) * W} ${H - (p / top) * (H - 8)}`).join("");
  useReel(reel, () => {
    const el = root.current;
    if (!el || !run) return;
    const x = runAt(run, reel.run === run ? (reel.u ?? run.steps.length) : run.steps.length);
    const over = x.done >= run.steps.length;
    const sum = x.points[0] + x.points[1];
    el.style.setProperty("--share", String(sum ? x.points[0] / sum : 0.5));
    el.style.setProperty("--way", String((x.done + x.part) / rounds));
    el.closest<HTMLElement>("[data-film]")!.dataset.over = String(over);
    [0, 1].forEach((k) => {
      put(el.querySelector(`[data-points="${k}"]`), counted(x.points[k], x.to.points[k]));
      const place = over ? null : x.from?.place[k];
      put(el.querySelector(`[data-place="${k}"]`), run.kind === "season" ? "" : over ? (duel.sides[k].place ? `P${duel.sides[k].place}` : "") : place ? `P${place}` : x.from ? "—" : "");
      const li = el.querySelector<HTMLElement>(`li[data-k="${k}"]`)!;
      const hot = !over && x.from?.won === k && x.part < 0.6;
      if ("hot" in li.dataset !== hot) { if (hot) li.dataset.hot = ""; else delete li.dataset.hot; }
    });
    const gap = x.points[0] - x.points[1];
    put(el.querySelector("[data-gap]"), Math.abs(gap) < 0.05 ? "level" : `+${counted(Math.abs(gap), Math.abs(x.to.points[0] - x.to.points[1]))}`);
    put(el.closest("[data-film]")!.querySelector("[data-round]"), over ? "" : x.done ? run.steps[x.done - 1].label : name(duel.sides[0].node) + " against " + name(duel.sides[1].node));
    put(el.querySelector("[data-no]"), `${x.done} / ${rounds}`);
  });
  return (
    <div ref={root} className="film-duel">
      <ul>
        {duel.sides.map((x, k) => (
          <li key={x.node} data-k={k} data-side={k ? "b" : "a"}>
            <span className="film-points"><span className="sr-only">{fmtPoints(x.points)} points</span><b aria-hidden data-points={k}>{fmtPoints(x.points)}</b></span>
            <span className="film-who"><b>{name(x.node)}</b><span>{x.team}, {times(x.wins, "win")}, {times(x.podiums, "podium")}</span></span>
            <span className="film-place">{x.place != null && <span className="sr-only">P{x.place}</span>}<span aria-hidden data-place={k}>{x.place != null && `P${x.place}`}</span></span>
          </li>
        ))}
        <li className="film-pull" aria-hidden><i /><i /><em data-gap>{duel.gap ? `+${fmtPoints(duel.gap)}` : "level"}</em></li>
      </ul>
      {steps > 1 && (
        <figure className="film-course">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Points after each round: ${duel.sides.map((x) => `${name(x.node)} ${fmtPoints(x.points)}`).join(", ")}`}>
            <path className="film-axis" d={`M0 ${H - 0.5}H${W}`} />
            {run?.steps.map((x, i) => x.won >= 0 && <path key={x.race} className="film-win" data-side={x.won ? "b" : "a"} d={`M${((i + 1) / rounds) * W} ${H}V${H - (duel.sides[x.won].course[i] / top) * (H - 8)}`} />)}
            {[1, 0].map((k) => <path key={k} data-side={k ? "b" : "a"} d={`M0 ${H}${line(duel.sides[k].course)}`} />)}
          </svg>
          <figcaption aria-hidden><span>Points round by round, upright lines: races won</span><span data-no>{steps} / {rounds}</span></figcaption>
        </figure>
      )}
    </div>
  );
}

/** One segment of the bar for each scene, as long as the scene. The one that runs fills up. */
function Chapters({ scenes, at, go, reel, run }: { scenes: Scene[]; at: number; go: (i: number) => void; reel: Reel; run: boolean }) {
  const fill = useRef<HTMLElement>(null);
  useReel(reel, () => { if (fill.current) fill.current.style.scale = `${run ? reel.share : 1} 1`; });
  return (
    <span className="film-chapters" role="group" aria-label="Scenes">
      {scenes.map((x, i) => (
        <button key={x.id} type="button" title={x.title} aria-label={`Scene ${i + 1}: ${x.title}`} aria-current={i === at ? "step" : undefined} data-state={i < at ? "done" : i === at ? "now" : undefined} style={{ flexGrow: secondsOf(x) }} onClick={() => go(i)}>
          <i>{i === at && <b ref={fill} />}</i>
        </button>
      ))}
    </span>
  );
}

/**
 * The guided show: the career as a film. Each scene has a move of the camera, words over the picture and figures that are counted up
 * in step with its lights. It waits while paused, and under reduced motion it is a row of still pictures. The controls go while nobody
 * touches anything, and come back with the pointer, a finger or the keyboard.
 */
export function Show({ reel, scenes, name, at, go, close, playing, setPlaying, still }: { reel: Reel; scenes: Scene[]; name: (node: number) => string; at: number; go: (i: number) => void; close: () => void; playing: boolean; setPlaying: (on: boolean) => void; still: boolean }) {
  const s = scenes[at];
  const root = useRef<HTMLElement>(null);
  const [idle, setIdle] = useState(false);
  const run = playing && !still;
  // The keys work at once, and the first step of the Tab key leads to the controls.
  useEffect(() => root.current?.focus({ preventScroll: true }), []);
  // One scene leads to the next once: the reel tells of its end until the next one has begun.
  const left = useRef(-1);
  useEffect(() => { left.current = -1; }, [at]);
  useReel(reel, () => { if (run && reel.share >= 1 && at < scenes.length - 1 && left.current !== at) { left.current = at; go(at + 1); } });
  useEffect(() => {
    if (!run) return;
    let t = setTimeout(() => setIdle(true), 3200);
    const sign = () => { clearTimeout(t); setIdle(false); t = setTimeout(() => setIdle(true), 3200); };
    for (const e of ["pointermove", "pointerdown", "keydown"] as const) window.addEventListener(e, sign, { passive: true });
    return () => { clearTimeout(t); setIdle(false); for (const e of ["pointermove", "pointerdown", "keydown"] as const) window.removeEventListener(e, sign); };
  }, [run]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The search and other dialogs may open over the show; their keys are theirs.
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || (e.target as Element | null)?.closest?.("input, textarea, select")) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") go(Math.min(scenes.length - 1, at + 1));
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(Math.max(0, at - 1));
      else if (e.key === "Escape") close();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [at, go, close, scenes.length]);
  const year = s.duel ? /^\d{4}/.exec(s.head)?.[0] : undefined;
  return (
    <section ref={root} tabIndex={-1} data-film className="core-show" aria-label="Guided show" data-idle={idle || undefined} data-over={still ? "true" : undefined}>
      {year && <p key={year} aria-hidden className="film-year">{year}</p>}
      <div key={s.id} className="core-scene" data-duel={s.duel ? "" : undefined} aria-live="polite">
        <p className="film-kind">{s.head}</p>
        <div className="film-title">
          <h2><Rising text={s.title} /></h2>
          {s.duel?.run && !still && <p aria-hidden data-round />}
        </div>
        {s.duel ? <Rivals duel={s.duel} name={name} reel={reel} /> : s.figure && <p className="film-figure"><Figure text={s.figure} reel={reel} seconds={s.id === "start" ? 6 : 1.9} /></p>}
        <p className="film-text">{s.text}</p>
      </div>
      <div className="core-show-bar">
        <button type="button" className="core-play" aria-label="Scene before" disabled={at === 0} onClick={() => go(at - 1)}><ChevronLeft className="size-4" /></button>
        {!still && <button type="button" className="core-play" aria-label={playing ? "Pause the show" : "Let the show run"} onClick={() => setPlaying(!playing)}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</button>}
        <button type="button" className="core-play" aria-label="Next scene" disabled={at === scenes.length - 1} onClick={() => go(at + 1)}><ChevronRight className="size-4" /></button>
        <span className="core-val" aria-label={`Scene ${at + 1} of ${scenes.length}`}>{at + 1} / {scenes.length}</span>
        <Chapters scenes={scenes} at={at} go={go} reel={reel} run={run} />
        <button type="button" className="core-play" aria-label="End the show" onClick={close}><X className="size-4" /></button>
      </div>
    </section>
  );
}
