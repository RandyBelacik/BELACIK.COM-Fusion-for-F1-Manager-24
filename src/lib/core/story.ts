import { seasonAt } from "./captions";
import { headToHead } from "@/lib/analytics/head-to-head";
import { circuitOf, finished, first, results, standings, type CoreResult } from "./facts";
import { rivalries } from "@/lib/analytics/records";
import { classified, runs } from "@/lib/analytics/patterns";
import { driverStandings, type StandingRow } from "@/lib/analytics/standings";
import { yearWindow } from "./commands";
import { careerCounts, earlier, prior, sourceOf, timeText } from "./earlier";
import { FORMATIONS, type FormationId } from "./layout";
import { day, findNode, fmtCell, nodeKey, ofKind, ptsText, type Core, type RecordRef } from "./model";
import { fieldOf, type Field } from "./field";
import { runOf, runOfSeasons, type Run } from "./run";
import { titleOf } from "./screens/patterns";
import { brief, racesOf, yearOf } from "./screens/base";
import { reached } from "./screens/life";
import { signals } from "./signals";

/** Two rivals for a title: where they stood in that season, and their points after each of its rounds. */
export type Duel = {
  over: boolean; gap: number; rounds: number;
  /** The same season weekend by weekend, for the two lights that race each other through it. */
  run: Run | null;
  sides: { node: number; /** In the table of the season; null over several seasons. */ place: number | null; team: string; points: number; wins: number; podiums: number; course: number[] }[];
};

/** One picture of the guided show: a shape, what is lit in it, and words that the lit records hold. */
export type Scene = { /** Seconds its records take to be listened to, one by one. */ listen?: number; id: string; /** The chapter it belongs to. */ act?: string; form: FormationId; head: string; title: string; figure?: string; text: string; nodes: number[]; refs: RecordRef[]; /** The season it is about: names in the picture say what was true then. */ season?: number; /** The two at the top of its table. */ duel?: Duel; /** All constructors of its season, round by round, in a picture of their own. */ field?: Field; /** Only this part of the career is drawn. */ span?: [number, number]; /** About the time before the career. */ past?: boolean };

const tidy = (x: number) => Math.round(x * 10) / 10;
const count = (n: number) => n.toLocaleString("en-GB");
const nameIn = (c: Core) => (i: number) => c.nodes[i].n;
const times = (n: number, one: string) => `${count(n)} ${n === 1 ? one : `${one}s`}`;
/** Shapes in which one driver or two can be followed race by race, in turn. */
const TURN: FormationId[] = ["crown", "cascade", "galaxy", "colosseum", "eight", "medusa"];

/** Two entrants of one season side by side: places, points and wins as the table has them, and the points after every round. */
function duelOf(c: Core, s: number, kind: "driver" | "team", a: StandingRow, b: StandingRow): Duel {
  const list = results(c).filter((r) => r.seasonId === s);
  const held = [...new Set(list.map((r) => r.round))].sort((x, y) => x - y);
  const side = (t: StandingRow): Duel["sides"][number] => {
    const own = list.filter((r) => (kind === "team" ? r.teamId : r.driverId) === t.key);
    let sum = 0;
    return {
      node: t.key, place: t.position, points: t.points, wins: t.wins, podiums: t.podiums,
      team: kind === "driver" ? c.nodes[own.at(-1)!.teamId].n : [...Map.groupBy(own, (r) => r.driverId)].sort((p, q) => q[1].length - p[1].length).slice(0, 2).map(([d]) => brief(c, d)).join(", "),
      course: held.map((round) => (sum = tidy(sum + own.reduce((n, r) => n + (r.round === round ? r.points : 0), 0)))),
    };
  };
  const title = titleOf(c, s, kind);
  const clinch = title?.clinchRound ?? null;
  const run = runOf(c, kind, [a.key, b.key], list);
  const left = new Map(title?.rounds.map((r) => [r.round, r.available]));
  const open = run?.steps.map((x) => left.get(list.find((r) => r.raceId === x.race)!.round) ?? NaN);
  // The round of the decision as a step of the run; only the leader of the table can have decided it.
  const decided = clinch == null || a.position !== 1 || !run ? null : run.steps.findIndex((x) => list.some((r) => r.raceId === x.race && r.round === clinch));
  return { over: finished(c, s), gap: tidy(a.points - b.points), rounds: racesOf(c, s).length, sides: [side(a), side(b)], run: run && { ...run, decided: decided != null && decided >= 0 ? decided : null, over: finished(c, s), ...(open?.every(Number.isFinite) ? { open } : {}) } };
}

