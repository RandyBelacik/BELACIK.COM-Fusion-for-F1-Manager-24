import { classified } from "@/lib/analytics/patterns";
import { fmtDate, fmtGap, fmtLapTime, fmtRaceTime } from "@/lib/format";
import { careerCounts, kindOf } from "./earlier";
import { circuitOf, finished, results, seasonOf, standings, type CoreResult } from "./facts";
import { outlineOf, RING } from "../tracks";
import { fmtCell, ptsText, type Core } from "./model";
import { leaders, runOf, shortOf, type Run } from "./run";
import { brief, code, colour, name, placeText, raceName, racesOf, seasonsRun, yearOf } from "./screens/base";

/**
 * A driver, a constructor, a race, a season or the career as a picture, in one of several designs (`DESIGNS`). Nothing in them is
 * decoration: each ray, tower and line can be read back as a result.
 */
export type Slot = { node: number; season: number; code: string; label: string; /** Outline of the circuit; a ring where nobody has it. */ path: string };
/** `q`: 1 for a win, 0 for the last place of the largest field; null without a classification. */
export type Ray = { slot: number; q: number | null; place: number | null; color: string | null; says: string; /** Who drove it. */ who: number; short: string };
export type Course = { node: number; name: string; color: string | null; rank: number; q: (number | null)[] };
export type PosterData = {
  kind: "driver" | "team" | "season" | "career" | "race";
  node: number;
  title: string;
  /** The title as short as it is still understood: for letters as large as the sheet. */
  word: string;
  sub: string;
  foot: string;
  centre: { value: string; label: string };
  figures: [label: string, value: string][];
  /** All that can stand under the name; `figures` are the ones that usually do. */
  pool: [label: string, value: string][];
  slots: Slot[];
  /** Neighbouring slots of one season: its year, and the place in the championship once it is over. */
  arcs: { label: string; from: number; to: number; place: number | null; champion: boolean }[];
  rays: Ray[];
  courses: Course[];
  /** Of one race: its circuit and everybody at the flag. */
  race?: { circuit: string; known: boolean; laps: number; cars: { node: number; short: string; code: string; color: string | null; place: number | null; /** Share of a lap behind the winner; null when lapped or out. */ back: number | null }[] };
};

const said = (c: Core, r: CoreResult) => `${name(c, r.raceId)}: ${r.finishPosition != null ? `P${r.finishPosition}` : placeText(r)}${r.gridPosition != null ? ` from P${r.gridPosition}` : ""}${r.points ? `, ${ptsText(r.points)}` : ""}`;
const slotOf = (c: Core, race: number, season: number): Slot => ({ node: race, season, code: code(c, race), label: name(c, race), path: outlineOf(name(c, circuitOf(c, race)))?.path ?? RING });
const footOf = (c: Core) => `F1 Manager 24 career${c.career.asOf ? `, as of ${fmtDate(c.career.asOf)}` : ""}${c.career.demo ? ", fictional demo data" : ""}`;

