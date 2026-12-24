import { classified } from "@/lib/analytics/patterns";
import { fmtDate } from "@/lib/format";
import { careerCounts, kindOf } from "./earlier";
import { finished, results, standings, type CoreResult } from "./facts";
import { fmtCell, type Core } from "./model";
import { brief, code, colour, name, placeText, racesOf, seasonsRun, yearOf } from "./screens/base";

/**
 * A driver, a constructor or a season as a picture. Every race is one angle, in the order of the calendar; the further out,
 * the better the finish. Nothing in it is decoration: each ray and each line can be read back as a result.
 */
export type Slot = { node: number; season: number; code: string; label: string };
/** `q`: 1 for a win, 0 for the last place of the largest field; null without a classification. */
export type Ray = { slot: number; q: number | null; place: number | null; color: string | null; says: string };
export type Course = { node: number; name: string; color: string | null; rank: number; q: (number | null)[] };
export type PosterData = {
  kind: "driver" | "team" | "season" | "career";
  node: number;
  title: string;
  sub: string;
  foot: string;
  centre: { value: string; label: string };
  figures: [label: string, value: string][];
  slots: Slot[];
  /** Neighbouring slots of one season: its year, and the place in the championship once it is over. */
  arcs: { label: string; from: number; to: number; place: number | null; champion: boolean }[];
  rays: Ray[];
  courses: Course[];
};

const said = (c: Core, r: CoreResult) => `${name(c, r.raceId)}: ${r.finishPosition != null ? `P${r.finishPosition}` : placeText(r)}${r.gridPosition != null ? ` from P${r.gridPosition}` : ""}${r.points ? `, ${fmtCell(r.points, "points")} points` : ""}`;
const slotOf = (c: Core, race: number, season: number): Slot => ({ node: race, season, code: code(c, race), label: name(c, race) });
const footOf = (c: Core) => `F1 Manager 24 career${c.career.asOf ? `, as of ${fmtDate(c.career.asOf)}` : ""}${c.career.demo ? ", fictional demo data" : ""}`;

/** The whole career has no point of its own in the graph; this stands for it. */
export const CAREER = -1;
/** Every season on one ring: the winners at the rim and the ten best of the career as lines through all its races. */
function careerPoster(c: Core, main: CoreResult[], until: number, share: (r: CoreResult) => number | null): PosterData | null {
  const seasons = seasonsRun(c).filter((s) => main.some((r) => r.seasonId === s));
  const slots = seasons.flatMap((s) => racesOf(c, s).filter((r) => main.some((q) => q.raceId === r)).map((r) => slotOf(c, r, s)));
  if (!slots.length) return null;
  const years = seasons.map((s) => yearOf(c, s));
  const over = (s: number) => finished(c, s, until);
  const best = [...Map.groupBy(results(c).filter((r) => r.day <= until), (r) => r.driverId)].map(([d, l]) => ({ d, p: l.reduce((a, r) => a + r.points, 0), w: l.filter((r) => r.session === "race" && r.finishPosition === 1).length })).sort((a, b) => b.p - a.p);
  const at = new Map(main.map((r) => [`${r.raceId} ${r.driverId}`, r]));
  return {
    kind: "career", node: CAREER, title: years.length > 1 ? `${years[0]} to ${years.at(-1)}` : years[0], foot: footOf(c),
    sub: seasons.filter(over).map((s) => `${yearOf(c, s)} ${brief(c, standings(c, s)[0].key)}`).join(", ") || c.career.name,
    centre: { value: String(slots.length), label: slots.length === 1 ? "race" : "races" },
    figures: best.slice(0, 5).map((r, i): [string, string] => [`${i + 1}. ${brief(c, r.d)}`, fmtCell(Math.round(r.p * 10) / 10, "points")]),
    slots,
    arcs: seasons.map((s, i) => { const l = slots.flatMap((x, k) => (x.season === s ? [k] : [])); return { label: years[i], from: l[0], to: l.at(-1)!, place: null, champion: false }; }),
    rays: slots.flatMap((x, slot) => main.filter((q) => q.raceId === x.node && q.finishPosition === 1).map((q): Ray => ({ slot, q: 1, place: 1, color: c.nodes[q.teamId]?.c ?? null, says: `${x.label}: won by ${name(c, q.driverId)}${q.gridPosition != null ? ` from P${q.gridPosition}` : ""}` }))),
    courses: best.slice(0, 10).map((r, i) => ({ node: r.d, name: name(c, r.d), color: colour(c, r.d), rank: i + 1, q: slots.map((x) => { const q = at.get(`${x.node} ${r.d}`); return q ? share(q) : null; }) })),
  };
}