/** What is set against each other: two drivers, two constructors or two seasons; `season` limits the first two to one year. */
export type Match = { sides: [number, number]; season?: number };
/** The address that runs a match through the Core. */
export function duelLink(c: Core, run: Run | null | undefined): string | null {
  if (!run) return null;
  const [a, b] = run.sides.map((n) => nodeKey(c.nodes[n]));
  return `/core?duel=${a},${b}${run.season == null ? "" : `&in=${yearOf(c, run.season)}`}`;
}
/** Reads the address of a match. */
export function readMatch(c: Core, line: string | null, year: string | null): Match | null {
  const [a, b, more] = (line ?? "").slice(0, 200).split(",").map((k) => findNode(c, k));
  if (more != null || a == null || b == null || a < 0 || b < 0 || a === b || c.nodes[a].k !== c.nodes[b].k || !["driver", "team", "season"].includes(c.nodes[a].k)) return null;
  const season = year ? ofKind(c, "season").find((s) => yearOf(c, s) === year) : undefined;
  return { sides: [a, b], season };
}
/** Everything a driver or constructor raced, one result after the other, to be listened to: in the shape whose height is what the tone says. */
export function listenTo(c: Core, node: number): Scene | null {
  const own = results(c).filter((r) => r.session === "race" && (c.nodes[node]?.k === "team" ? r.teamId : r.driverId) === node);
  if (!own.length || !["driver", "team"].includes(c.nodes[node].k)) return null;
  const placed = own.filter((r) => r.finishPosition != null);
  const wins = placed.filter((r) => r.finishPosition === 1).length;
  return {
    id: `listen-${node}`, form: "vortex", head: "Listen to a career", title: c.nodes[node].n, figure: times(own.length, "race result"),
    text: `One tone for every place at the flag, the higher the better.${wins ? ` ${wins === 1 ? "The win rings" : `The ${count(wins)} wins ring`} the longest.` : ""}${placed.length < own.length ? ` ${times(own.length - placed.length, "result")} without a place ${own.length - placed.length === 1 ? "lights" : "light"} up in silence.` : ""}`,
    nodes: [node], refs: own.map((r) => r.ref), listen: Math.min(60, Math.max(3, own.length * 0.2)),
  };
}
/** A match as one scene of the show: two lights through the same races, in the shape that shows it best. */
export function matchScene(c: Core, { sides, season }: Match): Scene | null {
  const name = nameIn(c);
  const kind = c.nodes[sides[0]].k;
  if (kind === "season") {
    const [a, b] = [...sides].sort((x, y) => Number(yearOf(c, x)) - Number(yearOf(c, y))) as [number, number];
    const run = runOfSeasons(c, a, b);
    if (!run) return null;
    const rounds = run.steps.length;
    const races = new Set(run.steps.map((s) => s.race));
    const last = run.steps.at(-1)!;
    const side = (s: number, k: 0 | 1): Duel["sides"][number] => {
      const top = driverStandings(results(c).filter((r) => r.seasonId === s && r.round <= Math.max(...results(c).filter((q) => races.has(q.raceId)).map((q) => q.round))))[0];
      return { node: s, place: null, team: `${top ? name(top.key) : "—"} led`, points: last.points[k], wins: top?.wins ?? 0, podiums: top?.podiums ?? 0, course: run.steps.map((x) => x.points[k]) };
    };
    const gap = tidy(last.points[0] - last.points[1]);
    return {
      id: `match-${a}-${b}`, form: "collider", head: `Season against season, the first ${rounds} rounds of both`, title: gap ? `The leader of ${yearOf(c, gap > 0 ? a : b)} had more points` : "Both leaders had as many points",
      text: `${ptsText(Math.abs(gap))} apart after ${rounds} rounds. Every row is the same round of both seasons, with the points of whoever leads each table then.`, nodes: [], refs: [],
      duel: { over: finished(c, a) && finished(c, b), gap, rounds, run, sides: [side(a, 0), side(b, 1)] },
    };
  }
  const k = kind === "team" ? "team" : "driver";
  if (season != null) {
    const [a, b] = standings(c, season, k).filter((t) => sides.includes(t.key));
    if (!a || !b) return null;
    const year = yearOf(c, season);
    const done = finished(c, season);
    return {
      id: `match-${a.key}-${b.key}-${year}`, form: "crown", head: done ? `${year}, the whole season` : `${year}, so far`, season, title: a.position === b.position ? `${name(a.key)} and ${name(b.key)} are level` : done ? `${name(a.key)} beats ${name(b.key)}` : `${name(a.key)} is ahead of ${name(b.key)}`,
      duel: duelOf(c, season, k, a, b), text: `P${a.position} and P${b.position}, ${ptsText(tidy(a.points - b.points))} apart.`, nodes: [a.key, b.key],
      refs: results(c).filter((r) => r.seasonId === season && sides.includes(k === "team" ? r.teamId : r.driverId)).map((r) => r.ref), span: yearWindow(c, Number(year)),
    };
  }
  const key = k === "team" ? ("teamId" as const) : ("driverId" as const);
  const all = results(c).filter((r) => sides.includes(r[key]));
  const sum = (n: number) => tidy(all.reduce((t, r) => t + (r[key] === n ? r.points : 0), 0));
  const [a, b] = sum(sides[1]) > sum(sides[0]) ? [sides[1], sides[0]] : sides;
  const run = runOf(c, k, [a, b], all);
  if (!run) return null;
  const side = (n: number, i: 0 | 1): Duel["sides"][number] => {
    const races = all.filter((r) => r[key] === n && r.session === "race");
    return { node: n, place: null, points: sum(n), team: k === "driver" ? [...new Set(races.map((r) => name(r.teamId)))].join(", ") : [...new Set(races.map((r) => brief(c, r.driverId)))].slice(0, 4).join(", "), wins: races.filter((r) => classified(r) && r.finishPosition === 1).length, podiums: races.filter((r) => classified(r) && r.finishPosition! <= 3).length, course: run.steps.map((x) => x.points[i]) };
  };
  const gap = tidy(sum(a) - sum(b));
  const h = k === "driver" ? headToHead(a, b, all, []) : null;
  return {
    id: `match-${a}-${b}`, form: "ridge", head: `The entire career, ${times(run.steps.length, "race weekend")}`, title: gap ? `${name(a)} is ahead of ${name(b)}` : `${name(a)} and ${name(b)} are level`, nodes: [a, b], refs: all.map((r) => r.ref),
    text: `${fmtCell(gap, "points")} ${gap === 1 ? "point" : "points"} apart.${h && h.raceAhead[0] + h.raceAhead[1] ? ` ${brief(c, a)} finished ahead ${times(h.raceAhead[0], "time")}, ${brief(c, b)} ${times(h.raceAhead[1], "time")}.` : ""}`,
    duel: { over: false, gap, rounds: run.steps.length, run, sides: [side(a, 0), side(b, 1)] },
  };
}