/** The whole career has no point of its own in the graph; this stands for it. */
export const CAREER = -1;
/** What a list of races says about all of them. */
const sums = (c: Core, main: CoreResult[]): [string, string][] => {
  const wins = main.filter((r) => r.finishPosition === 1);
  return [["Races", new Set(main.map((r) => r.raceId)).size], ["Winners", new Set(wins.map((r) => r.driverId)).size], ["Winning cars", new Set(wins.map((r) => r.teamId)).size], ["On the podium", new Set(main.filter((r) => classified(r) && r.finishPosition! <= 3).map((r) => r.driverId)).size], ["Retired", main.filter((r) => r.status === "dnf").length]].map(([k, v]) => [String(k), String(v)]);
};
/** Every season on one ring: the winners at the rim and the ten best of the career as lines through all its races. */
function careerPoster(c: Core, main: CoreResult[], until: number, share: (r: CoreResult) => number | null): PosterData | null {
  const seasons = seasonsRun(c).filter((s) => main.some((r) => r.seasonId === s));
  const slots = seasons.flatMap((s) => racesOf(c, s).filter((r) => main.some((q) => q.raceId === r)).map((r) => slotOf(c, r, s)));
  if (!slots.length) return null;
  const years = seasons.map((s) => yearOf(c, s));
  const over = (s: number) => finished(c, s, until);
  const best = [...Map.groupBy(results(c).filter((r) => r.day <= until), (r) => r.driverId)].map(([d, l]) => ({ d, p: l.reduce((a, r) => a + r.points, 0), w: l.filter((r) => r.session === "race" && r.finishPosition === 1).length })).sort((a, b) => b.p - a.p);
  const at = new Map(main.map((r) => [`${r.raceId} ${r.driverId}`, r]));
  const ranked = (r: (typeof best)[number], i: number): [string, string] => [`${i + 1}. ${brief(c, r.d)}`, fmtCell(Math.round(r.p * 10) / 10, "points")];
  return {
    kind: "career", node: CAREER, title: years.length > 1 ? `${years[0]} to ${years.at(-1)}` : years[0], word: years.length > 1 ? `${years[0]} ${years.at(-1)}` : years[0], foot: footOf(c),
    sub: seasons.some(over) ? `${seasons.filter(over).length > 1 ? "Champions" : "Champion"}: ${seasons.filter(over).map((s) => `${yearOf(c, s)} ${brief(c, standings(c, s)[0].key)}`).join(", ")}` : c.career.name,
    centre: { value: String(slots.length), label: slots.length === 1 ? "race" : "races" },
    figures: best.slice(0, 5).map(ranked),
    pool: [...best.slice(0, 10).map(ranked), ...sums(c, main)],
    slots,
    arcs: seasons.map((s, i) => { const l = slots.flatMap((x, k) => (x.season === s ? [k] : [])); return { label: years[i], from: l[0], to: l.at(-1)!, place: null, champion: false }; }),
    rays: slots.flatMap((x, slot) => main.filter((q) => q.raceId === x.node && q.finishPosition === 1).map((q): Ray => ({ slot, q: 1, place: 1, color: c.nodes[q.teamId]?.c ?? null, says: `${x.label}: won by ${name(c, q.driverId)}${q.gridPosition != null ? ` from P${q.gridPosition}` : ""}`, who: q.driverId, short: brief(c, q.driverId) }))),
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
      kind, node, title: year, word: year, foot: footOf(c),
      sub: over ? `${name(c, top.key)}, ${name(c, cars[0].key)}` : `After ${races.length} of ${racesOf(c, node).length} races`,
      centre: { value: String(races.length), label: races.length === 1 ? "race" : "races" },
      figures: table.slice(0, 5).map((r, i): [string, string] => [`${i + 1}. ${brief(c, r.key)}`, fmtCell(r.points, "points")]),
      pool: [...table.slice(0, 10).map((r, i): [string, string] => [`${i + 1}. ${brief(c, r.key)}`, fmtCell(r.points, "points")]), [`Best car, ${shortOf(c, cars[0].key)}`, fmtCell(cars[0].points, "points")], ...sums(c, own)],
      slots: races.map((r) => slotOf(c, r, node)),
      arcs: [],
      rays: races.flatMap((r, slot) => own.filter((q) => q.raceId === r && q.finishPosition === 1).map((q): Ray => ({ slot, q: 1, place: 1, color: c.nodes[q.teamId]?.c ?? null, says: `${name(c, r)}: won by ${name(c, q.driverId)}${q.gridPosition != null ? ` from P${q.gridPosition}` : ""}`, who: q.driverId, short: brief(c, q.driverId) }))),
      courses: table.map((r, i) => ({ node: r.key, name: name(c, r.key), color: colour(c, r.key, node), rank: i + 1, q: races.map((race) => { const q = at.get(`${race} ${r.key}`); return q ? share(q) : null; }) })),
    };
  }
  if (kind === "race") return racePoster(c, node, main);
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
  const figures = [[kind === "team" ? "Races" : "Starts", n.starts], ["Wins", n.wins], ["Podiums", n.podiums], ["Poles", n.poles], ["Points", n.points], ["Titles", n.titles]].map(([k, v]): [string, string] => [k as string, `${fmtCell(v as number | null, "points")}${k === "Poles" && n.part?.includes("poles") ? "+" : ""}`]);
  const placed = own.filter(classified).map((r) => r.finishPosition!);
  const top = placed.length ? Math.min(...placed) : null;
  const per = (many: number | null) => (many == null || !n.starts ? null : `${Math.round((many / n.starts) * 100)} %`);
  const ever = seasons.filter(over).flatMap((s) => place.get(s) ?? []);
  const more: [string, string | null][] = [
    ["Fastest laps", n.fastestLaps == null ? null : String(n.fastestLaps)], ["Races won", per(n.wins)], ["Best finish", top != null ? `P${top}` : null], ["Average finish", placed.length ? (placed.reduce((a, b) => a + b, 0) / placed.length).toFixed(1) : null],
    ["Points per race", n.points == null || !n.starts ? null : (n.points / n.starts).toFixed(1)], ["Not classified", String(own.length - placed.length)], ["Seasons", String(seasons.length)], ["Best season", ever.length ? `P${Math.min(...ever)}` : null],
  ];
  return {
    kind, node, title: name(c, node), word: shortOf(c, node), foot: footOf(c),
    sub: [years.length > 1 ? `${years[0]} to ${years.at(-1)}` : years[0], teams.join(", ")].join(". "),
    centre: { value: fmtCell(value, "points"), label: value === 1 ? one : many },
    figures, pool: [...figures, ...more.flatMap(([k, v]): [string, string][] => (v ? [[k, v]] : []))],
    slots,
    arcs: seasons.map((s, i) => { const l = slots.flatMap((x, k) => (x.season === s ? [k] : [])); return { label: years[i], from: l[0], to: l.at(-1)!, place: over(s) ? (place.get(s) ?? null) : null, champion: over(s) && place.get(s) === 1 }; }),
    rays: own.map((r) => ({ slot: races.indexOf(r.raceId), q: share(r), place: classified(r) ? r.finishPosition : null, color: c.nodes[r.teamId]?.c ?? null, says: kind === "team" ? `${name(c, r.driverId)}, ${said(c, r)}` : said(c, r), who: r.driverId, short: brief(c, r.driverId) })),
    courses: [],
  };
}

