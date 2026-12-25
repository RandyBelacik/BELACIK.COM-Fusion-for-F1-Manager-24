/** A finished main race and who won it; `won` is the driver. A race still to come has no winner. */
export type SealRace = { year: number; round: number; won: number | null; color: string | null };
export type SealRay = { d: string; color: string | null; long: boolean };
export type SealShape = { rays: SealRay[]; ahead: string; rims: number[]; width: number[]; says: string };

const [HOLE, RIM] = [12, 47];

/**
 * The seal of a career in a square of 100: a ring for every season from the inside out, a ray for every race clockwise from the top in the
 * colour of the constructor that won it. The rays of whoever won most often that season run through the whole ring. Two careers look alike only if the same teams won the same races.
 */
export function sealOf(races: readonly SealRace[]): SealShape | null {
  if (!races.some((r) => r.won != null)) return null;
  const seasons = [...Map.groupBy(races, (r) => r.year)].sort((a, b) => a[0] - b[0]).filter(([, l]) => l.some((r) => r.won != null));
  const step = (RIM - HOLE) / seasons.length;
  const out: SealShape = { rays: [], ahead: "", rims: [], width: [], says: "" };
  let won = 0;
  seasons.forEach(([, list], i) => {
    const inner = HOLE + i * step;
    const wide = step * 0.84;
    const wins = new Map<number, number>();
    for (const r of list) if (r.won != null) wins.set(r.won, (wins.get(r.won) ?? 0) + 1);
    const most = Math.max(...wins.values());
    const width = Math.min(3.4, ((2 * Math.PI * inner) / list.length) * 0.56);
    list.toSorted((a, b) => a.round - b.round).forEach((r, k) => {
      const a = ((k + 0.5) / list.length) * 2 * Math.PI;
      const at = (q: number) => `${(50 + Math.sin(a) * q).toFixed(2)} ${(50 - Math.cos(a) * q).toFixed(2)}`;
      if (r.won == null) { out.ahead += `M${at(inner)}L${at(inner + 0.9)}`; return; }
      won++;
      const long = wins.get(r.won) === most;
      out.rays.push({ d: `M${at(inner)}L${at(inner + wide * (long ? 1 : 0.46))}`, color: r.color, long });
      out.width.push(width);
    });
    out.rims.push(inner - step * 0.06);
  });
  out.says = `${won} ${won === 1 ? "race" : "races"} of ${seasons.map(([y]) => y).join(", ")} as rays, one ring for each season from the inside out, in the colour of the constructor that won. The longest are those of the driver who won most often that season.`;
  return out;
}
