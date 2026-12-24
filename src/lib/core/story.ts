import { seasonAt } from "./captions";
import { headToHead } from "@/lib/analytics/head-to-head";
import { circuitOf, finished, results, standings, type CoreResult } from "./facts";
import { rivalries } from "@/lib/analytics/records";
import { classified, runs } from "@/lib/analytics/patterns";
import type { StandingRow } from "@/lib/analytics/standings";
import { yearWindow } from "./commands";
import { careerCounts, earlier, prior, sourceOf, timeText } from "./earlier";
import type { FormationId } from "./layout";
import { findNode, fmtCell, ofKind, type Core, type RecordRef } from "./model";
import { titleOf } from "./screens/patterns";
import { brief, racesOf, yearOf } from "./screens/base";
import { reached } from "./screens/life";
import { signals } from "./signals";

/** Two rivals for a title: where they stood in that season, and their points after each of its rounds. */
export type Duel = {
  over: boolean; gap: number; rounds: number;
  sides: { node: number; place: number; team: string; points: number; wins: number; podiums: number; course: number[] }[];
};

/** One picture of the guided show: a shape, what is lit in it, and words that the lit records hold. */
export type Scene = { id: string; form: FormationId; head: string; title: string; figure?: string; text: string; nodes: number[]; refs: RecordRef[]; /** The season it is about: names in the picture say what was true then. */ season?: number; /** The two at the top of its table. */ duel?: Duel; /** Only this part of the career is drawn. */ span?: [number, number]; /** About the time before the career. */ past?: boolean };

const tidy = (x: number) => Math.round(x * 10) / 10;
const count = (n: number) => n.toLocaleString("en-GB");
const nameIn = (c: Core) => (i: number) => c.nodes[i].n;
const times = (n: number, one: string) => `${count(n)} ${n === 1 ? one : `${one}s`}`;
/** Shapes in which one driver or two can be followed race by race, in turn. */
const TURN: FormationId[] = ["crown", "vortex", "ridge"];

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
  return { over: finished(c, s), gap: tidy(a.points - b.points), rounds: racesOf(c, s).length, sides: [side(a), side(b)] };
}