/** One race: its circuit, everybody in the order of the flag, and how far behind the winner they were. */
function racePoster(c: Core, node: number, main: CoreResult[]): PosterData | null {
  const all = main.filter((r) => r.raceId === node && r.status !== "dns");
  const win = all.find((r) => r.finishPosition === 1);
  if (!win) return null;
  const field = Math.max(20, all.length);
  const order = all.toSorted((a, b) => (classified(a) ? a.finishPosition! : 1000 - (a.lapsCompleted ?? 0)) - (classified(b) ? b.finishPosition! : 1000 - (b.lapsCompleted ?? 0)));
  const circuit = name(c, circuitOf(c, node));
  const known = outlineOf(circuit);
  const laps = win.lapsCompleted ?? 0;
  const lap = win.totalTimeMs && laps ? win.totalTimeMs / laps : null;
  const behind = (r: CoreResult) => (r.totalTimeMs != null && win.totalTimeMs != null && r.lapsCompleted === win.lapsCompleted ? r.totalTimeMs - win.totalTimeMs : null);
  const said = (r: CoreResult) => (r === win ? (win.totalTimeMs ? fmtRaceTime(win.totalTimeMs) : "Winner") : behind(r) != null ? fmtGap(behind(r)!) : r.lapsCompleted != null && laps > r.lapsCompleted ? `+${laps - r.lapsCompleted} ${laps - r.lapsCompleted === 1 ? "lap" : "laps"}` : "—");
  const listed = order.filter(classified).map((r): [string, string] => [`${r.finishPosition}. ${brief(c, r.driverId)}`, said(r)]);
  const fast = all.find((r) => r.fastestLap);
  const date = c.nodes[node].t;
  const cars = order.map((r) => ({ node: r.driverId, short: brief(c, r.driverId), code: codeOf(c, r.driverId), color: c.nodes[r.teamId]?.c ?? null, place: classified(r) ? r.finishPosition : null, back: r === win ? 0 : lap && behind(r) != null ? behind(r)! / lap : null }));
  return {
    kind: "race", node, title: raceName(c, node).replace(/ Grand Prix$/, ""), word: raceName(c, node).replace(/ Grand Prix$/, ""), foot: footOf(c),
    sub: [`${yearOf(c, seasonOf(c, node))} Grand Prix`, circuit !== "—" && circuit, date && fmtDate(date)].filter(Boolean).join(", "),
    centre: { value: cars[0].code, label: "winner" },
    figures: listed.slice(0, 5),
    pool: [...listed.slice(0, 10), ...(laps ? [["Laps", String(laps)] as [string, string]] : []), ...(fast ? [[`Fastest lap, ${brief(c, fast.driverId)}`, fast.bestLapMs ? fmtLapTime(fast.bestLapMs) : "—"] as [string, string]] : []), ["Won from", win.gridPosition != null ? `P${win.gridPosition}` : "—"], ["Retired", String(all.filter((r) => r.status === "dnf").length)]],
    slots: order.map((r, i) => ({ node: r.driverId, season: -1, code: cars[i].code, label: name(c, r.driverId), path: known?.path ?? RING })),
    arcs: [],
    rays: order.map((r, slot) => ({ slot, q: classified(r) ? 1 - (r.finishPosition! - 1) / (field - 1) : null, place: classified(r) ? r.finishPosition : null, color: cars[slot].color, says: `${name(c, r.driverId)}: ${r.finishPosition != null ? `P${r.finishPosition}` : placeText(r)}, ${said(r)}${r.gridPosition != null ? `, from P${r.gridPosition}` : ""}`, who: r.driverId, short: cars[slot].short })),
    courses: [], race: { circuit, known: !!known, laps, cars },
  };
}
const codeOf = (c: Core, d: number) => (c.nodes[d].a?.find((x) => /^[A-Z]{3}$/.test(x)) ?? brief(c, d).normalize("NFD").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase());

