import { circuitOf, finished, first as firstOf, results, standings, type CoreResult } from "./facts";
import { median } from "../analytics/statistics";
import { col, fmtCell, type Core, type RecordRef } from "./model";
import { patternNotes } from "./found";
import type { Signal } from "./signals";
import type { Cell } from "./types";

/**
 * What stands out about one thing: the same kind of rules as the findings of the whole career, asked of a driver, a
 * constructor, a race, a circuit or a season. Every note names its rule and its records. Too few records: no note.
 */
export type Note = Signal;

const main = (r: CoreResult) => r.session === "race";
const classified = (r: CoreResult) => r.finishPosition != null;
const gain = (r: CoreResult) => (r.gridPosition ?? 0) - (r.finishPosition ?? 0);
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const refs = (l: { ref: RecordRef }[]) => l.map((x) => x.ref);
const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
const one = (v: number) => String(Math.round(v * 10) / 10);
const plural = (n: number, w: string, many = `${w}s`) => `${n} ${n === 1 ? w : many}`;

/** Longest stretch of items for which `ok` holds. */
export function streak<T>(list: T[], ok: (x: T) => boolean): T[] {
  let best: T[] = [];
  let run: T[] = [];
  for (const x of list) {
    run = ok(x) ? [...run, x] : [];
    if (run.length > best.length) best = run;
  }
  return best;
}

/** Rank of one entry by a count, with the entries that share it. Null when it has none. */
function rank(all: CoreResult[], key: "driverId" | "teamId", id: number, value: (r: CoreResult) => number) {
  const sum = new Map<number, number>();
  for (const r of all) sum.set(r[key], (sum.get(r[key]) ?? 0) + value(r));
  const own = sum.get(id) ?? 0;
  return own > 0 ? { own: Math.round(own * 10) / 10, place: [...sum.values()].filter((v) => v > own + 1e-9).length + 1, of: sum.size } : null;
}

