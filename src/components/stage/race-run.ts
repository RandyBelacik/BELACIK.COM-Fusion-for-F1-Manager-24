import { clamp } from "./light";

/** One car of a race as stored: where it started and finished, its own time over its own laps, and its stops. */
export type RunCar = { id: number; name: string; short: string; color: string | null; grid: number | null; place: number | null; laps: number; /** Own time over the laps driven. */ ms: number | null; /** Gap at the flag in words. */ gap: string; /** Why there is no place. */ out: string | null; stops: [lap: number, ms: number][] };
export type Run = { path: string; laps: number; /** Time of the winner. */ ms: number; /** One place on the grid as a share of a lap. */ slot: number; cars: RunCar[] };

/** Seconds of the film from the lights to the flag, and how often the field goes round in it. */
export const FILM = 17;
export const turnsOf = (r: Run) => Math.max(1, Math.min(5, r.laps));

type Way = { from: number; pace: number; stops: [at: number, ms: number, lap: number][] };
const ways = new WeakMap<Run, (Way | null)[]>();
/**
 * How a car gets from its box on the grid to its last line: at one pace all the way, standing still for the stops whose lap is stored.
 * The pace is what makes its own time come out right, so that nothing between the lights and the flag is guessed but the evenness of it.
 */
function waysOf(r: Run) {
  const had = ways.get(r);
  if (had) return had;
  const all = r.cars.map((car): Way | null => {
    if (!car.ms || car.laps < 1) return null;
    const from = -((car.grid ?? r.cars.length) - 1) * r.slot;
    const stood = car.stops.reduce((sum, [, ms]) => sum + ms, 0);
    const pace = (car.laps - from) / Math.max(1, car.ms - stood);
    let waited = 0;
    const stops = car.stops.toSorted((a, b) => a[0] - b[0]).map(([lap, ms]): [number, number, number] => { const at = (lap - from) / pace + waited; waited += ms; return [at, ms, lap]; });
    return { from, pace, stops };
  });
  ways.set(r, all);
  return all;
}

export type Now = { /** Laps driven, or null when no time is stored. */ d: number | null; out: boolean; /** Stands, or stood a moment ago: how long. */ stop: number | null };
export type Moment = { cars: Now[]; /** Cars from first to last, those out at the end. */ order: number[]; lead: number; /** Seconds behind the first, or whole laps. */ gaps: ({ s: number } | { laps: number } | null)[] };

let last: { r: Run; u: number; m: Moment } | null = null;
/** The field when a share `u` of the winner's time has gone. */
export function momentOf(r: Run, u: number): Moment {
  if (last?.r === r && last.u === u) return last.m;
  const t = clamp(u) * r.ms;
  const lap = r.ms / r.laps;
  const all = waysOf(r);
  const cars = r.cars.map((car, i): Now => {
    const way = all[i];
    if (!way) return { d: null, out: car.out != null && t > Math.max(0.3, car.laps) * lap, stop: null };
    let waited = 0;
    let stop: number | null = null;
    for (const [at, ms] of way.stops) {
      if (t < at) break;
      waited += Math.min(ms, t - at);
      if (t < at + lap * 1.4) stop = ms;
    }
    return { d: Math.min(car.laps, way.from + way.pace * (t - waited)), out: car.out != null && (t >= car.ms! || u >= 1), stop };
  });
  const lead = Math.max(0, ...cars.flatMap((x) => (x.d != null && !x.out ? [x.d] : [])));
  const end = u >= 1;
  const rank = (i: number) => {
    const [x, car] = [cars[i], r.cars[i]];
    if (x.out) return 1e6 - car.laps;
    if (end) return car.place ?? 1e5;
    return x.d == null ? 1e5 + (car.grid ?? 99) : -x.d;
  };
  const order = r.cars.map((_, i) => i).sort((a, b) => rank(a) - rank(b) || (r.cars[a].grid ?? 99) - (r.cars[b].grid ?? 99));
  const gaps = cars.map((x, i) => {
    const way = all[i];
    if (x.d == null || !way || x.out) return null;
    const by = lead - x.d;
    return by >= 1 ? { laps: Math.floor(by) } : { s: by / way.pace / 1000 };
  });
  last = { r, u, m: { cars, order, lead, gaps } };
  return last.m;
}

/** What happened when, as shares of the winner's time: every stop with a stored lap, and every car that went out. */
export function marksOf(r: Run) {
  const all = waysOf(r);
  const stops = r.cars.flatMap((car, i) => (all[i]?.stops ?? []).filter(([at]) => at <= r.ms).map(([at, ms, lap]) => ({ key: `${car.id}-${lap}`, at: at / r.ms, color: car.color, says: `${car.short}, stop on lap ${lap}, ${(ms / 1000).toFixed(1)} s` })));
  const outs = r.cars.flatMap((car) => (car.out ? [{ key: `${car.id}`, at: clamp((car.ms ?? Math.max(0.3, car.laps) * (r.ms / r.laps)) / r.ms), says: `${car.short}, ${car.out}` }] : []));
  return { stops, outs };
}

/** How fast the film runs at each moment: it gathers way after the lights and slows down to the line. */
const rush = (u: number) => Math.min(1, 0.16 + u * 12) * Math.min(1, 0.12 + (1 - u) * 6);
const whole = Array.from({ length: 400 }, (_, i) => 1 / 400 / rush((i + 0.5) / 400)).reduce((a, b) => a + b, 0);
export const onward = (u: number, seconds: number) => Math.min(1, u + (rush(u) * whole * seconds) / FILM);