/** Everybody through the races of a poster, best scorer first: the ground a single one is lit on. */
export function crowdOf(c: Core, p: PosterData): Course[] {
  if (p.courses.length) return p.courses.slice(0, 24);
  const main = results(c).filter((r) => r.session === "race");
  const races = p.slots.map((s) => s.node);
  const known = new Set(races);
  const own = main.filter((r) => known.has(r.raceId));
  const field = Math.max(20, ...own.map((r) => r.finishPosition ?? 0));
  const at = new Map(own.map((r) => [`${r.raceId} ${r.driverId}`, r]));
  const points = [...Map.groupBy(own, (r) => r.driverId)].map(([d, l]) => ({ d, p: l.reduce((a, r) => a + r.points, 0), ours: l.some((r) => (p.kind === "team" ? r.teamId : r.driverId) === p.node) })).sort((a, b) => b.p - a.p);
  // Whoever it is about stays in, however far down.
  const list = [...points.filter((x, i) => i < 24 || x.ours)].slice(0, 30);
  return list.map((r, i) => ({ node: r.d, name: name(c, r.d), color: r.ours && p.kind === "team" ? (c.nodes[p.node].c ?? null) : colour(c, r.d), rank: r.ours ? 1 : 9 + i, q: races.map((x) => { const q = at.get(`${x} ${r.d}`); return q && classified(q) && (p.kind !== "team" || !r.ours || q.teamId === p.node) ? 1 - (q.finishPosition! - 1) / (field - 1) : null; }) }));
}

