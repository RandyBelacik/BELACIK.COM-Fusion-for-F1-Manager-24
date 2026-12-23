import { col, fmtCell, recordDay, type Core, type RecordRef } from "./model";
import type { Cell, RecordSet } from "./types";

/**
 * What the Core noticed by itself: rules over stored records, each with the records it rests on and, where the console
 * can say it, the line that finds it again. They state what happened; none predicts anything. A rule without enough
 * records stays silent.
 */
export type Signal = { id: string; title: string; text: string; value: string; nodes: number[]; refs: RecordRef[]; line?: string; rule: string };

const num = (v: Cell) => (typeof v === "number" ? v : null);

export function signals(c: Core): Signal[] {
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
    const climb = main.flatMap((x) => { const g = num(get(s, x.r, "grid")); const p = num(get(s, x.r, "position")); return g != null && p != null ? [{ x, v: g - p }] : []; }).sort((a, b) => b.v - a.v || a.x.d - b.x.d)[0];
    if (climb && climb.v >= 5) out.push({ id: "climb", title: "Biggest climb in one race", text: `${name(climb.x.r[0] as number)}, P${get(s, climb.x.r, "grid")} to P${get(s, climb.x.r, "position")}, ${name(climb.x.r[2] as number)}`, value: `+${climb.v}`, nodes: [climb.x.r[0] as number, climb.x.r[2] as number], refs: [climb.x.ref], line: "biggest climb", rule: "Grid position minus finishing position, main races, classified finishes only." });

    // The win from furthest back.
    const back = main.filter((x) => get(s, x.r, "position") === 1 && num(get(s, x.r, "grid")) != null).sort((a, b) => (get(s, b.r, "grid") as number) - (get(s, a.r, "grid") as number))[0];
    if (back && (get(s, back.r, "grid") as number) >= 4) out.push({ id: "back", title: "Win from furthest back", text: `${name(back.r[0] as number)}, ${name(back.r[2] as number)}`, value: `from P${get(s, back.r, "grid")}`, nodes: [back.r[0] as number, back.r[2] as number], refs: [back.ref], line: "results position=1 session=race sort grid desc", rule: "Highest grid position among winners of main races." });

    // Winners in the rain.
    const wet = main.filter((x) => get(s, x.r, "position") === 1 && c.nodes[x.r[2] as number].facts?.some(([l, v]) => l === "Rain in the race" && v === true));
    if (wet.length) {
      const top = [...Map.groupBy(wet, (x) => x.r[0] as number)].sort((a, b) => b[1].length - a[1].length)[0];
      out.push({ id: "wet", title: "Wins in the rain", text: `${name(top[0])} took ${top[1].length} of ${wet.length} wet ${wet.length === 1 ? "race" : "races"}`, value: `${top[1].length}/${wet.length}`, nodes: [top[0], ...top[1].map((x) => x.r[2] as number)], refs: wet.map((x) => x.ref), line: "wins in the rain", rule: "Main races with the rain flag set, by winner." });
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
    const moves = [...by].map(([d, l]) => ({ d, teams: [...new Set(l.map((x) => x.r[1] as number))], refs: l.map((x) => x.ref) })).filter((x) => x.teams.length > 1).sort((a, b) => b.teams.length - a.teams.length || b.refs.length - a.refs.length)[0];
    if (moves) out.push({ id: "moves", title: "Raced for the most constructors", text: `${name(moves.d)}: ${moves.teams.map(name).join(", ")}`, value: `${moves.teams.length} teams`, nodes: [moves.d, ...moves.teams], refs: moves.refs, rule: "Different constructors in main race results of the career." });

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
        out.push({ id: "cost", title: "What a point costs", text: `${name(lo.r[0] as number)} is the cheapest, ${name(hi.r[0] as number)} the dearest at ${fmtCell(Math.round(hi.v), "money")}`, value: fmtCell(Math.round(lo.v), "money"), nodes: [lo.r[0] as number, hi.r[0] as number], refs: [[ci, lo.i], [ci, hi.i]], rule: `Salary a year divided by points in the ${name(seasonNode)}, drivers with ten points or more.` });
      }
      const year = Number(c.nodes[seasonNode].a?.[0]);
      const ending = cs.rows.flatMap((r, i) => ((r[0] as number) >= 0 && num(get(cs, r, "end")) === year ? [{ r, i, p: pts.get(r[0] as number) ?? 0 }] : [])).sort((a, b) => b.p - a.p);
      if (ending.length) out.push({ id: "ending", title: `Contracts ending after ${year}`, text: ending[0].p > 0 ? `The one with the most points is ${name(ending[0].r[0] as number)}` : ending.slice(0, 3).map((x) => name(x.r[0] as number)).join(", "), value: `${ending.length} ${ending.length === 1 ? "driver" : "drivers"}`, nodes: ending.map((x) => x.r[0] as number), refs: ending.map((x) => [ci, x.i] as const), line: `contracts ${year}`, rule: "Drivers whose stored contract ends with the newest season." });
    }
  }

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
