/**
 * Figures of the car page: where a stored part value stands among the constructors and what a design changed. Every
 * figure belongs to one part and one value. They are never added up into a rating of the car, because neither the save
 * nor the developer says how much each part counts (docs/KNOWN_LIMITATIONS.md).
 */
export type CarDesign = {
  id: number;
  teamId: number;
  part: string;
  number: number;
  created: string | null;
  completed: string | null;
  /** Raw stored value, nominally 0 to 1000: ranked and compared, because the shown value is rounded. */
  values: Record<string, number>;
  /** The value as the game shows it, when the save holds it. */
  shown: Record<string, number>;
};
/** Which design each car carries. */
export type CarFit = { teamId: number; car: number; part: string; designId: number | null; condition: number | null; fault: string | null };

export type CarData = { designs: CarDesign[]; fits: CarFit[] };

export function fitOf(data: CarData, teamId: number, car: number, part: string): CarFit | null {
  return data.fits.find((f) => f.teamId === teamId && f.car === car && f.part === part) ?? null;
}
export function designOn(data: CarData, teamId: number, car: number, part: string): CarDesign | null {
  const fit = fitOf(data, teamId, car, part);
  return (fit?.designId != null && data.designs.find((d) => d.id === fit.designId)) || null;
}

export type FieldEntry = { teamId: number; value: number };
/** The value on the same car number of every constructor. */
export function fieldOf(data: CarData, car: number, part: string, stat: string): FieldEntry[] {
  const teams = [...new Set(data.fits.map((f) => f.teamId))];
  return teams.flatMap((teamId) => {
    const value = designOn(data, teamId, car, part)?.values[stat];
    return value == null ? [] : [{ teamId, value }];
  });
}

export type FieldStanding = { rank: number; of: number; tied: boolean; /** Place as a share: 1 = first, 0 = last. Colours follow it, so that one outlier cannot make P10 look strong. Null when all are level. */ at: number | null; median: number };
/** Fewer constructors than this give no rank. */
export const MIN_FIELD = 3;
export function fieldStanding(field: FieldEntry[], teamId: number): FieldStanding | null {
  const own = field.find((f) => f.teamId === teamId);
  if (!own || field.length < MIN_FIELD) return null;
  const xs = field.map((f) => f.value).sort((a, b) => a - b);
  const [lo, hi] = [xs[0], xs[xs.length - 1]];
  const mid = xs.length >> 1;
  return {
    rank: 1 + xs.filter((x) => x > own.value).length,
    of: xs.length,
    tied: xs.filter((x) => x === own.value).length > 1,
    at: hi > lo ? xs.filter((x) => x < own.value).length / (xs.filter((x) => x < own.value).length + xs.filter((x) => x > own.value).length) : null,
    median: xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2,
  };
}

/** Finished designs of one part, oldest first. */
export function finishedDesigns(data: CarData, teamId: number, part: string): CarDesign[] {
  return data.designs.filter((d) => d.teamId === teamId && d.part === part && d.completed).sort((a, b) => a.number - b.number);
}

/** The design finished before the one on the car, and the first of the season. */
export function referenceDesigns(data: CarData, design: CarDesign): { previous: CarDesign | null; first: CarDesign | null } {
  const older = finishedDesigns(data, design.teamId, design.part).filter((d) => d.number < design.number);
  return { previous: older.at(-1) ?? null, first: older[0] ?? null };
}

/** Finished designs newer than the one on the car. */
export function notFitted(data: CarData, design: CarDesign): CarDesign[] {
  return finishedDesigns(data, design.teamId, design.part).filter((d) => d.number > design.number);
}

/** Difference in the shown value, or in the raw one when the save holds no shown value. */
export function designChange(now: CarDesign, then: CarDesign, stat: string): { change: number; scale: "shown" | "raw" } | null {
  if (now.shown[stat] != null && then.shown[stat] != null) return { change: now.shown[stat] - then.shown[stat], scale: "shown" };
  if (now.values[stat] != null && then.values[stat] != null) return { change: now.values[stat] - then.values[stat], scale: "raw" };
  return null;
}

/** Components of a power unit still inside the season's allocation; below zero when the limit was exceeded. */
export const allocationLeft = (used: number, limit: number | null | undefined): number | null => (limit == null ? null : limit - used);

export type DaySeries = { days: string[]; own: (number | null)[]; other: (number | null)[]; median: (number | null)[]; /** Days on which one of the two finished a design. */ stops: number[] };
const DAY = 86_400_000;
/**
 * The newest finished design of a part, day by day: a value holds until the next design is finished. That is the state of
 * development, not of the car, because a finished design may never be fitted. The median needs every constructor's value.
 */
export function developmentByDay(data: CarData, part: string, stat: string, teamId: number, otherId: number | null, until: string | null): DaySeries {
  const teams = [...new Set(data.fits.map((f) => f.teamId))];
  const byTeam = new Map(teams.map((t) => [t, finishedDesigns(data, t, part).filter((d) => d.values[stat] != null).sort((a, b) => a.completed!.localeCompare(b.completed!))]));
  const dates = [...byTeam.values()].flat().map((d) => d.completed!).sort();
  if (!dates.length) return { days: [], own: [], other: [], median: [], stops: [] };
  const end = until && until > dates.at(-1)! ? until : dates.at(-1)!;
  const n = Math.min(800, Math.round((Date.parse(end) - Date.parse(dates[0])) / DAY) + 1);
  const days = Array.from({ length: n }, (_, i) => new Date(Date.parse(dates[0]) + i * DAY).toISOString().slice(0, 10));
  // The game shows a rounded value on another scale; use it only when every design has it.
  const all = [...byTeam.values()].flat();
  const key = all.every((d) => d.shown[stat] != null) ? "shown" : "values";
  const at = (t: number | null, day: string) => (t == null ? null : (byTeam.get(t)?.filter((d) => d.completed! <= day).at(-1)?.[key][stat] ?? null));
  const median = days.map((day) => {
    const xs = teams.map((t) => at(t, day));
    if (xs.length < MIN_FIELD || xs.some((x) => x == null)) return null;
    const s = (xs as number[]).sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  });
  const marks = new Set([teamId, otherId].flatMap((t) => (t == null ? [] : (byTeam.get(t) ?? []).map((d) => d.completed!))));
  return { days, own: days.map((d) => at(teamId, d)), other: days.map((d) => at(otherId, d)), median, stops: days.flatMap((d, i) => (marks.has(d) ? [i] : [])) };
}
