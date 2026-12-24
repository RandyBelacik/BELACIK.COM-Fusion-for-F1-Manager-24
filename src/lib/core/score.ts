/**
 * What the Core sounds like. Every tone is a stored or counted value: nothing here is composed. A higher tone always means more or
 * better, left and right are the two sides of a duel, and tones share one scale so that any order of them can be listened to.
 */
import { results } from "./facts";
import type { Core, RecordRef } from "./model";
import { leaders, type Run } from "./run";

/** Steps of the scale (minor pentatonic) in semitones, and its lowest tone. */
const SCALE = [0, 3, 5, 7, 10];
const LOW = 110;
/** Tones over three octaves. */
export const TONES = 16;
export const tone = (i: number) => LOW * 2 ** ((Math.floor(i / SCALE.length) * 12 + SCALE[((i % SCALE.length) + SCALE.length) % SCALE.length]) / 12);
/** The tone for a value between 0 (lowest) and 1 (highest). */
export const toneOf = (share: number) => tone(Math.round(Math.min(1, Math.max(0, share)) * (TONES - 1)));

/** One moment that can be heard: `side` -1 to 1 from left to right. */
export type Note = { hz: number; side: number; /** Someone won this weekend; the lead changed hands; it was decided. */ won?: boolean; turn?: boolean; end?: boolean };

/** A run as notes, one for each step: as high as the lead is large, from the side of whoever took more points. */
export function notesOf(run: Run): Note[] {
  const lead = leaders(run);
  const gaps = run.steps.map(({ points: [a, b] }) => Math.abs(a - b));
  const most = Math.max(1, ...gaps);
  return run.steps.map(({ points, won }, i) => {
    const before = run.steps[i - 1]?.points ?? [0, 0];
    const more = points[0] - before[0] - (points[1] - before[1]);
    return { hz: toneOf(gaps[i] / most), side: Math.sign(more) * -0.7 || 0, won: won >= 0, turn: i > 0 && lead[i] !== lead[i - 1], end: i === run.decided };
  });
}

/** The results a scene is about, in their order, as a melody of at most `most` tones: the better the place, the higher the tone. Without a place there is no tone. */
export function melodyOf(c: Core, refs: RecordRef[], nodes: number[], most = 24): Note[] {
  const race = results(c).filter((r) => r.session === "race" && r.finishPosition != null);
  const named = new Set(refs.map(([s, i]) => `${s} ${i}`));
  let own = race.filter((r) => named.has(`${r.ref[0]} ${r.ref[1]}`));
  if (own.length < 3) own = race.filter((r) => r.driverId === nodes[0]);
  const by = Math.max(1, Math.ceil(own.length / most));
  return own.sort((a, b) => a.day - b.day).filter((_, i) => i % by === 0).map((r) => ({ hz: toneOf(1 - (r.finishPosition! - 1) / 19), side: 0, won: r.finishPosition === 1 }));
}