/** Seasons that are told with their constructors and their race of the year besides the title fight: the newest. Older ones keep to the fight. */
const FULL = 4;
const birth = (c: Core, d: number) => { const v = c.nodes[d].facts?.find((f) => f[0] === "Born")?.[1]; return typeof v === "string" ? day(v) : null; };

/**
 * The race of a season: the win from furthest back, and where every winner came from the first three places, the biggest climb.
 * Null when nobody came from far.
 */
function raceOfTheYear(c: Core, list: readonly CoreResult[]): { r: CoreResult; won: boolean } | null {
  const main = list.filter((r) => r.session === "race" && classified(r) && r.gridPosition != null && r.gridPosition > 0);
  const win = main.filter((r) => r.finishPosition === 1).sort((a, b) => b.gridPosition! - a.gridPosition! || a.day - b.day)[0];
  if (win && win.gridPosition! >= 4) return { r: win, won: true };
  const climb = [...main].sort((a, b) => b.gridPosition! - b.finishPosition! - (a.gridPosition! - a.finishPosition!) || a.day - b.day)[0];
  return climb && climb.gridPosition! - climb.finishPosition! >= 6 ? { r: climb, won: false } : null;
}

/** The career told in chapters: what it holds, every season with its fight, its constructors and its race, who stood out, single moments, and where it stands. Built from the same rules as the findings. */
export function story(c: Core): Scene[] {
  const name = nameIn(c);
  const all = results(c);
  const main = all.filter((r) => r.session === "race");
  const races = new Set(all.map((r) => r.raceId)).size;
  const out: Scene[] = [];
  const own = c.career.playerTeam ?? -1;
  const refs = (l: readonly CoreResult[]) => l.map((r) => r.ref);
  const raced = ofKind(c, "season").filter((s) => all.some((r) => r.seasonId === s));
  out.push({ id: "start", act: "The career", form: "galaxy", head: c.career.demo ? "Demo career, fictional" : "Career", title: c.career.name, figure: times(races, "race"), text: `${raced.length > 1 ? `${times(raced.length, "season")}, ` : ""}${count(ofKind(c, "driver").length)} drivers and ${count(ofKind(c, "team").length)} constructors: ${count(c.total)} records in one Core.`, nodes: [], refs: [] });

  const told = new Set<string>();
  for (const s of raced) {
    const table = standings(c, s);
    if (table.length < 2) continue;
    const done = finished(c, s);
    const year = Number(c.nodes[s].a?.[0]);
    const act = String(year);
    const [a, b] = table;
    const list = all.filter((r) => r.seasonId === s);
    const run = new Set(list.map((r) => r.raceId)).size;
    const gap = tidy(a.points - b.points);
    const level = table.slice(2).filter((t) => t.points === b.points);
    const decided = titleOf(c, s, "driver")?.clinchRound ?? null;
    const planned = c.below[s].filter((n) => c.nodes[n].k === "race").length;
    const span = Number.isFinite(year) ? yearWindow(c, year) : undefined;
    const head = done ? `${year}, the whole season` : `${year}, after ${run} ${run === 1 ? "race" : "races"}`;
    const full = raced.indexOf(s) >= raced.length - FULL;
    const cars = standings(c, s, "team");
    const mine = own >= 0 ? cars.find((t) => t.key === own) : undefined;
    const ours = mine && `${name(own)}: P${mine.position} of the constructors with ${fmtCell(mine.points, "points")} ${mine.points === 1 ? "point" : "points"}.`;
    const say = [
      gap ? `${fmtCell(gap, "points")} ${gap === 1 ? "point" : "points"} between them${done ? "" : `, ${planned - run} ${planned - run === 1 ? "round" : "rounds"} to go`}.` : `Level on points${a.position === b.position ? "" : "; the better places decide"}.`,
      decided != null && (decided < planned ? `Decided after round ${decided} of ${planned}.` : "Decided in the last race."),
      level.length > 0 && b.points > 0 && `${level.map((t) => name(t.key)).join(" and ")} ${level.length === 1 ? "has" : "have"} as many points as P${b.position}.`,
      !full && ours,
    ].filter(Boolean).join(" ");
    out.push({
      id: `season-${year}`, act, form: TURN[raced.indexOf(s) % TURN.length], head,
      title: a.position === b.position ? `${name(a.key)} and ${name(b.key)} are level` : done ? `${name(a.key)} beats ${name(b.key)}` : `${name(a.key)} leads ${name(b.key)}`, season: s,
      duel: duelOf(c, s, "driver", a, b),
      text: say,
      nodes: [a.key, b.key], refs: refs(list.filter((r) => r.driverId === a.key || r.driverId === b.key)), span,
    });
    if (!full) continue;
    if (cars.length > 1 && cars[0].points > 0) {
      const [x, y] = cars;
      const ahead = tidy(x.points - y.points);
      const share = Math.round((x.points / cars.reduce((n, t) => n + t.points, 0)) * 100);
      out.push({
        id: `cars-${year}`, act, form: "river", season: s, span, field: fieldOf(c, s) ?? undefined, head: `${year}, the constructors`, title: ahead ? `${name(x.key)} ${done ? "wins" : "leads"}` : `${name(x.key)} and ${name(y.key)} are level`, figure: ptsText(x.points),
        text: `${ahead ? `${ptsText(ahead)} more than ${name(y.key)}` : `As many as ${name(y.key)}`}, and ${share}% of all points of the season${done ? "" : " so far"}.${ours && own !== x.key ? ` ${ours}` : ""}`,
        nodes: [...new Set([x.key, ...(mine ? [own] : [y.key])])], refs: refs(list.filter((r) => r.teamId === x.key || r.teamId === (mine ? own : y.key))),
      });
    }
    const best = raceOfTheYear(c, list);
    if (best) {
      const { r, won } = best;
      told.add(`${r.raceId} ${r.driverId}`);
      const next = won ? list.find((q) => q.raceId === r.raceId && q.session === "race" && q.finishPosition === 2) : undefined;
      const by = next && r.totalTimeMs != null && next.totalTimeMs != null && next.lapsCompleted === r.lapsCompleted && next.totalTimeMs > r.totalTimeMs ? (next.totalTimeMs - r.totalTimeMs) / 1000 : null;
      out.push({
        id: `day-${year}`, act, form: "tracks", season: s, span, head: `${year}, ${won ? "the win from furthest back" : "the biggest climb"}`, title: name(r.raceId), figure: `P${r.gridPosition} to P${r.finishPosition}`,
        text: `${name(r.driverId)} for ${name(r.teamId)}${by != null ? `, ${by.toFixed(1)} s ahead of ${name(next!.driverId)}` : ""}. ${won ? (main.some((q) => q !== r && q.seasonId === s && classified(q) && q.finishPosition === 1 && (q.gridPosition ?? 0) >= r.gridPosition!) ? "Nobody won from further back that year." : "Nobody else won from so far back that year.") : "Every winner of that year started from the first three places."}`,
        nodes: [r.driverId, r.raceId], refs: [r.ref],
      });
    }
  }

  // Who stood out over the whole career.
  const people = "The drivers";
  const by = [...Map.groupBy(all, (r) => r.driverId)].map(([d, l]) => ({ d, l, starts: l.filter((r) => r.session === "race" && r.status !== "dns").length, points: tidy(l.reduce((n, r) => n + r.points, 0)), wins: l.filter((r) => r.session === "race" && classified(r) && r.finishPosition === 1).length }));
  const winners = by.filter((x) => x.wins).sort((x, y) => y.wins - x.wins || y.points - x.points);
  const won = main.filter((r) => classified(r) && r.finishPosition === 1);
  if (winners.length > 1) {
    const { top, same } = first(winners, (x) => x.wins);
    out.push({ id: "wins", act: people, form: "atom", head: "Most wins", title: same.length > 2 ? `${same.length} drivers` : same.map((x) => name(x.d)).join(" and "), figure: times(top!.wins, "win"), text: `${same.length > 1 ? "each, " : ""}of ${count(won.length)} races. ${times(winners.length, "driver")} won in this career.`, nodes: same.slice(0, 3).map((x) => x.d), refs: refs(won.filter((r) => same.some((x) => x.d === r.driverId))) });
  }
  const pace = by.filter((x) => x.starts >= 10 && x.points > 0).map((x) => ({ ...x, v: x.points / x.starts })).sort((x, y) => y.v - x.v);
  if (pace.length > 1) out.push({ id: "pace", act: people, form: "fan", head: "Points for each race", title: name(pace[0].d), figure: `${pace[0].v.toFixed(1)} points`, text: `a race, over ${times(pace[0].starts, "start")}, sprints included. Next: ${name(pace[1].d)} with ${pace[1].v.toFixed(1)}. At least ten starts.`, nodes: [pace[0].d, pace[1].d], refs: refs(main.filter((r) => r.driverId === pace[0].d || r.driverId === pace[1].d)) });
  const aged = won.flatMap((r) => { const b = birth(c, r.driverId); return b == null ? [] : [{ r, v: (r.day - b) / 365.2425 }]; }).sort((x, y) => x.v - y.v);
  if (winners.length > 2 && aged.length > 2 && aged[0].r.driverId !== aged.at(-1)!.r.driverId && Math.floor(aged.at(-1)!.v) - Math.floor(aged[0].v) > 2) {
    const [x, y] = [aged[0], aged.at(-1)!];
    out.push({ id: "ages", act: people, form: "arch", head: "The age of the winners", title: "Youngest and oldest winner", figure: `${Math.floor(x.v)} and ${Math.floor(y.v)}`, text: `${name(x.r.driverId)} won the ${name(x.r.raceId)} at ${Math.floor(x.v)}, ${name(y.r.driverId)} the ${name(y.r.raceId)} at ${Math.floor(y.v)}. Only races of this career.`, nodes: [x.r.driverId, y.r.driverId], refs: refs([x.r, y.r]) });
  }
  const pair = rivalries(all)[0];
  if (pair && pair.next > 3) out.push({ id: "rivals", act: people, form: "web", head: "The closest rivals", title: `${name(pair.a)} and ${name(pair.b)}`, figure: times(pair.next, "race"), text: `in which they finished right behind one another, ${pair.ahead * 2 >= pair.next ? `${name(pair.a)} ahead in ${pair.ahead}` : `${name(pair.b)} ahead in ${pair.next - pair.ahead}`} of them.`, nodes: [pair.a, pair.b], refs: refs(main.filter((r) => pair.raceIds.includes(r.raceId) && (r.driverId === pair.a || r.driverId === pair.b))) });

  // Findings that make a picture, each in the shape in which its records stand where they happened.
  const found = signals(c);
  const FORM: Record<string, FormationId> = { mates: "ropes", close: "comets", climb: "tracks", back: "abacus", wet: "globe", row: "tunnel", streak: "medusa", attrition: "harp", early: "cascade", stop: "tracks" };
  const add = (act: string, head: string, ids: string[], most: number) => {
    let n = 0;
    for (const id of ids) {
      const x = found.find((f) => f.id === id);
      if (!x || n >= most) continue;
      // What a season has told already is not told again.
      if ((id === "climb" || id === "back") && x.refs.every(([si, ri]) => { const q = c.sets[si].rows[ri]; return told.has(`${q[2]} ${q[0]}`); })) continue;
      n++;
      const early = id === "early" ? /with (\d+) rounds? left/.exec(x.text) : null;
      out.push({ id: x.id, act, form: FORM[id], head, title: x.title, figure: id === "wet" ? x.value.replace("/", " of ") : early ? `${early[1]} ${early[1] === "1" ? "round" : "rounds"} early` : x.value, text: id === "mates" ? `${x.text} in ${x.value} races that both finished.` : early ? `${x.text.replace(/, with .*$/, "")}, after ${x.value}.` : `${x.text}${x.text.endsWith(".") ? "" : "."}`, nodes: x.nodes, refs: x.refs, season: seasonAt(c, x.refs) });
    }
  };
  add(people, "In the same car", ["mates"], 1);
  add("Moments", "Moments", ["close", "back", "climb", "row", "streak", "wet", "early", "attrition", "stop"], 7);

  // Where it stands: the open fight, or everyone who took a title.
  const last = raced.at(-1);
  if (last != null) {
    const table = standings(c, last);
    const title = titleOf(c, last, "driver")?.rounds.at(-1);
    const planned = c.below[last].filter((n) => c.nodes[n].k === "race").length;
    const run = new Set(all.filter((r) => r.seasonId === last).map((r) => r.raceId)).size;
    if (!finished(c, last) && title && table.length > 1) {
      // Whoever has more points can still win when somebody with fewer can.
      const alive = table.slice(0, title.alive);
      const lead = alive.length > 1 ? tidy(alive[0].points - alive[1].points) : 0;
      const some = alive.slice(0, 3).map((t) => t.key);
      out.push({ id: "open", act: "Now", form: "cascade", season: last, span: yearWindow(c, Number(yearOf(c, last))), head: `${yearOf(c, last)}, what is open`, title: `${times(planned - run, "round")} to go`, figure: alive.length > 1 ? (lead ? ptsText(lead) : "Level") : "Decided",
        text: alive.length > 1 ? `${lead ? `between ${name(alive[0].key)} and ${name(alive[1].key)}` : `${name(alive[0].key)} and ${name(alive[1].key)} have as many points`}. ${ptsText(title.available)} can still be won${alive.length <= 6 ? `, and ${alive.length} drivers can still be champion` : ""}.` : `${name(table[0].key)} cannot be caught any more.`, nodes: some, refs: refs(all.filter((r) => r.seasonId === last && some.includes(r.driverId))) });
    }
    const champions = raced.filter((s) => finished(c, s)).map((s) => ({ s, t: standings(c, s)[0] })).filter((x) => x.t);
    if (champions.length > 1) {
      const who = [...new Set(champions.map((x) => x.t.key))];
      out.push({ id: "champions", act: "Now", form: "crown", head: "The champions", title: who.length === 1 ? name(who[0]) : champions.length > 4 ? `${times(who.length, "champion")}` : who.map(name).join(", "), figure: `${champions.length} titles`, text: `${champions.slice(-6).map((x) => `${yearOf(c, x.s)}: ${name(x.t.key)}, ${ptsText(x.t.points)}`).join(". ")}.`, nodes: who.slice(0, 4), refs: refs(champions.flatMap((x) => all.filter((r) => r.seasonId === x.s && r.driverId === x.t.key))) });
    }
  }
  out.push({ id: "end", act: "Now", form: "reactor", head: "The Core", title: "Now ask it", text: "Click any point, or close the show and type a question in the line at the lower edge.", nodes: [], refs: [] });
  return out;
}

