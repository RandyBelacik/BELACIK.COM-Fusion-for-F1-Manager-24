import { finished, results, standings } from "./facts";
import { yearWindow } from "./commands";
import type { FormationId } from "./layout";
import { fmtCell, ofKind, type Core, type RecordRef } from "./model";
import { signals } from "./signals";

/** One picture of the guided show: a shape, what is lit in it, and words that the lit records hold. */
export type Scene = { id: string; form: FormationId; head: string; title: string; figure?: string; text: string; nodes: number[]; refs: RecordRef[]; /** Only this part of the career is drawn. */ span?: [number, number] };

const count = (n: number) => n.toLocaleString("en-GB");

/** The career told in scenes: what it holds, season by season, then what the Core noticed. Built from the same rules as the findings. */
export function story(c: Core): Scene[] {
  const name = (i: number) => c.nodes[i].n;
  const all = results(c);
  const races = new Set(all.map((r) => r.raceId)).size;
  const out: Scene[] = [];
  const own = c.career.playerTeam ?? -1;
  out.push({ id: "start", form: "reactor", head: c.career.demo ? "Demo career, fictional" : "Career", title: c.career.name, figure: count(c.total), text: `records in one Core. ${count(races)} race weekends, ${count(ofKind(c, "driver").length)} drivers and ${count(ofKind(c, "team").length)} constructors.`, nodes: [], refs: [] });

  // Three shapes in which the two drivers can be followed race by race, in turn.
  const turn: FormationId[] = ["vortex", "ridge", "dial"];
  for (const [i, s] of ofKind(c, "season").entries()) {
    const table = standings(c, s);
    if (table.length < 2) continue;
    const done = finished(c, s);
    const year = Number(c.nodes[s].a?.[0]);
    const [a, b] = table;
    const mine = own >= 0 ? standings(c, s, "team").find((t) => t.key === own) : undefined;
    const run = new Set(all.filter((r) => r.seasonId === s).map((r) => r.raceId)).size;
    out.push({
      id: `season-${year}`, form: turn[i % turn.length], head: done ? `${year}, the whole season` : `${year}, after ${run} ${run === 1 ? "race" : "races"}`,
      title: done ? `${name(a.key)} is champion` : `${name(a.key)} leads`, figure: `${fmtCell(a.points, "points")} : ${fmtCell(b.points, "points")}`,
      text: `against ${name(b.key)}, with ${a.wins} ${a.wins === 1 ? "win" : "wins"} to ${b.wins}.${mine ? ` ${name(own)}: P${mine.position} with ${fmtCell(mine.points, "points")} ${mine.points === 1 ? "point" : "points"}.` : ""}`,
      nodes: [a.key, b.key], refs: all.filter((r) => r.seasonId === s && (r.driverId === a.key || r.driverId === b.key)).map((r) => r.ref), span: Number.isFinite(year) ? yearWindow(c, year) : undefined,
    });
  }
  const raced = ofKind(c, "season").filter((s) => all.some((r) => r.seasonId === s));
  if (raced.length > 1) out.push({ id: "side", form: "collider", head: "Season against season", title: "The same day, the same angle", figure: `${raced.length} seasons`, text: "One disc for each on a common axis, winners in the middle. Write two years, such as " + `${c.nodes[raced.at(-2)!].a?.[0]} vs ${c.nodes[raced.at(-1)!].a?.[0]}, to set them against each other.`, nodes: [], refs: [] });
  // Findings that make a picture, each in the shape that shows it best.
  const FORM: Record<string, FormationId> = { row: "ridge", streak: "dial", climb: "vortex", back: "vortex", wet: "globe", home: "globe", close: "globe", mates: "city", moves: "city", attrition: "wall", passes: "wall", title: "wall", stop: "reactor", money: "cortex", cost: "cortex", unread: "archive", elo: "city", early: "ridge", shuffled: "wall", share: "collider", now: "dial" };
  const found = signals(c);
  for (const id of ["row", "streak", "climb", "back", "close", "wet", "home", "mates", "title", "early", "share", "elo", "shuffled", "now", "passes", "attrition", "stop", "moves", "cost", "money", "unread"]) {
    const x = found.find((f) => f.id === id);
    if (x) out.push({ id: x.id, form: FORM[id], head: "What the Core noticed", title: x.title, figure: x.value, text: `${x.text}${x.text.endsWith(".") ? "" : "."}`, nodes: x.nodes, refs: x.refs });
  }
  out.push({ id: "end", form: "reactor", head: "The Core", title: "Now ask it", text: "Click any point, or close the show and type a question in the line at the lower edge.", nodes: [], refs: [] });
  return out;
}