/** Points added up race by race, sprints included. For one season everybody; for a driver or constructor each of its seasons from nothing. */
export type Climb = { name: string; short: string; color: string | null; /** 1 is drawn brightest. */ rank: number; /** Points after each round. */ points: number[]; /** Somebody else, thin behind them. */ quiet?: true };
export function climbOf(c: Core, p: PosterData, until = Infinity): { lines: Climb[]; rounds: number } {
  const all = results(c).filter((r) => r.day <= until);
  if (p.kind === "driver" || p.kind === "team") {
    const key = p.kind === "team" ? ("teamId" as const) : ("driverId" as const);
    const lines = p.arcs.map((a): Climb => {
      const season = p.slots[a.from].season;
      const races = racesOf(c, season).filter((r) => all.some((q) => q.raceId === r));
      let n = 0;
      const own = all.filter((r) => r.seasonId === season && r[key] === p.node);
      return { name: a.label, short: a.label, color: own.length ? (p.kind === "team" ? c.nodes[p.node].c ?? null : c.nodes[own.at(-1)!.teamId]?.c ?? null) : null, rank: 0, points: races.map((r) => (n = Math.round((n + own.reduce((x, q) => x + (q.raceId === r ? q.points : 0), 0)) * 10) / 10)) };
    });
    lines.toSorted((a, b) => (b.points.at(-1) ?? 0) - (a.points.at(-1) ?? 0)).forEach((l, i) => { l.rank = i + 1; });
    // Everybody else in the best of these seasons, so that it can be seen what the line was worth.
    const best = p.slots[p.arcs[lines.findIndex((l) => l.rank === 1)].from].season;
    const others = Map.groupBy(all.filter((r) => r.seasonId === best && r[key] !== p.node), (r) => r[key]);
    const races = racesOf(c, best).filter((r) => all.some((q) => q.raceId === r));
    for (const [i, own] of others) { let n = 0; lines.push({ name: name(c, i), short: brief(c, i), color: p.kind === "team" ? (c.nodes[i].c ?? null) : colour(c, i, best), rank: 99, quiet: true, points: races.map((r) => (n = Math.round((n + own.reduce((x, q) => x + (q.raceId === r ? q.points : 0), 0)) * 10) / 10)) }); }
    return { lines, rounds: Math.max(1, ...lines.map((l) => l.points.length)) };
  }
  const races = p.slots.map((s) => s.node);
  const by = Map.groupBy(all, (r) => r.raceId);
  return {
    rounds: races.length,
    lines: p.courses.map((l) => { let n = 0; return { name: l.name, short: brief(c, l.node), color: l.color, rank: l.rank, points: races.map((r) => (n = Math.round((n + (by.get(r) ?? []).reduce((x, q) => x + (q.driverId === l.node ? q.points : 0), 0)) * 10) / 10)) }; }),
  };
}

/** Two through the same races: the first two of a table, or a driver and whoever shared the car with them most often. */
export function fightOf(c: Core, p: PosterData, against?: number, until = Infinity): { run: Run; lead: (0 | 1)[]; colors: [string | null, string | null]; why: string } | null {
  const all = results(c).filter((r) => r.day <= until);
  const of = p.kind === "season" ? all.filter((r) => r.seasonId === p.node) : all;
  const kind = p.kind === "team" ? "team" : "driver";
  let pair: [number, number] | null = null;
  let why = "";
  if (p.kind === "season" || p.kind === "career") {
    if (p.courses.length > 1) pair = [p.courses[0].node, p.courses[1].node];
    why = p.kind === "season" ? "First against second of the championship" : "The two best scorers of the career";
  } else if (p.kind === "driver" || p.kind === "team") {
    const rivals = rivalsOf(c, p, until);
    const other = against != null && rivals.includes(against) ? against : rivals[0];
    if (other != null) pair = [p.node, other];
    why = p.kind === "driver" && other != null && matesOf(c, p.node, until).has(other) ? "Against a teammate, over every race of either" : "Over every race of either";
  }
  if (!pair) return null;
  const run = runOf(c, kind, pair, of);
  return run && { run, lead: leaders(run), colors: pair.map((i) => (kind === "team" ? c.nodes[i].c ?? null : colour(c, i, p.kind === "season" ? p.node : -1))) as [string | null, string | null], why };
}
const matesOf = (c: Core, d: number, until: number) => {
  const main = results(c).filter((r) => r.session === "race" && r.day <= until);
  const car = new Map(main.filter((r) => r.driverId === d).map((r) => [r.raceId, r.teamId]));
  const n = new Map<number, number>();
  for (const r of main) if (r.driverId !== d && car.get(r.raceId) === r.teamId) n.set(r.driverId, (n.get(r.driverId) ?? 0) + 1);
  return n;
};
/** Whom a driver or constructor can be set against: teammates first, by races shared, then all others by points. */
export function rivalsOf(c: Core, p: PosterData, until = Infinity): number[] {
  if (p.kind !== "driver" && p.kind !== "team") return [];
  const key = p.kind === "team" ? ("teamId" as const) : ("driverId" as const);
  const mates = p.kind === "driver" ? [...matesOf(c, p.node, until)].sort((a, b) => b[1] - a[1]).map(([d]) => d) : [];
  const rest = [...Map.groupBy(results(c).filter((r) => r.day <= until && r[key] !== p.node), (r) => r[key])].map(([i, l]) => ({ i, p: l.reduce((a, r) => a + r.points, 0) })).sort((a, b) => b.p - a.p).map((x) => x.i);
  return [...new Set([...mates, ...rest])];
}

