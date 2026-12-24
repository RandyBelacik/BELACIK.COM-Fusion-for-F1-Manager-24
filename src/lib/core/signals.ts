import { longest } from "./about";
import { circuitOf, first, finished, once, results, sprintQualifyingFacts, standings } from "./facts";
import { col, fmtCell, recordDay, type Core, type RecordRef } from "./model";
import { patternSignals } from "./found";
import { sourceOf, timeText } from "./earlier";
import { ageRecords } from "./screens/patterns";
import type { Cell, RecordSet } from "./types";

/**
 * What the Core noticed by itself: rules over stored records, each with the records it rests on and, where the console
 * can say it, the line that finds it again. They state what happened; none predicts anything. A rule without enough
 * records stays silent.
 */
export type Signal = { id: string; title: string; text: string; value: string; nodes: number[]; refs: RecordRef[]; line?: string; rule: string };

const num = (v: Cell) => (typeof v === "number" ? v : null);

export const signals = (c: Core): Signal[] => once(c, "signals", () => [...stored(c), ...patternSignals(c)]);

function stored(c: Core): Signal[] {
  const out: Signal[] = [];
  const name = (i: number) => c.nodes[i].n;
  const si = (id: string) => c.sets.findIndex((s) => s.id === id);
  const get = (s: RecordSet, r: Cell[], k: string) => r[col(s, k)];

  const ri = si("results");
  if (ri >= 0) {
    const s = c.sets[ri];
    const main = s.rows.map((r, i) => ({ r, ref: [ri, i] as const, d: recordDay(c, s, r) ?? 0 })).filter((x) => get(s, x.r, "session") === "race");

    // Longest run of points finishes, in starts.
    const by = Map.groupBy(main, (x) => x.r[0] as number);
    let run: typeof main = [];
    let who = -1;
    for (const [d, list] of by) {
      list.sort((a, b) => a.d - b.d);
      let cur: typeof main = [];
      for (const x of list) {
        if (get(s, x.r, "status") === "dns") continue;
        cur = (num(get(s, x.r, "points")) ?? 0) > 0 ? [...cur, x] : [];
        if (cur.length > run.length) [run, who] = [cur, d];
      }
    }
    if (run.length >= 5) out.push({ id: "streak", title: "Longest run in the points", text: `${name(who)}, from ${name(run[0].r[2] as number)} to ${name(run.at(-1)!.r[2] as number)}`, value: `${run.length} races`, nodes: [who], refs: run.map((x) => x.ref), rule: "Consecutive starts in main races with at least one point." });

    // Biggest climb from the grid to the flag.
    const climbing = main.flatMap((x) => { const g = num(get(s, x.r, "grid")); const p = num(get(s, x.r, "position")); return g != null && p != null ? [{ x, v: g - p }] : []; }).sort((a, b) => b.v - a.v || a.x.d - b.x.d);
    const { top: climb, same: climbs, more: climbed } = first(climbing, (x) => x.v);
    if (climb && climb.v >= 5) out.push({ id: "climb", title: "Biggest climb in one race", text: `${name(climb.x.r[0] as number)}, P${get(s, climb.x.r, "grid")} to P${get(s, climb.x.r, "position")}, ${name(climb.x.r[2] as number)}${climbed}`, value: `+${climb.v}`, nodes: [...new Set(climbs.flatMap((x) => [x.x.r[0] as number, x.x.r[2] as number]))], refs: climbs.map((x) => x.x.ref), line: "biggest climb", rule: "Grid position minus finishing position, main races, classified finishes only." });

    // The win from furthest back.
    const grid = (x: (typeof main)[number]) => get(s, x.r, "grid") as number;
    const { top: back, same: backs, more: also } = first(main.filter((x) => get(s, x.r, "position") === 1 && num(get(s, x.r, "grid")) != null).sort((a, b) => grid(b) - grid(a) || a.d - b.d), grid);
    if (back && (get(s, back.r, "grid") as number) >= 4) out.push({ id: "back", title: "Win from furthest back", text: `${name(back.r[0] as number)}, ${name(back.r[2] as number)}${also}`, value: `from P${grid(back)}`, nodes: [...new Set(backs.flatMap((x) => [x.r[0] as number, x.r[2] as number]))], refs: backs.map((x) => x.ref), line: "results position=1 session=race sort grid desc", rule: "Highest grid position among winners of main races." });

    // Winners in the rain.
    const wet = main.filter((x) => get(s, x.r, "position") === 1 && c.nodes[x.r[2] as number].facts?.some(([l, v]) => l === "Rain in the race" && v === true));
    if (wet.length) {
      const { top, same, more } = first([...Map.groupBy(wet, (x) => x.r[0] as number)].sort((a, b) => b[1].length - a[1].length), (x) => x[1].length);
      if (top)
      out.push({ id: "wet", title: "Wins in the rain", text: `${name(top[0])} took ${top[1].length} of ${wet.length} wet ${wet.length === 1 ? "race" : "races"}${more}`, value: `${top[1].length}/${wet.length}`, nodes: same.flatMap((t) => [t[0], ...t[1].map((x) => x.r[2] as number)]), refs: wet.map((x) => x.ref), line: "wins in the rain", rule: "Main races with the rain flag set, by winner." });
    }

    // First places in sprint qualifying.
    const poles = sprintQualifyingFacts(c).filter((q) => q.position === 1);
    if (poles.length >= 2) {
      const { top, same, more } = first([...Map.groupBy(poles, (q) => q.driverId)].sort((a, b) => b[1].length - a[1].length || a[1][0].day - b[1][0].day), (x) => x[1].length);
      if (top && top[1].length > 1)
        out.push({ id: "sprint", title: "Fastest before the sprints", text: `${name(top[0])} was first in ${top[1].length} of ${poles.length} sprint qualifying sessions${more}`, value: `${top[1].length}/${poles.length}`, nodes: same.flatMap((t) => [t[0], ...t[1].map((q) => q.raceId)]), refs: same.flatMap((t) => t[1].map((q) => q.ref)), line: "most sprint poles", rule: "First places in the last stage of sprint qualifying, by driver. At least two of them." });
    }

    // Teammates: who is ahead most clearly, both classified, same constructor, same race.
    const pairs = new Map<string, { a: number; b: number; ahead: number; n: number; refs: RecordRef[] }>();
    for (const list of Map.groupBy(main.filter((x) => num(get(s, x.r, "position")) != null), (x) => `${x.r[2]}:${x.r[1]}`).values()) {
      if (list.length !== 2) continue;
      const [x, y] = [...list].sort((p, q) => (p.r[0] as number) - (q.r[0] as number));
      const k = `${x.r[0]}:${y.r[0]}`;
      const p = pairs.get(k) ?? { a: x.r[0] as number, b: y.r[0] as number, ahead: 0, n: 0, refs: [] };
      p.n++;
      if ((get(s, x.r, "position") as number) < (get(s, y.r, "position") as number)) p.ahead++;
      p.refs.push(x.ref, y.ref);
      pairs.set(k, p);
    }
    const lop = [...pairs.values()].filter((p) => p.n >= 5).map((p) => (p.ahead * 2 >= p.n ? p : { ...p, a: p.b, b: p.a, ahead: p.n - p.ahead })).sort((x, y) => y.ahead / y.n - x.ahead / x.n || y.n - x.n)[0];
    if (lop) out.push({ id: "mates", title: "Most one-sided teammates", text: `${name(lop.a)} finished ahead of ${name(lop.b)}`, value: `${lop.ahead} of ${lop.n}`, nodes: [lop.a, lop.b], refs: lop.refs, rule: "Main races in which both were classified for the same constructor, at least five." });

    // Drivers who raced for several constructors.
    const { top: moves, same: movers, more: moved } = first([...by].map(([d, l]) => ({ d, teams: [...new Set(l.map((x) => x.r[1] as number))], refs: l.map((x) => x.ref) })).filter((x) => x.teams.length > 1).sort((a, b) => b.teams.length - a.teams.length || b.refs.length - a.refs.length), (x) => x.teams.length);
    if (moves) out.push({ id: "moves", title: "Raced for the most constructors", text: `${name(moves.d)}: ${moves.teams.map(name).join(", ")}${moved}`, value: `${moves.teams.length} teams`, nodes: [...new Set(movers.flatMap((x) => [x.d, ...x.teams]))], refs: movers.flatMap((x) => x.refs), rule: "Different constructors in main race results of the career." });

    // What a point costs: salary now against points of the newest season.
    const ci = si("contracts");
    const newest = Math.max(...main.map((x) => x.d));
    const season = main.find((x) => x.d === newest)?.r[2];
    const seasonNode = season == null ? -1 : (c.nodes[season as number].up?.[0] ?? -1);
    if (ci >= 0 && seasonNode >= 0) {
      const cs = c.sets[ci];
      const pts = new Map<number, number>();
      for (const r of s.rows) if (c.nodes[r[2] as number].up?.[0] === seasonNode) pts.set(r[0] as number, (pts.get(r[0] as number) ?? 0) + ((get(s, r, "points") as number) ?? 0));
      const cost = cs.rows.flatMap((r, i) => { const p = pts.get(r[0] as number) ?? 0; const w = num(get(cs, r, "salary")); return p >= 10 && w ? [{ r, i, v: w / p }] : []; }).sort((a, b) => a.v - b.v);
      if (cost.length > 2) {
        const [lo, hi] = [cost[0], cost.at(-1)!];
        // The salary is that of the whole year, so before the last race a point looks dearer than it will have been.
        const races = c.below[seasonNode].filter((n) => c.nodes[n].k === "race").length;
        const run = new Set(main.filter((x) => c.nodes[x.r[2] as number].up?.[0] === seasonNode).map((x) => x.r[2])).size;
        const open = run < races ? ` The season stands at ${run} of ${races} races, so the figures still fall.` : "";
        out.push({ id: "cost", title: open ? "What a point costs so far" : "What a point costs", text: `${name(lo.r[0] as number)} is the cheapest, ${name(hi.r[0] as number)} the dearest at ${fmtCell(Math.round(hi.v), "money")}${open ? `. A year's salary against the points of ${run} of ${races} races` : ""}`, value: fmtCell(Math.round(lo.v), "money"), nodes: [lo.r[0] as number, hi.r[0] as number], refs: [[ci, lo.i], [ci, hi.i]], rule: `Salary a year divided by points in the ${name(seasonNode)}, drivers with ten points or more.${open}` });
      }
      const year = Number(c.nodes[seasonNode].a?.[0]);
      const ending = cs.rows.flatMap((r, i) => ((r[0] as number) >= 0 && num(get(cs, r, "end")) === year ? [{ r, i, p: pts.get(r[0] as number) ?? 0 }] : [])).sort((a, b) => b.p - a.p);
      if (ending.length) out.push({ id: "ending", title: `Contracts ending after ${year}`, text: ending[0].p > 0 ? `The one with the most points is ${name(ending[0].r[0] as number)}` : ending.slice(0, 3).map((x) => name(x.r[0] as number)).join(", "), value: `${ending.length} ${ending.length === 1 ? "driver" : "drivers"}`, nodes: ending.map((x) => x.r[0] as number), refs: ending.map((x) => [ci, x.i] as const), line: `contracts ${year}`, rule: "Drivers whose stored contract ends with the newest season." });
    }
  }

  out.push(...racing(c));

  const pi = si("stops");
  if (pi >= 0) {
    const s = c.sets[pi];
    const t = s.rows.map((r, i) => ({ r, i, v: get(s, r, "duration") as number, delay: num(get(s, r, "delay")) ?? 0 })).filter((x) => x.v > 0).sort((a, b) => a.v - b.v);
    if (t.length > 4) {
      const [a, z] = [t[0], t.at(-1)!];
      out.push({ id: "stop", title: "Fastest pit stop", text: `${name(a.r[1] as number)}, ${name(a.r[0] as number)}, ${name(a.r[2] as number)}`, value: fmtCell(a.v, "sec"), nodes: [a.r[1] as number, a.r[0] as number], refs: [[pi, a.i]], line: "fastest pit stops", rule: "Stationary time of all stored stops." });
      out.push({ id: "slowstop", title: "Slowest pit stop", text: `${name(z.r[1] as number)}, ${name(z.r[0] as number)}, ${name(z.r[2] as number)}`, value: fmtCell(z.v, "sec"), nodes: [z.r[1] as number, z.r[0] as number], refs: [[pi, z.i]], line: "slowest pit stop", rule: "Stationary time of all stored stops, incidents and wing changes included." });
    }
  }

  const mi = si("money");
  if (mi >= 0) {
    const s = c.sets[mi];
    const big = s.rows.map((r, i) => ({ r, i, v: Math.abs(get(s, r, "amount") as number) })).sort((a, b) => b.v - a.v)[0];
    if (big) out.push({ id: "money", title: "Largest single transaction", text: `${name(big.r[0] as number)}, ${String(get(s, big.r, "category")).toLowerCase()}, ${fmtCell(get(s, big.r, "date"), "date")}`, value: fmtCell(get(s, big.r, "amount"), "money"), nodes: [big.r[0] as number], refs: [[mi, big.i]], line: `money sort amount ${(get(s, big.r, "amount") as number) < 0 ? "asc" : "desc"}`, rule: "Largest amount in the stored ledgers, in or out." });
  }

  const fi = si("fitted");
  if (fi >= 0) {
    const s = c.sets[fi];
    const bad = s.rows.flatMap((r, i) => (get(s, r, "fault") ? [{ r, i }] : []));
    if (bad.length) out.push({ id: "faults", title: "Fitted parts with a fault", text: [...new Set(bad.map((x) => name(x.r[1] as number)))].slice(0, 4).join(", "), value: String(bad.length), nodes: [...new Set(bad.map((x) => x.r[1] as number))], refs: bad.map((x) => [fi, x.i] as const), rule: "Parts on a car at the save date whose stored fault is not empty." });
  }

  const ai = si("fields");
  if (ai >= 0) {
    const s = c.sets[ai];
    const unread = s.rows.flatMap((r, i) => (get(s, r, "read") === true ? [] : [[ai, i] as const]));
    out.push({ id: "unread", title: "Fields nobody has read yet", text: "The save holds more than Fusion shows. Open the Archive formation to see where.", value: unread.length.toLocaleString("en-GB"), nodes: [], refs: unread, line: "fields read=no", rule: "Fields of the save that no import reads." });
  }
  return out;
}

/** Findings about results that need the career in order of its races. */
function racing(c: Core): Signal[] {
  const out: Signal[] = [];
  const name = (i: number) => c.nodes[i].n;
  const main = results(c).filter((r) => r.session === "race");
  const wins = main.filter((r) => r.finishPosition === 1);
  if (wins.length < 3) return out;

  const row = longest(wins);
  if (row.length >= 3) out.push({ id: "row", title: "Most wins in a row", text: `${name(row[0].driverId)}, from ${name(row[0].raceId)} to ${name(row.at(-1)!.raceId)}`, value: `${row.length} races`, nodes: [row[0].driverId], refs: row.map((r) => r.ref), rule: "Consecutive main races of the career won by one driver." });

  // Distance between the first two, only where both drove the same laps.
  const second = new Map(main.filter((r) => r.finishPosition === 2).map((r) => [r.raceId, r]));
  const gaps = wins.flatMap((w) => { const t = second.get(w.raceId); const v = t?.totalTimeMs && w.totalTimeMs && t.lapsCompleted === w.lapsCompleted ? t.totalTimeMs - w.totalTimeMs : 0; return t && v > 0 ? [{ w, t, v }] : []; }).sort((a, b) => a.v - b.v);
  if (gaps.length >= 3) for (const [id, title, g] of [["close", "Closest finish", gaps[0]], ["far", "Largest winning margin", gaps.at(-1)!]] as const) out.push({ id, title, text: `${name(g.w.driverId)} ahead of ${name(g.t.driverId)}, ${name(g.w.raceId)}`, value: fmtCell(g.v, "sec"), nodes: [g.w.driverId, g.t.driverId, g.w.raceId], refs: [g.w.ref, g.t.ref], rule: "Elapsed time of the second minus that of the winner, main races with the same laps." });

  // Age at a win, over the whole life of a driver and not only within the save.
  const aged = ageRecords(c).find((x) => x.id === "wins");
  if (aged && !aged.unknown.length && new Set(wins.map((r) => r.driverId)).size >= 3) for (const [id, title, g] of [["young", "Youngest winner", aged.young], ["old", "Oldest winner", aged.old]] as const) out.push({ id, title, text: `${name(g.d)}, ${timeText(g.t)}`, value: g.text.replace(/ years.*/, " years"), nodes: [g.d, ...(g.t.r ? [g.t.r.raceId] : [])], refs: g.t.r ? [g.t.r.ref] : [], line: "ages", rule: `Age on the day of a main race won, among the drivers of this career and over their whole lives. ${sourceOf(c)}` });

  const { top: at, same: masters, more: level } = first([...Map.groupBy(wins.filter((w) => circuitOf(c, w.raceId) >= 0), (w) => `${w.driverId}:${circuitOf(c, w.raceId)}`).values()].sort((a, b) => b.length - a.length), (l) => l.length);
  if (at && at.length >= 2) out.push({ id: "home", title: "Master of a circuit", text: `${name(at[0].driverId)} at ${name(circuitOf(c, at[0].raceId))}${level}`, value: `${at.length} wins`, nodes: [...new Set(masters.flatMap((l) => [l[0].driverId, circuitOf(c, l[0].raceId)]))], refs: masters.flat().map((w) => w.ref), rule: "Most main races won by one driver at one circuit." });

  const { top: passes, same: passed, more: others } = first(main.filter((r) => (r.overtakes ?? 0) > 0).sort((a, b) => b.overtakes! - a.overtakes!), (r) => r.overtakes!);
  if (passes) out.push({ id: "passes", title: "Most overtakes in one race", text: `${name(passes.driverId)}, ${name(passes.raceId)}${others}`, value: String(passes.overtakes), nodes: [...new Set(passed.flatMap((r) => [r.driverId, r.raceId]))], refs: passed.map((r) => r.ref), rule: "Overtakes won, as the game counts them. Not stored for every race." });

  const stopped = [...Map.groupBy(main.filter((r) => r.status === "dnf"), (r) => r.raceId).values()].sort((a, b) => b.length - a.length);
  const gone = stopped[0];
  const shared = stopped.filter((l) => l.length === gone.length).length > 1;
  if (gone?.length >= 3 && !shared) out.push({ id: "attrition", title: "Race with the most retirements", text: name(gone[0].raceId), value: `${gone.length} cars`, nodes: [gone[0].raceId, ...gone.map((r) => r.driverId)], refs: gone.map((r) => r.ref), rule: "Retirements in one main race." });

  const fights = [...new Set(main.map((r) => r.seasonId))].filter((s) => s >= 0 && finished(c, s)).flatMap((s) => { const t = standings(c, s); return t.length > 1 ? [{ s, a: t[0], b: t[1], v: t[0].points - t[1].points }] : []; }).sort((a, b) => a.v - b.v);
  if (fights.length) out.push({ id: "title", title: fights.length > 1 ? "Closest title fight" : "How the title was won", text: `${name(fights[0].a.key)} ahead of ${name(fights[0].b.key)}, ${name(fights[0].s)}`, value: `${fmtCell(fights[0].v, "points")} pts`, nodes: [fights[0].s, fights[0].a.key, fights[0].b.key], refs: main.filter((r) => r.seasonId === fights[0].s && (r.driverId === fights[0].a.key || r.driverId === fights[0].b.key)).map((r) => r.ref), rule: "Points of the champion minus points of the second, finished seasons only." });
  return out;
}
