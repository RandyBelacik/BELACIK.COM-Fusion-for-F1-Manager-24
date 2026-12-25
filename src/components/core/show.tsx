"use client";

import { ChevronLeft, ChevronRight, Clapperboard, Pause, Play, Repeat, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { nPoints } from "@/lib/format";
import { runAt } from "@/lib/core/run";
import { FILM_PARTS, takesOf, type Film } from "@/lib/core/film";
import { fieldPoints, fieldRound } from "@/lib/core/field";
import { ARRIVES } from "@/lib/core/score";
import type { Duel, Scene } from "@/lib/core/story";
import { Course, SoundButton, useReel } from "./arena-view";
import { secondsOf, type Reel } from "./reel";

const times = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const put = (el: Element | null | undefined, text: string) => { if (el && el.textContent !== text) el.textContent = text; };

/** Words that rise out of the line they stand on, one after the other. */
function Rising({ text }: { text: string }) {
  return text.split(" ").map((w, i) => <span key={i} className="film-word" style={{ "--i": i } as CSSProperties}><span>{w}</span>{" "}</span>);
}

/** A plain count is counted up quickly to what it is. Anything else, a time, a place or a share, stands there as it is: half way it would say something that is not true. */
function Figure({ text, reel, seconds, from, of }: { text: string; reel: Reel; seconds: number; /** The second at which the picture stands: before it no figure is shown. */ from: number; /** The figure at a second, where the picture itself counts it. */ of?: (s: number) => number }) {
  const el = useRef<HTMLSpanElement>(null);
  const m = /^\+?\d[\d,]*(?:\.\d+)?|(?<=^\D*)\d[\d,]*(?:\.\d+)?/.exec(text);
  const end = m ? Number(m[0].replaceAll(",", "")) : 0;
  const counts = /^\d[\d,]* (races|wins|titles|points|cars|rounds)$/.test(text);
  useReel(reel, () => {
    if (!m || !counts || !el.current) return;
    const x = reel.share ? Math.min(1, of ? of(reel.s) / Math.max(1, end) : (reel.s - from) / Math.min(1.4, Math.max(0.3, seconds - from))) : 1;
    el.current.closest<HTMLElement>(".film-figure")?.toggleAttribute("data-wait", x <= 0);
    put(el.current, x >= 1 ? m[0] : (of ? Math.floor(end * Math.max(0, x)) : Math.round(end * (1 - (1 - Math.max(0, x)) ** 3))).toLocaleString("en-GB"));
  });
  // A place at the grid and one at the flag, or two ages, are read as one.
  if (!m || end < 2 && !/^[+\d]/.test(text) || /^P\d|^\d+ and \d+$/.test(text)) return <>{text}</>;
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
    put(film.querySelector("[data-round]"), x.done >= run.steps.length ? "" : x.part > 0.02 ? x.to.label : x.from ? x.from.label : `${name(duel.sides[0].node)} against ${name(duel.sides[1].node)}`);
  });
  return (
    <div ref={root} className="film-duel">
      <p className="sr-only">{duel.sides.map((x) => `${name(x.node)}: ${x.place != null ? `P${x.place}, ` : ""}${nPoints(x.points)}, ${times(x.wins, "win")}, ${times(x.podiums, "podium")}`).join(". ")}.</p>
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
        <button key={x.id} type="button" title={x.act ? `${x.act}: ${x.title}` : x.title} data-first={(i > 0 && x.act !== scenes[i - 1].act) || undefined} aria-label={`Scene ${i + 1}: ${x.title}`} aria-current={i === at ? "step" : undefined} data-state={i < at ? "done" : i === at ? "now" : undefined} style={{ flexGrow: secondsOf(x) }} onClick={() => go(i)}>
          <i>{i === at && <b ref={fill} />}</i>
        </button>
      ))}
    </span>
  );
}