/** The designs, what each one can be about, and how it is read. */
export const DESIGNS = [
  { id: "wheel", label: "Wheel", of: ["driver", "team", "season", "career", "race"] },
  { id: "city", label: "City", of: ["driver", "team", "season", "career", "race"] },
  { id: "letters", label: "Letters", of: ["driver", "team", "season", "career", "race"] },
  { id: "circuits", label: "Circuits", of: ["driver", "team", "season", "career", "race"] },
  { id: "pulse", label: "Pulse", of: ["driver", "team", "season", "career"] },
  { id: "duel", label: "Duel", of: ["driver", "team", "season", "career"] },
  { id: "climb", label: "Climb", of: ["driver", "team", "season", "career"] },
  { id: "spiral", label: "Spiral", of: ["driver", "team", "season", "career"] },
  { id: "vinyl", label: "Vinyl", of: ["driver", "team", "season", "career"] },
  { id: "stamps", label: "Stamps", of: ["driver", "team", "season", "career"] },
  { id: "score", label: "Score", of: ["driver", "team", "season", "career"] },
  { id: "barcode", label: "Barcode", of: ["driver", "team", "season", "career"] },
  { id: "seeds", label: "Seeds", of: ["driver", "team", "season", "career"] },
  { id: "peaks", label: "Peaks", of: ["driver", "team", "season", "career"] },
  { id: "seal", label: "Seal", of: ["driver", "team", "season", "career"] },
  { id: "iris", label: "Iris", of: ["driver", "team", "season", "career"] },
  { id: "aurora", label: "Aurora", of: ["driver", "team", "season", "career"] },
  { id: "orbits", label: "Orbits", of: ["driver", "team", "season", "career"] },
  { id: "wings", label: "Wings", of: ["driver", "team", "season", "career"] },
  { id: "helix", label: "Helix", of: ["driver", "team", "season", "career"] },
  { id: "flag", label: "Flag", of: ["driver", "team", "season", "career"] },
  { id: "tread", label: "Tread", of: ["driver", "team", "season", "career"] },
  { id: "grid", label: "Grid", of: ["driver", "team", "season", "career"] },
  { id: "stars", label: "Stars", of: ["season", "career"] },
  { id: "ribbon", label: "Ribbon", of: ["driver", "team", "season", "career"] },
  { id: "prism", label: "Prism", of: ["driver", "team", "season", "career"] },
] as const satisfies readonly { id: string; label: string; of: readonly PosterData["kind"][] }[];
export type DesignId = (typeof DESIGNS)[number]["id"];
/** The design a poster takes: the one that was asked for where it can be drawn, else the one that suits what it is about. */
export const designOf = (kind: PosterData["kind"], asked?: string | null): DesignId => designsFor(kind).find((d) => d.id === asked)?.id ?? (kind === "race" ? "circuits" : kind === "driver" || kind === "team" ? "city" : "wheel");
/** What stands under the name. A duel names the other one. */
export const subOf = (p: PosterData, d: DesignId, fight: ReturnType<typeof fightOf>) => (d === "duel" && fight && (p.kind === "driver" || p.kind === "team") ? `Against ${fight.run.names[1]}. ${p.sub.split(".")[0]}` : p.sub);
export const designsFor = (kind: PosterData["kind"]) => DESIGNS.filter((d) => (d.of as readonly string[]).includes(kind));

