import { LANDS, leaders, type Run } from "@/lib/core/run";
import { entriesOf } from "@/lib/core/field";
import { ARRIVES, CHORDS, HOME_CHORD, landsAt, notesOf, toneOf, type Entry, type Note } from "@/lib/core/score";
import type { Core } from "@/lib/core/model";
import { rainAt } from "@/lib/core/facts";
import type { Scene } from "@/lib/core/story";
import { BACK, GROWS, secondAt, TOLD, type Beat } from "./reel";

/**
 * What is heard in a scene, each at its second on the clock of the picture. The picture and the sound are read from the same list or
 * the same functions, so nothing has to be kept in step by hand: a lamp, a race, a point, a change of the lead, the end.
 */
export type Cue = { at: number } & (
  | { is: "note"; note: Note; loud: number }
  /** One of the five lamps before the first race, and the moment they go out. */
  | { is: "lamp" } | { is: "go" }
  /** The camera sets off; so many seconds. */
  | { is: "air"; long: number; loud: number }
  /** A light goes once round a circuit. */
  | { is: "lap"; long: number; loud: number }
  /** It rained in this race. */
  | { is: "rain"; long: number }
  /** A point arrives at whoever takes it. */
  | { is: "point"; side: number; hz: number }
  /** A blow from below: the start of a race, the harder the closer the fight. */
  | { is: "beat"; loud: number }
  /** The pulse of a race: four of them, so that its pace is heard. */
  | { is: "tick"; loud: number }
  /** The chord under everything changes. */
  | { is: "pad"; chord: number }
  /** What leads up to a change of the lead or the decision. */
  | { is: "rise"; long: number }
  /** A chord that closes: how many tones it has. */
  | { is: "chord"; tones: number; loud: number }
);

/** The five lamps before a run, as shares of the time before its first race. */
export const LAMPS = [0.22, 0.36, 0.5, 0.64, 0.78] as const;
/** The share of the deciding race at which the title is won: its points are in. */
export const CROWN = 0.86;
/** Points that can be told apart by ear. */
const POINTS = 7;
/** When ray `i` of `n` comes on around the winner, 0 to 1 of the way back of the camera. */
export const rayAt = (i: number, n: number) => 0.42 + 0.5 * (i / Math.max(1, n));

/** `wet`: whether it rained in a race. */
export function cuesOfRun(run: Run, beat: Beat, wet: (race: number) => boolean = () => false): Cue[] {
  const n = run.steps.length;
  const lead = leaders(run);
  const notes = notesOf(run);
  const out: Cue[] = [{ at: 0, is: "air", long: beat.before, loud: 0.8 }, ...LAMPS.map((x) => ({ at: beat.before * x, is: "lamp" as const })), { at: beat.before, is: "go" }];
  const most = Math.max(1, ...run.steps.map(({ points: [a, b] }) => Math.abs(a - b)));
  let was: [number, number] = [0, 0];
  run.steps.forEach(({ points, race }, i) => {
    const [from, to] = [secondAt(run, i, beat), secondAt(run, i + 1, beat)];
    const long = to - from;
    const close = 1 - Math.abs(was[0] - was[1]) / most;
    out.push({ at: from, is: "beat", loud: 0.25 + 0.5 * close }, { at: from, is: "lap", long, loud: 0.5 });
    if (wet(race)) out.push({ at: from, is: "rain", long });
    // Four races to a chord; the last one leads home.
    if (i === run.decided) out.push({ at: from + CROWN * long, is: "pad", chord: HOME_CHORD });
    if (i % 4 === 0) out.push({ at: from, is: "pad", chord: (i / 4) % CHORDS.length });
    for (let k = 1; k < 4; k++) out.push({ at: from + (k / 4) * long, is: "tick", loud: (0.35 + 0.65 * close) * (k === 2 ? 1 : 0.6) });
    if ((i > 0 && lead[i] !== lead[i - 1]) || i === run.decided) out.push({ at: from, is: "rise", long });
    if (run.kind !== "season") for (const side of [0, 1] as const) {
      const got = Math.round(points[side] - was[side]);
      const by = Math.max(1, Math.ceil(got / POINTS));
      for (let k = 0; k < got; k += by) out.push({ at: from + (LANDS + (0.3 * k) / got + (side ? 0.012 : 0)) * long, is: "point", side: side ? 0.7 : -0.7, hz: toneOf((k + 1) / 26) * 4 });
    }
    out.push({ at: to, is: "note", note: notes[i], loud: 1 });
    // The race that decides the title: the word stands in the picture, and a chord with it.
    if (i === run.decided && run.kind !== "season") out.push({ at: from + CROWN * long, is: "chord", tones: 5, loud: 0.9 });
    was = points;
  });
  // The camera steps back, every race comes on once more as a ray, and the chord stands when the last one is there.
  const end = secondAt(run, n, beat) + BACK.after;
  out.push({ at: end, is: "air", long: BACK.long, loud: 0.6 }, { at: end, is: "pad", chord: HOME_CHORD });
  const wins = lead[n - 1];
  const got = run.steps.map(({ points }, i) => points[wins] - (run.steps[i - 1]?.points[wins] ?? 0));
  const best = Math.max(1, ...got);
  const every = Math.ceil(n / 30);
  got.forEach((x, i) => { if (x > 0 && i % every === 0) out.push({ at: end + BACK.long * rayAt(i, n), is: "note", note: { hz: toneOf(x / best), side: Math.sin((i / n) * Math.PI * 2) * 0.8, won: run.steps[i].won === wins }, loud: 0.45 }); });
  out.push({ at: end + BACK.long * 0.96, is: "chord", tones: run.over || run.kind === "season" ? 6 : 4, loud: 1 });
  return out.sort((a, b) => a.at - b.at);
}

/** A scene without a run: its records come on one by one; the first scene follows the career as it comes in. */
export function cuesOfScene(core: Core, scene: Scene, entries: readonly Entry[]): Cue[] {
  const out: Cue[] = [{ at: 0, is: "air", long: ARRIVES, loud: 0.7 }];
  for (const { at, note } of entries) if (note) out.push({ at, is: "note", note, loud: 0.6 });
  if (scene.id === "start" && core.total) {
    // The races of the career as they come in: a tone where the front of the light passes them.
    const races = core.nodes.flatMap((x, i) => (x.k === "race" ? [i] : []));
    const by = Math.ceil(races.length / 40);
    races.forEach((_, i) => { if (i % by === 0) out.push({ at: 0.35 + ((i + 1) / races.length) * (GROWS - 1.2), is: "note", note: { hz: toneOf(i / races.length), side: Math.sin(i) * 0.6 }, loud: 0.3 }); });
    out.push({ at: GROWS, is: "chord", tones: 5, loud: 0.9 });
  } else out.push({ at: landsAt(entries), is: "chord", tones: entries.length ? 3 : 2, loud: entries.length ? 0.6 : 0.35 });
  return out.sort((a, b) => a.at - b.at);
}
export const cuesOf = (core: Core, scene: Scene | null, run: Run | null, beat = TOLD): Cue[] => (run ? cuesOfRun(run, beat, (race) => rainAt(core, race) === true) : scene ? cuesOfScene(core, scene, entriesOf(core, scene)) : []);