/** Light and lens of the picture; in the show also its camera, pace, frame and words. */
export function FilmLook({ look, set, show }: { look: Film; set: (f: Film) => void; show?: boolean }) {
  return FILM_PARTS.filter((p) => show || !p.show).map((p) => (
    <div key={p.id} className="film-part">
      <span id={`film-${p.id}`}>{p.label}</span>
      <span role="group" aria-labelledby={`film-${p.id}`} className="core-styles">
        {p.list.map((x) => <button key={x.id} type="button" title={x.says} data-light={p.id === "light" ? x.id : undefined} aria-pressed={look[p.id] === x.id} onClick={() => set({ ...look, [p.id]: x.id })}>{x.label}</button>)}
      </span>
    </div>
  ));
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * The guided show: the career as a film. Each scene has a move of the camera, words over the picture and figures that are counted up
 * in step with its lights. It waits while paused, and under reduced motion it is a row of still pictures. The controls go while nobody
 * touches anything, and come back with the pointer, a finger or the keyboard.
 */
export function Show({ heard, setHeard, ambient, reel, scenes, name, at, go, close, playing, setPlaying, still, seek, who, look, setLook, lands }: { /** The second at which everything the scene is about has come on. */ lands: number; heard: boolean; setHeard: (on: boolean) => void; /** It runs by itself, with few words and without an end. */ ambient?: boolean; look: Film; setLook: (f: Film) => void; reel: Reel; /** Whom the scene is about. */ who: { name: string; color: string }[]; /** Goes to a step of the run of this scene. */ seek: (u: number) => void; scenes: Scene[]; name: (node: number) => string; at: number; go: (i: number) => void; close: () => void; playing: boolean; setPlaying: (on: boolean) => void; still: boolean }) {
  const s = scenes[at];
  const root = useRef<HTMLElement>(null);
  const [idle, setIdle] = useState(false);
  const [open, setOpen] = useState(false);
  /** After the last scene the first one follows. */
  const [again, setAgain] = useState(!!ambient);
  const left_ = useRef<HTMLSpanElement>(null);
  const lengths = scenes.map((x) => secondsOf(x) * takesOf(look));
  const after = lengths.slice(at + 1).reduce((a, x) => a + x, 0);
  const all = lengths[at] ?? 0;
  const run = playing && !still;
  // The keys work at once, and the first step of the Tab key leads to the controls.
  useEffect(() => root.current?.focus({ preventScroll: true }), []);
  // One scene leads to the next once: the reel tells of its end until the next one has begun.
  const left = useRef(-1);
  useEffect(() => { left.current = -1; }, [at]);
  useReel(reel, () => { if (left_.current) put(left_.current, clock(after + all * (1 - reel.share)));
    if (run && !open && reel.share >= 1 && (again || at < scenes.length - 1) && left.current !== at) { left.current = at; go((at + 1) % scenes.length); } });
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
      else if (e.key === "Escape") { if (open) setOpen(false); else close(); }
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [at, go, close, open, scenes.length]);
  return (
    <section ref={root} tabIndex={-1} data-film className="core-show" aria-label="Guided show" data-idle={(idle && !open) || undefined} data-frame={look.frame} data-words={ambient && look.words === "all" ? "few" : look.words} data-over={still ? "true" : undefined}>
      <div key={s.id} className="core-scene" data-duel={s.duel ? "" : undefined} style={who[0] && ({ "--hue": who[0].color } as CSSProperties)} aria-live="polite">
        <p className="film-kind">{s.act && !s.head.startsWith(s.act) && s.act !== s.head && <b>{s.act}</b>}{s.head}</p>
        <div className="film-title">
          <h2><Rising text={s.title} /></h2>
          {s.duel?.run && !still && <p aria-hidden data-round />}
        </div>
        {s.duel ? <Rivals duel={s.duel} name={name} reel={reel} seek={seek} still={still} /> : s.figure && <p className="film-figure" data-long={(!/^\d[\d,.]* /.test(s.figure) && s.figure.length > 8) || /^\d+ and/.test(s.figure) || undefined}><Figure text={s.figure} reel={reel} seconds={lands} from={s.id === "start" ? 0.3 : ARRIVES - 0.3} of={s.field && ((t) => fieldPoints(s.field!.sides[0].points, fieldRound(s.field!, t)))} /></p>}
        {who.length > 0 && !who.some((x) => s.title.includes(x.name)) && <p className="film-who">{who.map((x) => <span key={x.name} style={{ "--hue": x.color } as CSSProperties}>{x.name}</span>)}</p>}
        <p className="film-text">{s.text}</p>
      </div>
      {open && <section className="film-look" aria-label="Look of the film"><FilmLook look={look} set={setLook} show /></section>}
      <div className="core-show-bar">
        <button type="button" className="core-play" aria-label="Scene before" disabled={at === 0} onClick={() => go(at - 1)}><ChevronLeft className="size-4" /></button>
        {!still && <button type="button" className="core-play" aria-label={playing ? "Pause the show" : "Let the show run"} onClick={() => setPlaying(!playing)}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</button>}
        <button type="button" className="core-play" aria-label="Next scene" disabled={at === scenes.length - 1} onClick={() => go(at + 1)}><ChevronRight className="size-4" /></button>
        <span className="core-val" aria-label={`Scene ${at + 1} of ${scenes.length}`}>{at + 1} / {scenes.length}</span>
        {!still && <span className="core-val max-sm:hidden" title="Time that is left"><span aria-hidden ref={left_} /></span>}
        <Chapters scenes={scenes} at={at} go={go} reel={reel} run={run} />
        {!still && scenes.length > 1 && <button type="button" className="core-play max-sm:hidden" aria-pressed={again} aria-label="Begin again after the last scene" title="Begin again after the last scene" onClick={() => setAgain(!again)}><Repeat className="size-4" /></button>}
        {!still && <SoundButton heard={heard} setHeard={setHeard} className="core-play" />}
        <button type="button" className="core-play" aria-expanded={open} aria-label="Light, lens, camera and pace" title="Light, lens, camera and pace" onClick={() => setOpen(!open)}><Clapperboard className="size-4" /></button>
        <button type="button" className="core-play" aria-label="End the show" onClick={close}><X className="size-4" /></button>
      </div>
    </section>
  );
}