/** How a design is read, in a sentence or two. */
export function readsOf(p: PosterData, d: DesignId): string {
  const many = p.kind === "season" || p.kind === "career";
  if (p.kind === "race") return {
    wheel: "One ray for each car, clockwise in the order at the flag. A mark inside: not classified.",
    city: "One tower for each car, in the order at the flag, with a storey for every place it was ahead of.",
    letters: "One stripe for each car, in the order at the flag, read like a line of text.",
    circuits: p.race?.known === false ? "Nobody has the outline of this circuit, so a ring stands for it, with a line around it for every lap. Lights: where the cars of the winner's lap were when the winner finished." : "The circuit in the colour of the car that won, with a line around it for every lap. Lights: where the cars of the winner's lap were when the winner finished.",
    pulse: "", duel: "", climb: "", spiral: "", vinyl: "", stamps: "", score: "", barcode: "", seeds: "", peaks: "", seal: "", iris: "", aurora: "", orbits: "", wings: "", helix: "", flag: "", tread: "", grid: "", stars: "", ribbon: "", prism: "",
  }[d];
  return {
    wheel: p.kind === "career" ? "Every race, clockwise by date, the winner of each at the rim. The lines are the ten best drivers of the career by points; the brightest is the first." : p.kind === "season" ? "One line for each driver, the winner of a race at the rim. Bright: the champion, second and third." : "One ray for each race, clockwise by date. The further out, the better the finish. A mark inside: not classified.",
    city: many ? "One tower for each race in the colour of the car that won, with a storey for every win its winner had by then." : "One tower for each race, with a storey for every place it was ahead of. A win has a light on its roof and a beam above it.",
    letters: many ? "One stripe for each race in the colour of the car that won, read like a line of text." : "One stripe for each race, read like a line of text. The higher it fills the letters, the better the finish; a win is white.",
    circuits: many ? "Every race as its circuit, in the colour of the car that won." : "Every race as its circuit. Lit: won. In colour: on the podium. Grey: anything else, with the place below.",
    pulse: many ? "One line for each driver, best scorer first. The higher a peak, the better the finish of that race." : `One line for each driver, best scorer first, a peak for every good finish. ${p.kind === "team" ? "Lit: the drivers of this constructor, in its races." : "Lit: this one."}`,
    duel: "Two lights through the same races. The distance between them is the lead in points; where they cross, it changes hands.",
    spiral: many ? "Every race along a line that leaves the first one in the middle, in the colour of the car that won. The number and the size: how many wins its winner had by then." : "Every race along a line that leaves the first one in the middle. The larger the light, the better the finish; a win is white, a cross is a race without a place.",
    vinyl: many ? "One groove for each race, the first at the rim, in the colour of the car that won. It goes as far round as its winner had wins by then; the longest is a full turn." : "One groove for each race, the first at the rim. It goes as far round as the share of the field it was ahead of: a win closes the circle, an empty groove has no place.",
    stamps: many ? "One stamp for each race in the colour of the car that won, with the race and its winner." : "One stamp for each race with the finishing place. The better the finish, the stronger the colour; a win is white.",
    score: many ? "One note for each race in the colour of the car that won, from left to right by date. The higher, the more wins its winner had by then." : "One note for each race, from left to right by date, on the scale the Core plays it on. The higher, the better the finish; a win is white, a block is a race without a place.",
    barcode: many ? "One bar for each race in the colour of the car that won. The broader, the more wins its winner had by then." : "One bar for each race. The broader, the better the finish; a win is white and reaches below the others.",
    seeds: many ? "One seed for each race, the first in the middle, in the colour of the car that won. The fuller, the more wins its winner had by then." : "One seed for each race, the first in the middle. The fuller, the better the finish; a win is white, an empty one in red has no place.",
    peaks: many ? "A range for each season, the newest in front, and a summit for each race. The higher, the more wins its winner had by then; the cap has the colour of the car that won." : "A range for each season, the newest in front, and a summit for each race. The higher, the better the finish; a win has snow on it. The crags between the summits say nothing.",
    seal: many ? "A ring for each season from the inside out and a ray for each race, clockwise, in the colour of the car that won. The longest are those of whoever won most often that season." : "A ring for each season from the inside out and a ray for each race, clockwise. The longer, the better the finish; a win is white, a red mark has no place.",
    iris: many ? "A bundle of fibres for each race, clockwise by date, in the colour of the car that won. The further out, the more wins its winner had by then." : "A bundle of fibres for each race, clockwise by date. The further out, the better the finish; a win ends in white, a red stub has no place.",
    aurora: many ? "A curtain of light for each season, the newest in front, in the colour of the car that won. The higher, the more wins its winner had by then." : "A curtain of light for each season, the newest in front. The higher, the better the finish; a star stands on a win, a red mark has no place.",
    orbits: `${p.arcs.length > 1 ? "An orbit for each season, the first innermost" : "Eight races on each orbit, the first innermost"}, and a world for each race. ${many ? "The larger, the more wins its winner had by then, in the colour of the car that won." : "The larger, the better the finish; a win is white and has a ring, an empty circle has no place."}`,
    wings: `A feather for each race, the first lowest, the same on both wings. ${many ? "The longer, the more wins its winner had by then, in the colour of the car that won." : "The longer, the better the finish; a win ends in white, a red one has no place."}`,
    helix: `Two strands wind through the races by date, with a rung for each. ${many ? "It is lit as far as its winner had wins by then, in the colour of the car that won." : "It is lit as far as the share of the field it was ahead of; a win is white, a broken one has no place."}`,
    flag: `Every light square of the flag is a race, line by line. ${many ? "The stronger its colour, the more wins its winner had by then, in the colour of the car that won." : "The stronger its colour, the better the finish; a win is white, a red square has no place."}`,
    tread: `Every block of the tread is a race, the first at the top. ${many ? "The fuller, the more wins its winner had by then, in the colour of the car that won." : "The fuller, the better the finish; a win is white, an empty red block has no place."}`,
    grid: `A box on the grid for every race, the first in front and the newest towards the horizon. ${many ? "The higher its light, the more wins its winner had by then, in the colour of the car that won." : "The higher its light, the better the finish; a win is white, a red box has no place."}`,
    stars: "A star for every race, from left to right by date, in the colour of the car that won. The higher, the more wins its winner had by then; a line joins the wins of one driver.",
    ribbon: `One band through all races, from left to right by date. ${many ? "The wider, the more wins the winner had by then, in the colour of the car that won." : "The wider, the better the finish; a white line marks a win, a red knot a race without a place."}`,
    prism: `One beam goes in, and every race comes out as a ray. ${many ? "On top those whose winner had the most wins by then, in the colour of the car that won." : "The best finish is on top and the widest; a win leaves the glass white, a red ray at the foot has no place."}`,
    climb: many ? "Points added up from race to race, one line for each driver." : "Points added up from race to race, one line for each season, all from the same start. Thin: everybody else in the best of them.",
  }[d];
}

/** Said in words, for whoever cannot see the picture and for the text of the window. */
export function posterText(p: PosterData): string {
  const best = p.rays.filter((r) => r.place === 1).length;
  if (p.kind === "race") return `${p.title}, ${p.sub}. ${p.rays.length} cars. ${p.figures.map(([k, v]) => `${k} ${v}`).join(", ")}.`;
  return p.kind === "season" || p.kind === "career"
    ? `${p.title}: ${p.slots.length} races, ${p.courses.length} drivers. ${p.sub}. ${p.figures.map(([k, v]) => `${k} ${v}`).join(", ")}.`
    : `${p.title}, ${p.sub}. ${p.slots.length} races, ${best} won. ${p.figures.map(([k, v]) => `${k} ${v}`).join(", ")}.`;
}
