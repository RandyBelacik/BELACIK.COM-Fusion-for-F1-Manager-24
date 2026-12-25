"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { championshipOn } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import type { Run } from "@/lib/core/run";
import { CHORDS, dayHeard, HOME_CHORD, toneOf, type Note } from "@/lib/core/score";
import type { Scene } from "@/lib/core/story";
import { useHeard } from "@/lib/heard";
import { useStored } from "@/lib/use-stored";
import { cuesOf } from "./cues";
import type { Beat, Reel } from "./reel";
import { createSound, type Sound } from "./sound";

const parseLevel = (raw: unknown, fallback: number) => (typeof raw === "number" && raw >= 0 && raw <= 1 ? raw : fallback);
/** A lead of so many points or more is the highest tone of a replay. */
const FAR = 100;
/** How loud the chord under a Core at rest is, against that under a scene. */
const REST = 0.3;
/** Seconds that are handed over ahead of the picture, so that a slow frame does not delay a tone. */
const AHEAD = 0.22;
/** From the drawing of a frame to its light on the screen. */
const SHOWN = 0.02;

export const useVolume = () => useStored("core:volume", 0.8, parseLevel);

/** Lets the Core be heard: runs, scenes of the show and the replay. Off until it is turned on; this browser remembers it. */
export function useSound({ core, reel, scene, sceneAt, run, beat, playing, replay, shape }: { /** The place of the shape in the list: at rest every shape has a chord of its own. */ shape: number; core: Core; reel: Reel; scene: Scene | null; sceneAt: number; run: Run | null; /** How the run is told. */ beat: Beat | undefined; /** Whether the show or the run goes on. */ playing: boolean; /** The race day a replay stands at. */ replay: number | null }): { on: boolean; set: (on: boolean) => void; sound: RefObject<Sound | null>; /** One tone at once, for something that was touched. */ touch: (n: Note) => void } {
  const [on, set] = useHeard();
  const [level] = useVolume();
  const sound = useRef<Sound | null>(null);
  useEffect(() => {
    if (!on) return void sound.current?.set(false);
    (sound.current ??= createSound()).set(true);
  }, [on]);
  useEffect(() => { sound.current?.volume(level); }, [level, on]);
  useEffect(() => () => { sound.current?.end(); sound.current = null; }, []);
  // One clock for the picture and the sound: what is due within the next moment is handed over with the time that is left until then.
  useEffect(() => {
    const s = sound.current;
    if (!on || !s || (!run && !scene)) return;
    const cues = cuesOf(core, scene, run, beat);
    let [next, was] = [-1, 0];
    const off = reel.hear(() => {
      const mine = run ? reel.run === run : true;
      s.hold(!reel.goes && (run ? reel.back : reel.share) < 1);
      if (!mine || !reel.goes) return void (next = -1);
      // At the beginning, after a pause and after a jump the list is taken up where the picture stands.
      if (next < 0 || reel.s < was - 0.01 || reel.s > was + 0.6) next = cues.findIndex((x) => x.at >= reel.s - 0.05);
      if (next < 0) next = cues.length;
      was = reel.s;
      for (; next < cues.length && cues[next].at <= reel.s + AHEAD / reel.takes; next++) s.cue(cues[next], (cues[next].at - reel.s) * reel.takes - s.late() + SHOWN, reel.takes);
      if (scene) s.open(reel.share);
    });
    return () => { off(); s.hold(false); };
  }, [on, core, scene, run, beat, reel]);
  // A chord under every scene, another one for the next; the last scene is at home. A run changes its chords itself.
  // At rest the Core hums, much quieter.
  const told = !!scene || !!run;
  useEffect(() => {
    if (!on) return;
    const go = () => { if (told) sound.current?.under(!playing ? null : scene?.id === "end" ? HOME_CHORD : sceneAt % CHORDS.length); else sound.current?.under(shape % CHORDS.length, REST); };
    go();
    // Before the first press a browser plays nothing.
    const first = () => setTimeout(go, 120);
    window.addEventListener("pointerdown", first, { once: true });
    return () => window.removeEventListener("pointerdown", first);
  }, [on, scene, sceneAt, playing, told, shape]);
  // The records leave for another shape.
  const was = useRef(shape);
  useEffect(() => { if (was.current !== shape && on && !told) sound.current?.reshape(1.5); was.current = shape; }, [shape, on, told]);
  // A replay: at each new day of a race the lead of the championship.
  const last = useRef<{ day: number; leader: number } | null>(null);
  useEffect(() => {
    if (!on || replay == null) return void (last.current = null);
    const top = championshipOn(core, replay)?.drivers;
    if (!top?.length) return;
    const now = { day: replay, leader: top[0].key };
    if (last.current && last.current.day < replay) sound.current?.note({ hz: toneOf((top[0].points - (top[1]?.points ?? 0)) / FAR), side: 0, turn: last.current.leader !== now.leader }, 0, 0.7);
    if (last.current && last.current.day < replay) { const d = dayHeard(core, replay); if (d) sound.current?.day(d); }
    last.current = now;
  }, [on, core, replay]);
  const touch = useCallback((n: Note) => sound.current?.note(n, 0, 0.35), []);
  return { on, set, sound, touch };
}