function racer(c: Core, i: number, key: "driverId" | "teamId"): Note[] {
  const out: Note[] = [];
  const all = results(c);
  const own = all.filter((r) => r[key] === i);
  const races = own.filter((r) => main(r) && r.status !== "dns");
  if (!races.length) return out;
  const name = (n: number) => c.nodes[n].n;
  const what = key === "driverId" ? "drivers" : "constructors";

  const wins = races.filter((r) => r.finishPosition === 1);
  const w = rank(all.filter(main), key, i, (r) => (r.finishPosition === 1 ? 1 : 0));
  if (w) out.push({ id: "rank-wins", title: "Wins in this career", value: String(w.own), text: `${ordinal(w.place)} among the ${what} who raced`, nodes: [i], refs: refs(wins), rule: "Main races won; equal counts share a place." });
  else {
    const best = Math.min(...races.filter(classified).map((r) => r.finishPosition!));
    const at = races.filter((r) => r.finishPosition === best);
    if (Number.isFinite(best)) out.push({ id: "best", title: "Best finish so far", value: `P${best}`, text: at.length === 1 ? name(at[0].raceId) : `${plural(at.length, "time")}, last in ${name(at.at(-1)!.raceId)}`, nodes: [i, ...at.map((r) => r.raceId)], refs: refs(at), rule: "Smallest finishing place in main races." });
  }

  // Strongest circuit: average place over at least two classified finishes.
  const by = [...Map.groupBy(races.filter(classified), (r) => circuitOf(c, r.raceId))].filter(([n, l]) => n >= 0 && new Set(l.map((r) => r.raceId)).size >= 2).map(([n, l]) => ({ n, l, v: mean(l.map((r) => r.finishPosition!)) })).sort((a, b) => a.v - b.v || b.l.length - a.l.length);
  if (by.length >= 3) {
    const [a, z] = [by[0], by.at(-1)!];
    const [up, down] = [firstOf(by, (x) => x.v), firstOf([...by].reverse(), (x) => x.v)];
    out.push({ id: "circuit-best", title: "Strongest circuit", value: `P${one(a.v)}`, text: `${name(a.n)}, average of ${plural(a.l.length, "finish", "finishes")}${up.more}`, nodes: [i, ...up.same.map((x) => x.n)], refs: refs(up.same.flatMap((x) => x.l)), rule: "Lowest average finishing place, circuits with at least two race weekends." });
    out.push({ id: "circuit-worst", title: "Weakest circuit", value: `P${one(z.v)}`, text: `${name(z.n)}, average of ${plural(z.l.length, "finish", "finishes")}${down.more}`, nodes: [i, ...down.same.map((x) => x.n)], refs: refs(down.same.flatMap((x) => x.l)), rule: "Highest average finishing place, circuits with at least two race weekends." });
  }

  if (key === "driverId") {
    const run = streak(races, (r) => r.points > 0);
    if (run.length >= 3) out.push({ id: "run-points", title: "Longest run in the points", value: plural(run.length, "race"), text: `From ${name(run[0].raceId)} to ${name(run.at(-1)!.raceId)}`, nodes: [i], refs: refs(run), rule: "Consecutive starts in main races with at least one point." });
    const dry = streak(races, (r) => r.points === 0);
    if (dry.length >= 5) out.push({ id: "run-dry", title: "Longest run without a point", value: plural(dry.length, "race"), text: `From ${name(dry[0].raceId)} to ${name(dry.at(-1)!.raceId)}`, nodes: [i], refs: refs(dry), rule: "Consecutive starts in main races without a point." });
    const { top: climb, same: climbs, more: climbed } = firstOf(races.filter((r) => classified(r) && r.gridPosition != null).sort((a, b) => gain(b) - gain(a)), gain);
    if (climb && climb.gridPosition! - climb.finishPosition! >= 3) out.push({ id: "climb", title: "Biggest climb", value: `+${climb.gridPosition! - climb.finishPosition!}`, text: `P${climb.gridPosition} to P${climb.finishPosition}, ${name(climb.raceId)}${climbed}`, nodes: [i, ...climbs.map((r) => r.raceId)], refs: refs(climbs), rule: "Grid position minus finishing position in one main race." });
    // Every teammate met in at least three races in which both were classified.
    const mates = new Map<number, { ahead: number; l: CoreResult[] }>();
    const others = Map.groupBy(all.filter((r) => main(r) && classified(r) && r.driverId !== i), (r) => `${r.raceId}:${r.teamId}`);
    for (const r of races.filter(classified)) for (const o of others.get(`${r.raceId}:${r.teamId}`) ?? []) {
      const m = mates.get(o.driverId) ?? mates.set(o.driverId, { ahead: 0, l: [] }).get(o.driverId)!;
      m.l.push(r, o);
      if (r.finishPosition! < o.finishPosition!) m.ahead++;
    }
    for (const [m, x] of [...mates].filter(([, x]) => x.l.length >= 6).sort((a, b) => b[1].l.length - a[1].l.length).slice(0, 2)) out.push({ id: `mate-${m}`, title: `Against ${name(m)}`, value: `${x.ahead} of ${x.l.length / 2}`, text: "Races finished ahead in the same car", nodes: [i, m], refs: refs(x.l), line: `${name(i)} vs ${name(m)}`, rule: "Main races in which both were classified for the same constructor, at least three." });
  } else {
    const twos = [...Map.groupBy(races, (r) => r.raceId).values()].filter((l) => [1, 2].every((p) => l.some((r) => r.finishPosition === p)));
    if (twos.length) out.push({ id: "one-two", title: "First and second in one race", value: plural(twos.length, "time"), text: `Last in ${name(twos.at(-1)![0].raceId)}`, nodes: [i, ...twos.map((l) => l[0].raceId)], refs: refs(twos.flat()), rule: "Main races in which both cars took the first two places." });
    const out2 = races.filter((r) => r.status === "dnf");
    if (races.length >= 10) out.push({ id: "retired", title: "Did not finish", value: `${Math.round((out2.length / races.length) * 100)}%`, text: `${out2.length} of ${plural(races.length, "start")}`, nodes: [i], refs: refs(out2), rule: "Retirements in main races by starts. The save does not record why a car stopped." });
    const si = c.sets.findIndex((s) => s.id === "stops");
    if (si >= 0) {
      const s = c.sets[si];
      const d = col(s, "duration");
      const mid = [...Map.groupBy(s.rows.map((r, k) => ({ r, k })).filter((x) => (x.r[d] as number) > 0), (x) => x.r[1] as number)].filter(([, l]) => l.length >= 5).map(([t, l]) => ({ t, l, v: median(l.map((x) => x.r[d] as number))! })).sort((a, b) => a.v - b.v);
      const k = mid.findIndex((x) => x.t === i);
      if (k >= 0) out.push({ id: "stops", title: "Typical pit stop", value: fmtCell(mid[k].v, "sec"), text: `${ordinal(k + 1)} fastest of ${mid.length}, middle of ${mid[k].l.length} stops`, nodes: [i], refs: mid[k].l.map((x) => [si, x.k] as const), rule: "Median stationary time of the stored stops, constructors with at least five." });
    }
  }
  return out;
}