/** Null when there is nothing to draw: no main race has been run. */
export function posterOf(c: Core, node: number, until = Infinity): PosterData | null {
  const kind = c.nodes[node]?.k;
  const main = results(c).filter((r) => r.session === "race" && r.day <= until);
  const field = Math.max(20, ...main.map((r) => r.finishPosition ?? 0));
  const share = (r: CoreResult) => (classified(r) ? 1 - (r.finishPosition! - 1) / (field - 1) : null);
  if (node === CAREER) return careerPoster(c, main, until, share);
  if (kind === "season") {
    const own = main.filter((r) => r.seasonId === node);
    const races = racesOf(c, node).filter((r) => own.some((q) => q.raceId === r));
    if (!races.length) return null;
    const table = standings(c, node, "driver", until);
    const cars = standings(c, node, "team", until);
    const over = finished(c, node, until);
    const at = new Map(own.map((r) => [`${r.raceId} ${r.driverId}`, r]));
    const year = yearOf(c, node);
    const top = table[0];
    return {
      kind, node, title: year, foot: footOf(c),
      sub: over ? `${name(c, top.key)}, ${name(c, cars[0].key)}` : `After ${races.length} of ${racesOf(c, node).length} races`,
      centre: { value: String(races.length), label: races.length === 1 ? "race" : "races" },
      figures: table.slice(0, 5).map((r, i): [string, string] => [`${i + 1}. ${brief(c, r.key)}`, fmtCell(r.points, "points")]),
      slots: races.map((r) => slotOf(c, r, node)),
      arcs: [],
      rays: races.flatMap((r, slot) => own.filter((q) => q.raceId === r && q.finishPosition === 1).map((q): Ray => ({ slot, q: 1, place: 1, color: c.nodes[q.teamId]?.c ?? null, says: `${name(c, r)}: won by ${name(c, q.driverId)}${q.gridPosition != null ? ` from P${q.gridPosition}` : ""}` }))),
      courses: table.map((r, i) => ({ node: r.key, name: name(c, r.key), color: colour(c, r.key, node), rank: i + 1, q: races.map((race) => { const q = at.get(`${race} ${r.key}`); return q ? share(q) : null; }) })),
    };
  }
  if (kind !== "driver" && kind !== "team") return null;
  const own = main.filter((r) => (kind === "team" ? r.teamId : r.driverId) === node && r.status !== "dns");
  if (!own.length) return null;
  const races = [...new Set(own.map((r) => r.raceId))];
  const slots = races.map((r) => slotOf(c, r, own.find((q) => q.raceId === r)!.seasonId));
  const n = careerCounts(c, node, until);
  const seasons = seasonsRun(c).filter((s) => slots.some((x) => x.season === s));
  const place = new Map(seasons.map((s) => [s, standings(c, s, kindOf(c, node), until).find((r) => r.key === node)?.position ?? null]));
  const years = seasons.map((s) => yearOf(c, s));
  const teams = kind === "driver" ? [...new Set(own.map((r) => r.teamId))].map((t) => name(c, t)) : [...Map.groupBy(own, (r) => r.driverId)].sort((a, b) => b[1].length - a[1].length).slice(0, 4).map(([d]) => brief(c, d));
  const centre: [number | null, string, string][] = [[n.titles, "title", "titles"], [n.wins, "win", "wins"], [n.podiums, "podium", "podiums"], [n.points, "point", "points"], kind === "team" ? [n.starts, "race", "races"] : [n.starts, "start", "starts"]];
  const [value, one, many] = centre.find(([v]) => v != null && v > 0) ?? centre[4];
  const over = (s: number) => finished(c, s, until);
  return {
    kind, node, title: name(c, node), foot: footOf(c),
    sub: [years.length > 1 ? `${years[0]} to ${years.at(-1)}` : years[0], teams.join(", ")].join(". "),
    centre: { value: fmtCell(value, "points"), label: value === 1 ? one : many },
    figures: [[kind === "team" ? "Races" : "Starts", n.starts], ["Wins", n.wins], ["Podiums", n.podiums], ["Poles", n.poles], ["Points", n.points], ["Titles", n.titles]].map(([k, v]): [string, string] => [k as string, `${fmtCell(v as number | null, "points")}${k === "Poles" && n.part?.includes("poles") ? "+" : ""}`]),
    slots,
    arcs: seasons.map((s, i) => { const l = slots.flatMap((x, k) => (x.season === s ? [k] : [])); return { label: years[i], from: l[0], to: l.at(-1)!, place: over(s) ? (place.get(s) ?? null) : null, champion: over(s) && place.get(s) === 1 }; }),
    rays: own.map((r) => ({ slot: races.indexOf(r.raceId), q: share(r), place: classified(r) ? r.finishPosition : null, color: c.nodes[r.teamId]?.c ?? null, says: kind === "team" ? `${name(c, r.driverId)}, ${said(c, r)}` : said(c, r) })),
    courses: [],
  };
}

/** Said in words, for whoever cannot see the picture and for the text of the window. */
export function posterText(p: PosterData): string {
  const best = p.rays.filter((r) => r.place === 1).length;
  return p.kind === "season" || p.kind === "career"
    ? `${p.title}: ${p.slots.length} races, ${p.courses.length} drivers. ${p.sub}. ${p.figures.map(([k, v]) => `${k} ${v}`).join(", ")}.`
    : `${p.title}, ${p.sub}. ${p.slots.length} races, ${best} won. ${p.figures.map(([k, v]) => `${k} ${v}`).join(", ")}.`;
}
