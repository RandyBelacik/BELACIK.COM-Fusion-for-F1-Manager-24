"use client";

import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { fmtPoints } from "@/lib/format";
import { runAt } from "@/lib/core/run";
import type { Duel, Scene } from "@/lib/core/story";
import { Course, useReel } from "./arena-view";
import { secondsOf, type Reel } from "./reel";

const times = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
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

/** The two at the top of a season, under their picture: every round of it, to be taken by hand. The race that is on stands where the verdict will be. */
export function Rivals({ duel, name, reel, seek, still }: { duel: Duel; name: (node: number) => string; reel: Reel; /** Without it the page itself moves the picture on. */ seek?: (u: number) => void; still?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const run = duel.run;
  useReel(reel, () => {
    const el = root.current;
    if (!el || !run) return;
    const x = runAt(run, reel.run === run ? (reel.u ?? run.steps.length) : run.steps.length);
    const film = el.closest<HTMLElement>("[data-film]")!;
    film.dataset.over = String(x.done >= run.steps.length);
    put(film.querySelector("[data-round]"), x.done >= run.steps.length ? "" : x.part > 0.35 ? x.to.label : x.from ? x.from.label : `${name(duel.sides[0].node)} against ${name(duel.sides[1].node)}`);
  });
  return (
    <div ref={root} className="film-duel">
      <p className="sr-only">{duel.sides.map((x) => `${name(x.node)}: ${x.place != null ? `P${x.place}, ` : ""}${fmtPoints(x.points)} points, ${times(x.wins, "win")}, ${times(x.podiums, "podium")}`).join(". ")}.</p>
      {run && seek && <Course run={run} reel={reel} rounds={duel.rounds} seek={seek} playing={false} still={!!still} />}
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
export function Show({ reel, scenes, name, at, go, close, playing, setPlaying, still, seek, who }: { reel: Reel; /** Whom the scene is about. */ who: { name: string; color: string }[]; /** Goes to a step of the run of this scene. */ seek: (u: number) => void; scenes: Scene[]; name: (node: number) => string; at: number; go: (i: number) => void; close: () => void; playing: boolean; setPlaying: (on: boolean) => void; still: boolean }) {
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
  return (
    <section ref={root} tabIndex={-1} data-film className="core-show" aria-label="Guided show" data-idle={idle || undefined} data-over={still ? "true" : undefined}>
      <div key={s.id} className="core-scene" data-duel={s.duel ? "" : undefined} style={who[0] && ({ "--hue": who[0].color } as CSSProperties)} aria-live="polite">
        <p className="film-kind">{s.head}</p>
        <div className="film-title">
          <h2><Rising text={s.title} /></h2>
          {s.duel?.run && !still && <p aria-hidden data-round />}
        </div>
        {s.duel ? <Rivals duel={s.duel} name={name} reel={reel} seek={seek} still={still} /> : s.figure && <p className="film-figure"><Figure text={s.figure} reel={reel} seconds={s.id === "start" ? 6 : 1.9} /></p>}
        {who.length > 0 && !who.some((x) => s.title.includes(x.name)) && <p className="film-who">{who.map((x) => <span key={x.name} style={{ "--hue": x.color } as CSSProperties}>{x.name}</span>)}</p>}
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
