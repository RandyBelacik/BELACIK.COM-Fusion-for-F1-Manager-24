/**
 * What the Core sounds like. Every tone is a stored or counted value: nothing here is composed. A higher tone always means more or
 * better, left and right are the two sides of a duel, and tones share one scale so that any order of them can be listened to.
 */
import { once, rainAt, results, safetyAt } from "./facts";
import { recordDay, type Core, type RecordRef } from "./model";
import { leaders, type Run } from "./run";

/** Steps of the scale (minor pentatonic) in semitones, and its lowest tone. */
const SCALE = [0, 3, 5, 7, 10];
const LOW = 110;
/** Tones over three octaves. */
export const TONES = 16;
export const tone = (i: number) => LOW * 2 ** ((Math.floor(i / SCALE.length) * 12 + SCALE[((i % SCALE.length) + SCALE.length) % SCALE.length]) / 12);
/** The tone for a value between 0 (lowest) and 1 (highest). */
export const toneOf = (share: number) => tone(Math.round(Math.min(1, Math.max(0, share)) * (TONES - 1)));

/**
 * What stands under the tones: chords made of the same scale, so that every tone fits every chord. They only say where a story stands: a new
 * chord for a new scene and for every fourth race of a run, and home again at the end.
 */
export const CHORDS: readonly (readonly number[])[] = [[110, 164.81, 196, 261.63], [87.31, 130.81, 220, 261.63], [130.81, 196, 246.94, 329.63], [98, 146.83, 220, 293.66]];
/** The chord a story ends on. */
export const HOME_CHORD = 2;

/** One moment that can be heard: `side` -1 to 1 from left to right. */
export type Note = { hz: number; side: number; /** The second side of a duel has a voice of its own. */ second?: boolean; /** Someone won this weekend; the lead changed hands; it was decided. */ won?: boolean; turn?: boolean; end?: boolean };

/** A run as notes, one for each step: as high as the lead is large, from the side of whoever took more points. */
export function notesOf(run: Run): Note[] {
  const lead = leaders(run);
  const gaps = run.steps.map(({ points: [a, b] }) => Math.abs(a - b));
  const most = Math.max(1, ...gaps);
  return run.steps.map(({ points, won }, i) => {
    const before = run.steps[i - 1]?.points ?? [0, 0];
    const more = points[0] - before[0] - (points[1] - before[1]);
    return { hz: toneOf(gaps[i] / most), side: Math.sign(more) * -0.7 || 0, ...(more < 0 ? { second: true } : {}), won: won >= 0, turn: i > 0 && lead[i] !== lead[i - 1], end: i === run.decided };
  });
}

/** Something that comes on at a second of its scene: a record, and the tone it has when it is a result with a place. */
export type Entry = { ref: RecordRef | null; at: number; note: Note | null };
/** The second at which the shape has come together and the camera stands where the scene happens. Nothing of a scene is lit, counted or heard before it. */
export const ARRIVES = 2.6;
/** How long a scene takes at most to light its records. */
const LONGEST = 5;
/** When everything a scene is about has come on, without records to wait for. */
const PLAIN = ARRIVES + 1;
/** How far two tones have to be apart to be heard as two. */
const APART = 0.085;

/** The tone of a result: the better the place, the higher. Null for anything else, and for a result without a place. */
export function noteOf(c: Core, [set, row]: RecordRef, side = 0): Note | null {
  const known = once(c, "places by record", () => new Map(results(c).filter((r) => r.session === "race").map((r) => [`${r.ref[0]} ${r.ref[1]}`, r.finishPosition])));
  const place = known.get(`${set} ${row}`);
  return place == null ? null : { hz: toneOf(1 - (place - 1) / 19), side, won: place === 1 };
}
/** Races of a driver or constructor that make its call. */
const CALL = 8;
/** The call of a driver or constructor: the last races as tones, the better the place the higher, the newest last. A race without a place is left out. */
export function callOf(c: Core, node: number): Note[] {
  const k = c.nodes[node]?.k;
  if (k !== "driver" && k !== "team") return [];
  const best = new Map<number, { day: number; place: number }>();
  for (const r of results(c)) {
    if (r.session !== "race" || r.finishPosition == null || (k === "driver" ? r.driverId : r.teamId) !== node) continue;
    // Of two cars the better one is heard.
    const was = best.get(r.raceId);
    if (!was || r.finishPosition < was.place) best.set(r.raceId, { day: r.day, place: r.finishPosition });
  }
  const last = [...best.values()].sort((a, b) => a.day - b.day).slice(-CALL);
  return last.map(({ place }, i) => ({ hz: toneOf(1 - (place - 1) / 19), side: last.length > 1 ? (i / (last.length - 1) - 0.5) * 0.8 : 0, won: place === 1 }));
}
/** What a day of racing sounds like besides its result: cars that retired, rain, safety cars. Null for a day without a race. */
export function dayHeard(c: Core, day: number): { retired: number; wet: boolean; safety: boolean } | null {
  const run = once(c, "races by day", () => Map.groupBy(results(c).filter((r) => r.session === "race"), (r) => r.day)).get(day);
  return run ? { retired: run.filter((r) => r.status === "dnf").length, wet: rainAt(c, run[0].raceId) === true, safety: safetyAt(c, run[0].raceId) === true } : null;
}
/**
 * The records of a scene in the order of their days, each with the second at which it lights up. A result with a place has a tone, the
 * better the higher, and sounds at that very second. Where there are more than an ear can follow, some light up in silence. `long`: more time, for a career that is listened to.
 */
export function entrance(c: Core, refs: RecordRef[], long = LONGEST): Entry[] {
  const dated = refs.flatMap((ref) => { const d = recordDay(c, c.sets[ref[0]], c.sets[ref[0]].rows[ref[1]]); return d == null ? [] : [{ ref, d }]; }).sort((a, b) => a.d - b.d);
  const n = dated.length;
  const last = Math.min(long, Math.max(0.5, n * 0.17));
  let heard = -1;
  return dated.map(({ ref }, i) => {
    const at = ARRIVES + (n > 1 ? (i / (n - 1)) * last : 0);
    const note = at - heard < APART ? null : noteOf(c, ref, n > 1 ? (i / (n - 1) - 0.5) * 1.2 : 0);
    if (note) heard = at;
    return { ref, at, note };
  });
}
/** The second at which a scene has said everything: its figure is complete, a wave of light runs out, and a chord closes it. */
export const landsAt = (list: readonly Entry[]) => (list.length ? list.at(-1)!.at + 0.25 : PLAIN);