function race(c: Core, i: number): Note[] {
  const out: Note[] = [];
  const list = results(c).filter((r) => r.raceId === i && main(r));
  if (!list.length) return out;
  const name = (n: number) => c.nodes[n].n;
  const [first, second] = [1, 2].map((p) => list.find((r) => r.finishPosition === p));
  if (first?.totalTimeMs && second?.totalTimeMs && first.lapsCompleted === second.lapsCompleted && second.totalTimeMs > first.totalTimeMs) out.push({ id: "margin", title: "Won by", value: fmtCell(second.totalTimeMs - first.totalTimeMs, "sec"), text: `${name(first.driverId)} ahead of ${name(second.driverId)}`, nodes: [i, first.driverId, second.driverId], refs: [first.ref, second.ref], rule: "Elapsed time of the second minus that of the winner, same laps." });
  if (first?.gridPosition) out.push({ id: "from", title: "The winner started", value: `P${first.gridPosition}`, text: name(first.driverId), nodes: [i, first.driverId], refs: [first.ref], rule: "Grid position of the winner." });
  const { top: climb, same: climbs, more: climbed } = firstOf(list.filter((r) => classified(r) && r.gridPosition != null).sort((a, b) => gain(b) - gain(a)), gain);
  if (climb && climb.gridPosition! > climb.finishPosition!) out.push({ id: "climb", title: "Biggest climb", value: `+${climb.gridPosition! - climb.finishPosition!}`, text: `${name(climb.driverId)}, P${climb.gridPosition} to P${climb.finishPosition}${climbed}`, nodes: [i, ...climbs.map((r) => r.driverId)], refs: refs(climbs), rule: "Grid position minus finishing position." });
  const gone = list.filter((r) => r.status === "dnf");
  out.push({ id: "gone", title: "Did not finish", value: String(gone.length), text: gone.length ? gone.map((r) => name(r.driverId)).slice(0, 4).join(", ") + (gone.length > 4 ? ` and ${gone.length - 4} more` : "") : list.every(classified) ? "Every car was classified" : "No retirement is stored", nodes: [i, ...gone.map((r) => r.driverId)], refs: refs(gone), rule: "Retirements in the main race." });
  const { top: passes, same: passed, more: level } = firstOf(list.filter((r) => (r.overtakes ?? 0) > 0).sort((a, b) => b.overtakes! - a.overtakes!), (r) => r.overtakes!);
  if (passes) out.push({ id: "passes", title: "Most overtakes", value: String(passes.overtakes), text: name(passes.driverId) + level, nodes: [i, ...passed.map((r) => r.driverId)], refs: refs(passed), rule: "Overtakes won, as the game counts them." });
  return out;
}

function circuit(c: Core, i: number): Note[] {
  const out: Note[] = [];
  const held = c.below[i].filter((n) => c.nodes[n].k === "race");
  const list = results(c).filter((r) => held.includes(r.raceId) && main(r));
  const run = [...new Set(list.map((r) => r.raceId))];
  if (!run.length) return out;
  const name = (n: number) => c.nodes[n].n;
  const wins = list.filter((r) => r.finishPosition === 1);
  const top = [...Map.groupBy(wins, (r) => r.driverId)].sort((a, b) => b[1].length - a[1].length);
  if (top[0]?.[1].length > 1 && top[0][1].length !== top[1]?.[1].length) out.push({ id: "king", title: "Most wins here", value: String(top[0][1].length), text: `${name(top[0][0])}, of ${plural(run.length, "race")}`, nodes: [i, top[0][0]], refs: refs(top[0][1]), rule: "Main races won at this circuit." });
  if (run.length >= 2) {
    const front = wins.filter((r) => r.gridPosition === 1);
    out.push({ id: "pole", title: "Won from the first place on the grid", value: `${front.length} of ${wins.length}`, text: "How much the grid decided here", nodes: [i, ...front.map((r) => r.raceId)], refs: refs(wins), rule: "Winners of main races who started first." });
    const starts = list.filter((r) => r.status !== "dns");
    const gone = starts.filter((r) => r.status === "dnf");
    out.push({ id: "gone", title: "Did not finish", value: `${Math.round((gone.length / starts.length) * 100)}%`, text: `${gone.length} of ${plural(starts.length, "start")}`, nodes: [i], refs: refs(gone), rule: "Retirements in main races by starts." });
  }
  return out;
}

