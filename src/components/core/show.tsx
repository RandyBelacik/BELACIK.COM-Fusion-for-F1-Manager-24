"use client";

import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Scene } from "@/lib/core/story";

const SECONDS = 8;

/** The guided show: one scene after the other, words over the picture. It waits while paused, and never runs by itself under reduced motion. */
export function Show({ scenes, at, go, close, playing, setPlaying, still }: { scenes: Scene[]; at: number; go: (i: number) => void; close: () => void; playing: boolean; setPlaying: (on: boolean) => void; still: boolean }) {
  const s = scenes[at];
  const next = useRef<HTMLButtonElement>(null);
  const run = playing && !still;
  useEffect(() => next.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (!run || at >= scenes.length - 1) return;
    const t = setTimeout(() => go(at + 1), SECONDS * 1000);
    return () => clearTimeout(t);
  }, [run, at, scenes.length, go]);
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
    <section className="core-show" aria-label="Guided show">
      <div key={s.id} className="core-scene" aria-live="polite">
        <p className="core-kind">{s.head}</p>
        <h2>{s.title}</h2>
        {s.figure && <p className="core-scene-figure">{s.figure}</p>}
        <p className="core-scene-text">{s.text}</p>
      </div>
      <div className="core-show-bar">
        <button type="button" className="core-play" aria-label="Scene before" disabled={at === 0} onClick={() => go(at - 1)}><ChevronLeft className="size-4" /></button>
        {!still && <button type="button" className="core-play" aria-label={playing ? "Pause the show" : "Let the show run"} onClick={() => setPlaying(!playing)}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</button>}
        <button ref={next} type="button" className="core-play" aria-label="Next scene" disabled={at === scenes.length - 1} onClick={() => go(at + 1)}><ChevronRight className="size-4" /></button>
        <span className="core-val" aria-label={`Scene ${at + 1} of ${scenes.length}`}>{at + 1} / {scenes.length}</span>
        <span aria-hidden className="core-show-dots">
          {scenes.map((x, i) => <i key={x.id} data-state={i < at ? "done" : i === at ? "now" : undefined}>{i === at && run && <b style={{ animationDuration: `${SECONDS}s` }} />}</i>)}
        </span>
        <button type="button" className="core-play" aria-label="End the show" onClick={close}><X className="size-4" /></button>
      </div>
    </section>
  );
}