/** The career told in scenes: what it holds, season by season, then what the Core noticed. Built from the same rules as the findings. */
export function story(c: Core): Scene[] {
  const name = nameIn(c);
  const all = results(c);
  const races = new Set(all.map((r) => r.raceId)).size;
  const out: Scene[] = [];
  const own = c.career.playerTeam ?? -1;
  out.push({ id: "start", form: "reactor", head: c.career.demo ? "Demo career, fictional" : "Career", title: c.career.name, figure: count(c.total), text: `records in one Core. ${count(races)} race weekends, ${count(ofKind(c, "driver").length)} drivers and ${count(ofKind(c, "team").length)} constructors.`, nodes: [], refs: [] });

  for (const [i, s] of ofKind(c, "season").entries()) {
    const table = standings(c, s);
    if (table.length < 2) continue;
    const done = finished(c, s);
    const year = Number(c.nodes[s].a?.[0]);
    const [a, b] = table;
    const list = all.filter((r) => r.seasonId === s);
    const mine = own >= 0 ? standings(c, s, "team").find((t) => t.key === own) : undefined;
    const run = new Set(list.map((r) => r.raceId)).size;
    const gap = tidy(a.points - b.points);
    const level = table.slice(2).filter((t) => t.points === b.points);
    const decided = titleOf(c, s, "driver")?.clinchRound ?? null;
    const planned = c.below[s].filter((n) => c.nodes[n].k === "race").length;
    const say = [
      gap ? `${fmtCell(gap, "points")} ${gap === 1 ? "point" : "points"} between them${done ? "" : `, ${planned - run} ${planned - run === 1 ? "round" : "rounds"} to go`}.` : `Level on points${a.position === b.position ? "" : "; the better places decide"}.`,
      decided != null && (decided < planned ? `Decided after round ${decided} of ${planned}.` : "Decided in the last race."),
      level.length > 0 && b.points > 0 && `${level.map((t) => name(t.key)).join(" and ")} ${level.length === 1 ? "has" : "have"} as many points as P${b.position}.`,
      mine && `${name(own)}: P${mine.position} of the constructors with ${fmtCell(mine.points, "points")} ${mine.points === 1 ? "point" : "points"}.`,
    ].filter(Boolean).join(" ");
    out.push({
      id: `season-${year}`, form: TURN[i % TURN.length], head: done ? `${year}, the whole season` : `${year}, after ${run} ${run === 1 ? "race" : "races"}`,
      title: a.position === b.position ? `${name(a.key)} and ${name(b.key)} are level` : done ? `${name(a.key)} beats ${name(b.key)}` : `${name(a.key)} leads ${name(b.key)}`, season: s,
      duel: duelOf(c, s, "driver", a, b),
      text: say,
      nodes: [a.key, b.key], refs: all.filter((r) => r.seasonId === s && (r.driverId === a.key || r.driverId === b.key)).map((r) => r.ref), span: Number.isFinite(year) ? yearWindow(c, year) : undefined,
    });
  }
  const raced = ofKind(c, "season").filter((s) => all.some((r) => r.seasonId === s));
  if (raced.length > 1) out.push({ id: "side", form: "collider", head: "Season against season", title: "The same day, the same angle", figure: `${raced.length} seasons`, text: "One disc for each on a common axis, winners in the middle. Write two years, such as " + `${c.nodes[raced.at(-2)!].a?.[0]} vs ${c.nodes[raced.at(-1)!].a?.[0]}, to set them against each other.`, nodes: [], refs: [] });
  // Findings that make a picture, each in the shape that shows it best.
  const FORM: Record<string, FormationId> = { row: "ridge", streak: "dial", climb: "hourglass", back: "hourglass", wet: "globe", home: "tracks", close: "globe", mates: "city", moves: "orbits", attrition: "wall", passes: "wall", title: "wall", stop: "reactor", money: "cortex", cost: "cortex", unread: "archive", elo: "city", early: "ridge", shuffled: "wall", share: "collider", now: "dial" };
  const found = signals(c);
  for (const id of ["row", "streak", "climb", "back", "close", "wet", "home", "mates", "title", "early", "share", "elo", "shuffled", "now", "passes", "attrition", "stop", "moves", "cost", "money", "unread"]) {
    const x = found.find((f) => f.id === id);
    if (x) out.push({ id: x.id, form: FORM[id], head: "What the Core noticed", title: x.title, figure: x.value, text: `${x.text}${x.text.endsWith(".") ? "" : "."}`, nodes: x.nodes, refs: x.refs, season: seasonAt(c, x.refs) });
  }
  out.push({ id: "end", form: "reactor", head: "The Core", title: "Now ask it", text: "Click any point, or close the show and type a question in the line at the lower edge.", nodes: [], refs: [] });
  return out;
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
    id: "start", form: "reactor", head: kind === "team" ? "Constructor" : "Driver", title: name(who), figure: n.titles ? times(n.titles, "title") : n.wins ? times(n.wins, "win") : n.points ? `${fmtCell(n.points, "points")} ${n.points === 1 ? "point" : "points"}` : times(n.starts ?? 0, kind === "team" ? "race" : "start"),
    text: `${seasons.length > 1 ? `${yearOf(c, seasons[0])} to ${yearOf(c, seasons.at(-1)!)}` : yearOf(c, seasons[0])}: ${times(n.starts ?? 0, kind === "team" ? "race" : "start")}, ${times(n.wins ?? 0, "win")}, ${times(n.podiums ?? 0, "podium")}, ${fmtCell(n.points, "points")} points.`,
    nodes: [who], refs: refs(own),
  }];
  const before = earlier(c).get(who);
  const old = (before?.seasons ?? []).filter((s) => s.place != null);
  if (old.length) {
    const top = Math.min(...old.map((s) => s.place!));
    const best = old.filter((s) => s.place === top);
    out.push({ id: "before", form: "reactor", head: "Before the career", title: top === 1 ? `Champion ${best.length > 1 ? `${best.length} times` : `in ${best[0].season}`}` : `Best place P${top}`, figure: old.length > 1 ? `${old[0].season} to ${old.at(-1)!.season}` : String(old[0].season), text: `${best.map((s) => s.season).join(", ")}: P${top} in the final table. ${old.length > 1 ? "These seasons were" : "That season was"} not played. ${sourceOf(c)}`, nodes: [who, ...ofKind(c, "past").filter((p) => old.some((s) => String(s.season) === String(c.nodes[p].id)))], refs: [], past: true });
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
    add("first", "globe", "First win of this career", had.exact ? `Win number ${count(had.n + 1)}` : name(r.raceId), had.exact ? name(r.raceId) : "", `${kind === "team" ? `${name(r.driverId)}: ` : ""}${r.gridPosition != null ? `from P${r.gridPosition}, ` : ""}after ${times(new Set(main.filter((q) => q.day < r.day).map((q) => q.raceId)).size, "race")} of this career.${had.first ? ` The first of all: ${timeText(had.first)}.` : ""}`, [r.raceId], own.filter((q) => q.raceId === r.raceId));
  }
  if (first) {
    const l = own.filter((r) => r.raceId === first.raceId);
    const r = [...l].filter((q) => q.session === "race").sort((a, b) => (a.finishPosition ?? 99) - (b.finishPosition ?? 99))[0] ?? l[0];
    add("first", "globe", "The first time", { wins: "First win", podiums: "First podium", points: "First points" }[first.kind as string]!, name(first.raceId), `${kind === "team" ? `${name(r.driverId)}: ` : ""}P${r.finishPosition}${r.gridPosition != null ? ` from P${r.gridPosition}` : ""}, after ${times(new Set(main.filter((q) => q.day < r.day).map((q) => q.raceId)).size, "race")} of this career.`, [first.raceId], l);
  }
  const byRace = kind === "driver" ? main : [...Map.groupBy(main, (r) => r.raceId).values()].map((l) => [...l].sort((a, b) => (classified(a) ? a.finishPosition! : 99) - (classified(b) ? b.finishPosition! : 99))[0]);
  const row = ([["wins", "Wins in a row", (r) => classified(r) && r.finishPosition === 1], ["podiums", "Podiums in a row", (r) => classified(r) && r.finishPosition! <= 3], ["points", "Races in a row in the points", (r) => r.points > 0]] as [string, string, (r: CoreResult) => boolean][]).map(([id, label, ok]) => ({ id, label, run: runs(byRace, ok).longest })).find((x) => x.run.length > 2);
  if (row) add("row", "ridge", "The longest run", row.label, String(row.run.length), `From the ${name(row.run[0].raceId)} to the ${name(row.run.at(-1)!.raceId)}.`, [], row.run);
  const climb = main.filter((r) => classified(r) && r.gridPosition != null && r.gridPosition > r.finishPosition!).sort((a, b) => b.gridPosition! - b.finishPosition! - (a.gridPosition! - a.finishPosition!))[0];
  if (climb) add("climb", "hourglass", "The biggest climb", at(climb), `+${climb.gridPosition! - climb.finishPosition!}`, `From P${climb.gridPosition} on the grid to P${climb.finishPosition} at the flag.`, [climb.raceId], [climb]);
  const home = [...Map.groupBy(main, (r) => circuitOf(c, r.raceId))].filter(([k, l]) => k >= 0 && new Set(l.map((r) => r.raceId)).size > 1).map(([k, l]) => ({ k, l, points: l.reduce((a, r) => a + r.points, 0) / new Set(l.map((r) => r.raceId)).size })).sort((a, b) => b.points - a.points)[0];
  if (home?.points) add("circuit", "tracks", "Where it goes well", name(home.k), `${fmtCell(tidy(home.points), "points")} a race`, `Race points over ${times(new Set(home.l.map((r) => r.raceId)).size, "visit")}: ${home.l.map((r) => (r.finishPosition != null ? `P${r.finishPosition}` : "retired")).join(", ")}.`, [home.k], home.l);
  if (kind === "driver") {
    const rival = rivalries(results(c)).filter((p) => p.a === who || p.b === who)[0];
    if (rival && rival.next > 2) {
      const other = rival.a === who ? rival.b : rival.a;
      const ahead = rival.a === who ? rival.ahead : rival.next - rival.ahead;
      add("rival", "city", "The closest rival", name(other), times(rival.next, "race"), `in which they finished right behind one another, ${ahead} of them with ${name(who)} ahead.`, [other], results(c).filter((r) => r.session === "race" && rival.raceIds.includes(r.raceId) && (r.driverId === who || r.driverId === other)));
    }
  } else {
    const best = [...Map.groupBy(own, (r) => r.driverId)].map(([d, l]) => ({ d, l, p: tidy(l.reduce((a, r) => a + r.points, 0)) })).sort((a, b) => b.p - a.p)[0];
    if (best?.p) add("best", "city", "Most points for the constructor", name(best.d), fmtCell(best.p, "points"), `of ${fmtCell(n.points, "points")}, in ${times(best.l.filter((r) => r.session === "race").length, "start")}.`, [best.d], best.l);
  }
  if (won.length > 1) add("wins", "wall", "Every win", times(won.length, "win"), `${Math.round((won.length / new Set(main.map((r) => r.raceId)).size) * 100)}%`, `of the races of this career, at ${times(new Set(won.map((r) => circuitOf(c, r.raceId))).size, "circuit")}.`, won.map((r) => r.raceId), won);
  out.push({ id: "end", form: "reactor", head: name(who), title: "The whole picture", text: `Lit: ${count(own.length)} results. Close the show and write "entire career ${name(who)}" for every table, or "poster ${name(who)}" for a picture to keep.`, nodes: [who], refs: refs(own) });
  return out;
}