function season(c: Core, i: number): Note[] {
  const out: Note[] = [];
  const list = results(c).filter((r) => r.seasonId === i);
  if (!list.length) return out;
  const name = (n: number) => c.nodes[n].n;
  const table = standings(c, i);
  const done = finished(c, i);
  if (table.length > 1) out.push({ id: "gap", title: done ? "Title decided by" : "Gap at the top", value: `${fmtCell(Math.round((table[0].points - table[1].points) * 10) / 10, "points")} pts`, text: `${name(table[0].key)} ahead of ${name(table[1].key)}`, nodes: [i, table[0].key, table[1].key], refs: refs(list.filter((r) => r.driverId === table[0].key || r.driverId === table[1].key)), rule: "Points of the first minus points of the second, sprints included." });
  const wins = list.filter((r) => main(r) && r.finishPosition === 1);
  const who = [...new Set(wins.map((r) => r.driverId))];
  if (wins.length > 1) out.push({ id: "winners", title: "Different winners", value: String(who.length), text: who.slice(0, 5).map(name).join(", "), nodes: [i, ...who], refs: refs(wins), rule: "Drivers who won a main race of the season." });
  const row = longest(wins);
  if (row.length >= 2) out.push({ id: "row", title: "Most wins in a row", value: String(row.length), text: name(row[0].driverId), nodes: [i, row[0].driverId], refs: refs(row), rule: "Consecutive main races of the season won by one driver." });
  return out;
}
/** Longest stretch of wins by one driver, in the order of the races. */
export function longest(wins: CoreResult[]): CoreResult[] {
  let best: CoreResult[] = [];
  let run: CoreResult[] = [];
  for (const w of wins) {
    run = run.length && run[0].driverId === w.driverId ? [...run, w] : [w];
    if (run.length > best.length) best = run;
  }
  return best;
}

function person(c: Core, i: number): Note[] {
  const si = c.sets.findIndex((s) => s.id === (c.nodes[i].k === "staff" ? "staffratings" : "ratings"));
  if (si < 0) return [];
  const s = c.sets[si];
  const [r, v, m] = ["rating", "value", "max"].map((k) => col(s, k));
  const own = c.touching[i].filter((x) => x[0] === si).map((ref) => ({ ref, row: s.rows[ref[1]] as Cell[] })).filter((x) => typeof x.row[v] === "number");
  if (own.length < 3) return [];
  // Rated against everybody who has the same rating.
  const score = own.map((x) => {
    const all = s.rows.filter((y) => y[r] === x.row[r] && typeof y[v] === "number").map((y) => y[v] as number);
    return { ...x, better: all.filter((y) => y > (x.row[v] as number)).length + 1, same: all.filter((y) => y === x.row[v]).length - 1, of: all.length };
  }).filter((x) => x.of >= 5);
  const out: Note[] = [];
  const top = [...score].sort((a, b) => a.better / a.of - b.better / b.of)[0];
  if (top) out.push({ id: "rated", title: `Strongest rating: ${top.row[r]}`, value: String(top.row[v]), text: `${top.same ? "Joint " : ""}${ordinal(top.better)} of ${top.of} with this rating`, nodes: [i], refs: [top.ref], rule: "The stored rating that ranks highest among everyone who has it." });
  const room = own.filter((x) => typeof x.row[m] === "number").map((x) => ({ ...x, room: (x.row[m] as number) - (x.row[v] as number) })).sort((a, b) => b.room - a.room)[0];
  if (room?.room > 0) out.push({ id: "room", title: "Most room to grow", value: `+${fmtCell(Math.round(room.room), "int")}`, text: String(room.row[r]), nodes: [i], refs: [room.ref], rule: "Stored ceiling minus the present value." });
  return out;
}

export const about = (c: Core, i: number): Note[] => [...own(c, i), ...patternNotes(c, i)];

function own(c: Core, i: number): Note[] {
  switch (c.nodes[i].k) {
    case "driver": return [...racer(c, i, "driverId"), ...person(c, i)];
    case "team": return racer(c, i, "teamId");
    case "race": return race(c, i);
    case "circuit": return circuit(c, i);
    case "season": return season(c, i);
    case "staff": return person(c, i);
    default: return [];
  }
}
