"use client";

import { useEffect, useRef, type RefObject } from "react";
import { championshipOn } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import type { Run } from "@/lib/core/run";
import { melodyOf, notesOf, tone, toneOf } from "@/lib/core/score";
import type { Scene } from "@/lib/core/story";
import { useStored } from "@/lib/use-stored";
import type { Reel } from "./reel";
import { createSound, type Sound } from "./sound";

const parse = (raw: unknown, fallback: boolean) => (typeof raw === "boolean" ? raw : fallback);
/** A lead of so many points or more is the highest tone of a replay. */
const FAR = 100;

/** Lets the Core be heard: runs, scenes of the show and the replay. Off until it is turned on; this browser remembers it. */
export function useSound({ core, reel, scene, sceneAt, run, playing, replay }: { core: Core; reel: Reel; scene: Scene | null; sceneAt: number; run: Run | null; /** Whether the show or the run goes on. */ playing: boolean; /** The race day a replay stands at. */ replay: number | null }): { on: boolean; set: (on: boolean) => void; sound: RefObject<Sound | null> } {
  const [on, set] = useStored("core:sound", false, parse);
  const sound = useRef<Sound | null>(null);
  useEffect(() => {
    if (!on) return void sound.current?.set(false);
    (sound.current ??= createSound()).set(true);
  }, [on]);
  useEffect(() => () => { sound.current?.end(); sound.current = null; }, []);
  // A run: one note for each race as it is finished. Whoever takes the run by hand hears only what is one step further.
  useEffect(() => {
    if (!on || !run) return;
    const notes = notesOf(run);
    let done = Math.floor(reel.u ?? 0);
    return reel.hear(() => {
      const now = reel.run === run ? Math.floor((reel.u ?? 0) + 1e-6) : done;
      if (now === done + 1 && notes[done]) sound.current?.note(notes[done]);
      done = now;
    });
  }, [on, run, reel]);
  // A scene: a low tone that climbs from scene to scene, and the results it is about as a melody once its shape stands.
  useEffect(() => {
    const s = sound.current;
    if (!on || !s || !scene || !playing) return void s?.under(null);
    s.under(tone(sceneAt % 5));
    const notes = scene.duel?.run ? [] : melodyOf(core, scene.refs, scene.nodes);
    const each = Math.min(0.24, 4.5 / Math.max(1, notes.length));
    // The clock of the scene decides, so that a pause keeps the melody.
    let i = 0;
    const off = notes.length ? reel.hear(() => { while (i < notes.length && reel.s >= 2.7 + i * each) { if (reel.s < 3.2 + i * each) s.note(notes[i], 0, 0.6); i++; } }) : undefined;
    return () => off?.();
  }, [on, core, scene, sceneAt, playing, reel]);
  useEffect(() => { if (!scene) sound.current?.under(null); }, [scene]);
  // A replay: at each new day of a race the lead of the championship.
  const was = useRef<{ day: number; leader: number } | null>(null);
  useEffect(() => {
    if (!on || replay == null) return void (was.current = null);
    const top = championshipOn(core, replay)?.drivers;
    if (!top?.length) return;
    const now = { day: replay, leader: top[0].key };
    if (was.current && was.current.day < replay) sound.current?.note({ hz: toneOf((top[0].points - (top[1]?.points ?? 0)) / FAR), side: 0, turn: was.current.leader !== now.leader }, 0, 0.7);
    was.current = now;
  }, [on, core, replay]);
  return { on, set, sound };
}