/** Every shape of the Core, one after the other: what the career looks like in it, and how it is read. */
export function shapeStory(): Scene[] {
  return FORMATIONS.map((f, i) => ({ id: `shape-${f.id}`, form: f.id, head: `Shape ${i + 1} of ${FORMATIONS.length}`, title: f.label, text: f.reads, nodes: [], refs: [] }));
}

/** Whether there is a story to tell about a thing: a driver or a constructor with a race behind it. */
export const hasStory = (c: Core, i: number) => (c.nodes[i]?.k === "driver" || c.nodes[i]?.k === "team") && results(c).some((r) => r.session === "race" && (r.driverId === i || r.teamId === i));

const TOLD = ["life", "poster", "driver", "team"];
/** Address of the guided show about the one driver or constructor a window is about. */
export function storyLink(c: Core, spec: { id: string; keys?: string[] }): string | null {
  const key = TOLD.includes(spec.id) && spec.keys?.length === 1 ? spec.keys[0] : null;
  return key && hasStory(c, findNode(c, key)) ? `/core?show=${key}` : null;
}

/** The entire career of one driver or one constructor in scenes: every season beside the rival of that season, then what stands out. */
export function storyOf(c: Core, who: number): Scene[] {
  if (!hasStory(c, who)) return story(c);
  const name = nameIn(c);
  const kind = c.nodes[who].k === "team" ? "team" : "driver";
  const own = results(c).filter((r) => (kind === "team" ? r.teamId : r.driverId) === who);
  const main = own.filter((r) => r.session === "race" && r.status !== "dns");
  const n = careerCounts(c, who);
  const seasons = ofKind(c, "season").filter((s) => own.some((r) => r.seasonId === s));
  const refs = (l: CoreResult[]) => l.map((r) => r.ref);
  const at = (r: CoreResult) => `${name(r.raceId)}${kind === "team" ? `, ${brief(c, r.driverId)}` : ""}`;
  const out: Scene[] = [{
    id: "start", form: kind === "team" ? "aurora" : "fan", head: kind === "team" ? "Constructor" : "Driver", title: name(who), figure: n.titles ? times(n.titles, "title") : n.wins ? times(n.wins, "win") : n.points ? `${fmtCell(n.points, "points")} ${n.points === 1 ? "point" : "points"}` : times(n.starts ?? 0, kind === "team" ? "race" : "start"),
    text: `${seasons.length > 1 ? `${yearOf(c, seasons[0])} to ${yearOf(c, seasons.at(-1)!)}` : yearOf(c, seasons[0])}: ${times(n.starts ?? 0, kind === "team" ? "race" : "start")}, ${times(n.wins ?? 0, "win")}, ${times(n.podiums ?? 0, "podium")}, ${ptsText(n.points)}.`,
    nodes: [who], refs: refs(own),
  }];
  const before = earlier(c).get(who);
  const old = (before?.seasons ?? []).filter((s) => s.place != null);
  if (old.length) {
    const top = Math.min(...old.map((s) => s.place!));
    const best = old.filter((s) => s.place === top);
    out.push({ id: "before", form: "reactor", head: "Before the career", title: top === 1 ? "Champion" : "Best place in the championship", figure: top === 1 ? times(best.length, "title") : `P${top}`, text: `${best.map((s) => s.season).join(", ")}. Known: ${old.length > 1 ? `${old[0].season} to ${old.at(-1)!.season}` : old[0].season}, not played in this career. ${sourceOf(c)}`, nodes: [who, ...ofKind(c, "past").filter((p) => old.some((s) => String(s.season) === String(c.nodes[p].id)))], refs: [], past: true });
  }
  for (const [i, s] of seasons.entries()) {
    const table = standings(c, s, kind);
    const me = table.find((t) => t.key === who);
    if (!me || table.length < 2) continue;
    // Whoever stood next to them at the top: the runner-up of a champion, the champion of everyone else.
    const other = table.find((t) => t.key !== who)!;
    const done = finished(c, s);
    const year = yearOf(c, s);
    const l = main.filter((r) => r.seasonId === s);
    const ends = l.filter(classified).map((r) => r.finishPosition!);
    const mean = ends.length ? ends.reduce((a, b) => a + b, 0) / ends.length : null;
    const out_ = l.filter((r) => r.status === "dnf").length;
    const mates = kind === "driver" ? [...Map.groupBy(results(c).filter((r) => r.seasonId === s && r.session === "race" && r.driverId !== who && l.some((q) => q.raceId === r.raceId && q.teamId === r.teamId)), (r) => r.driverId)].sort((a, b) => b[1].length - a[1].length).slice(0, 1) : [];
    const level = me.position === other.position;
    const say = [
      kind === "driver" && `For ${[...new Set(l.map((r) => name(r.teamId)))].join(" and ")}.`,
      mean != null && `Average finish ${fmtCell(tidy(mean), "num")}, ${out_ ? `${times(out_, "retirement")}` : "no retirement"}.`,
      ...mates.map(([d, m]) => { const h = headToHead(who, d, m.concat(l), []); return `${h.raceAhead[0]} to ${h.raceAhead[1]} in races against ${name(d)} in the same car.`; }),
    ].filter(Boolean).join(" ");
    out.push({
      id: `season-${year}`, form: TURN[i % TURN.length], head: done ? `${year}, the whole season` : `${year}, after ${times(new Set(results(c).filter((r) => r.seasonId === s && r.session === "race").map((r) => r.raceId)).size, "race")}`, season: s,
      title: level ? `Level with ${name(other.key)}` : me.position === 1 ? (done ? "Champion" : "In the lead") : `P${me.position} ${done ? "in the end" : "so far"}`,
      duel: me.position < other.position ? duelOf(c, s, kind, me, other) : duelOf(c, s, kind, other, me), text: say, nodes: [who, other.key], refs: refs(own.filter((r) => r.seasonId === s)), span: yearWindow(c, Number(year)),
    });
  }
  const add = (id: string, form: FormationId, head: string, title: string, figure: string, text: string, nodes: number[], l: CoreResult[]) => out.push({ id, form, head, title, figure, text, nodes: [who, ...nodes], refs: refs(l), season: seasonAt(c, refs(l)) });
  const won = main.filter((r) => classified(r) && r.finishPosition === 1);
  // Only what was the first of a life is told as a first; otherwise the first win of the career says which one it was.
  const got = reached(c, who);
  const first = (["wins", "podiums", "points"] as const).flatMap((k) => got.list.find((m) => m.kind === k && m.n === 1 && !got.within.has(k)) ?? [])[0];
  const had = prior(c, who, "wins");
  if (!first && won.length) {
    const r = won[0];
    add("first", "globe", "First win of this career", name(r.raceId), had.exact ? `Win ${count(had.n + 1)}` : "", `${kind === "team" ? `${name(r.driverId)}: ` : ""}${r.gridPosition != null ? `from P${r.gridPosition}, ` : ""}after ${times(new Set(main.filter((q) => q.day < r.day).map((q) => q.raceId)).size, "race")} of this career.${had.first ? ` The first of all: ${timeText(had.first)}.` : ""}`, [r.raceId], own.filter((q) => q.raceId === r.raceId));
  }
  if (first) {
    const l = own.filter((r) => r.raceId === first.raceId);
    const r = [...l].filter((q) => q.session === "race").sort((a, b) => (a.finishPosition ?? 99) - (b.finishPosition ?? 99))[0] ?? l[0];
    add("first", "globe", "The first time", name(first.raceId), { wins: "First win", podiums: "First podium", points: "First points" }[first.kind as string]!, `${kind === "team" ? `${name(r.driverId)}: ` : ""}P${r.finishPosition}${r.gridPosition != null ? ` from P${r.gridPosition}` : ""}, after ${times(new Set(main.filter((q) => q.day < r.day).map((q) => q.raceId)).size, "race")} of this career.`, [first.raceId], l);
  }
  const byRace = kind === "driver" ? main : [...Map.groupBy(main, (r) => r.raceId).values()].map((l) => [...l].sort((a, b) => (classified(a) ? a.finishPosition! : 99) - (classified(b) ? b.finishPosition! : 99))[0]);
  const row = ([["wins", "Wins in a row", (r) => classified(r) && r.finishPosition === 1], ["podiums", "Podiums in a row", (r) => classified(r) && r.finishPosition! <= 3], ["points", "Races in a row in the points", (r) => r.points > 0]] as [string, string, (r: CoreResult) => boolean][]).map(([id, label, ok]) => ({ id, label, run: runs(byRace, ok).longest })).find((x) => x.run.length > 2);
  if (row) add("row", "tunnel", "The longest run", row.label, times(row.run.length, "race"), `From the ${name(row.run[0].raceId)} to the ${name(row.run.at(-1)!.raceId)}.`, [], row.run);
  const climb = main.filter((r) => classified(r) && r.gridPosition != null && r.gridPosition > r.finishPosition!).sort((a, b) => b.gridPosition! - b.finishPosition! - (a.gridPosition! - a.finishPosition!))[0];
  if (climb) add("climb", "tracks", "The biggest climb", at(climb), `+${climb.gridPosition! - climb.finishPosition!}`, `From P${climb.gridPosition} on the grid to P${climb.finishPosition} at the flag.`, [climb.raceId], [climb]);
  const home = [...Map.groupBy(main, (r) => circuitOf(c, r.raceId))].filter(([k, l]) => k >= 0 && new Set(l.map((r) => r.raceId)).size > 1).map(([k, l]) => ({ k, l, points: l.reduce((a, r) => a + r.points, 0) / new Set(l.map((r) => r.raceId)).size })).sort((a, b) => b.points - a.points)[0];
  if (home?.points) add("circuit", "tracks", "Where it goes well", name(home.k), `${fmtCell(tidy(home.points), "points")} points`, `a race, over ${times(new Set(home.l.map((r) => r.raceId)).size, "visit")}: ${home.l.map((r) => (r.finishPosition != null ? `P${r.finishPosition}` : "retired")).join(", ")}.`, [home.k], home.l);
  if (kind === "driver") {
    const rival = rivalries(results(c)).filter((p) => p.a === who || p.b === who)[0];
    if (rival && rival.next > 2) {
      const other = rival.a === who ? rival.b : rival.a;
      const ahead = rival.a === who ? rival.ahead : rival.next - rival.ahead;
      add("rival", "web", "The closest rival", name(other), times(rival.next, "race"), `in which they finished right behind one another, ${ahead} of them with ${name(who)} ahead.`, [other], results(c).filter((r) => r.session === "race" && rival.raceIds.includes(r.raceId) && (r.driverId === who || r.driverId === other)));
    }
  } else {
    const best = [...Map.groupBy(own, (r) => r.driverId)].map(([d, l]) => ({ d, l, p: tidy(l.reduce((a, r) => a + r.points, 0)) })).sort((a, b) => b.p - a.p)[0];
    if (best?.p) add("best", "ropes", "Most points for the constructor", name(best.d), ptsText(best.p), `of the ${fmtCell(n.points, "points")} of the constructor, in ${times(best.l.filter((r) => r.session === "race").length, "start")}.`, [best.d], best.l);
  }
  if (won.length > 1) add("wins", "atom", "Every win", times(won.length, "win"), `${Math.round((won.length / new Set(main.map((r) => r.raceId)).size) * 100)}%`, `of the races of this career, at ${times(new Set(won.map((r) => circuitOf(c, r.raceId))).size, "circuit")}.`, won.map((r) => r.raceId), won);
  out.push({ id: "end", form: "reactor", head: name(who), title: "The whole picture", text: `Lit: ${count(own.length)} results. Close the show and write "entire career ${name(who)}" for every table, or "poster ${name(who)}" for a picture to keep.`, nodes: [who], refs: refs(own) });
  return out;
}
