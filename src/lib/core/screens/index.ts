import { plain, takeNames } from "../ask";
import { results } from "../facts";
import { findNode, type Core } from "../model";
import { keyOf, seasonsAll, seasonsRun, yearOf } from "./base";
import { FACTORY, TEAM } from "./factory";
import { FREE, MAIN } from "./free";
import { PATTERNS } from "./patterns";
import { PEOPLE } from "./people";
import { SEASONS } from "./seasons";
import { TRACK } from "./track";
import { sideOf } from "../versus";
import { VERSUS } from "./versus";
import type { Screen, ScreenDef, Spec } from "./types";

export type { Block, Column, Control, MatrixCell, Row, Screen, ScreenDef, Series, Spec, Tone, View } from "./types";
export { recordsOf } from "./free";

/** Every screen, in the order of the menu. */
export const SCREENS: ScreenDef[] = [MAIN.career, ...TRACK.slice(0, 4), PEOPLE[0], TEAM, TRACK[4], MAIN.before, ...TRACK.slice(5, 10), MAIN.compare, SEASONS, VERSUS, ...PATTERNS, ...PEOPLE.slice(1), ...FACTORY, TRACK[10], ...FREE];
export const SCREEN_GROUPS = ["Championship", "Analysis", "Patterns", "People", "Operations", "Anything"] as const;
const byId = new Map(SCREENS.map((s) => [s.id, s]));
export const screenDef = (id: string) => byId.get(id);
export const available = (c: Core) => SCREENS.filter((s) => s.has(c));
/** Words that open a screen in one of its forms. */
const ALIAS: Record<string, { id: string; view?: string; opt?: Record<string, string> }> = {
  radar: { id: "compare", view: "radar" },
  salaries: { id: "market", view: "salary" },
  "results by round": { id: "grid" },
  "team table": { id: "standings", opt: { of: "teams" } },
  "driver table": { id: "standings" },
  champions: { id: "career", view: "seasons" },
};
const WORDS = [...SCREENS.flatMap((s) => s.words.map((w) => ({ w, id: s.id, view: undefined as string | undefined, opt: undefined as Record<string, string> | undefined }))), ...Object.entries(ALIAS).map(([w, a]) => ({ w, id: a.id, view: a.view, opt: a.opt }))].sort((a, b) => b.w.length - a.w.length);
const SMALL = new Set("of for the in and by with on at to a over vs versus against open window screen".split(" "));
const has = (o: object, k: string) => Object.hasOwn(o, k);

/** Reads a line as a screen: its word, then names, a year, options and one of its tabs, in any order. Null: it is not one. */
export function readScreen(c: Core, line: string): Spec | null {
  const pairs: Record<string, string> = {};
  // A link names things by their key, "@driver:12", which holds for names that are alike.
  const named = [...line.matchAll(/@([a-z]+:\S+)/g)].map((m) => m[1]).filter((k) => findNode(c, k) >= 0);
  const bare = line.replace(/@[a-z]+:\S+/g, " ").replace(/\b([a-z]+)=("[^"]*"|\S+)/gi, (_, k: string, v: string) => ((pairs[k.toLowerCase()] = v.replace(/^"|"$/g, "")), " ")).replace(/^\s*(?:open|window|screen)\s+/i, "").trim();
  const q = plain(bare);
  // Two seasons and nothing else: one against the other.
  const pair = [...q.matchAll(/\b(?:19|20)\d\d\b/g)].map((m) => m[0]);
  if (pair.length === 2 && pair[0] !== pair[1] && !named.length && !Object.keys(pairs).length && pair.every((y) => seasonsRun(c).some((s) => yearOf(c, s) === y)) && /^(compare )?(the )?(seasons? )?\d{4}( (and|vs|versus|against|to|with|or))? \d{4}$/.test(q)) return { id: "seasons", year: pair[0], opt: { and: pair[1] } };
  const hit = WORDS.find(({ w, id }) => (q === w || q.startsWith(`${w} `)) && byId.get(id)!.has(c));
  if (!hit) return null;
  const def = byId.get(hit.id)!;
  const spec: Spec = { id: def.id, ...(hit.view ? { view: hit.view } : {}), ...(hit.opt ? { opt: { ...hit.opt } } : {}) };
  const { year, view, ...opt } = pairs;
  if (view && def.views.some(([v]) => v === view)) spec.view = view;
  if (year) spec.year = year;
  if (Object.keys(opt).length) spec.opt = { ...spec.opt, ...opt };
  if (def.free) {
    // The question is kept as typed; only the word in front goes.
    const rest = bare.split(/\s+/).slice(hit.w.split(" ").length).join(" ").trim();
    if (rest) spec.q = Object.keys(opt).length && def.id !== "records" && def.id !== "scatter" ? line.replace(/^\s*\S+\s+/, "") : rest;
    if (def.season) { const y = /\b(19|20)\d\d\b/.exec(rest)?.[0]; if (y && seasonsRun(c).some((s) => yearOf(c, s) === y)) spec.year = y; }
    return spec.q || def.id === "scatter" ? spec : null;
  }
  let rest = q.slice(hit.w.length).trim();
  const y = /(?:^|\s)((?:19|20)\d\d)(?=\s|$)/.exec(rest)?.[1];
  if (def.takes && named.length) spec.keys = named.filter((k) => def.takes!.kinds.includes(c.nodes[findNode(c, k)].k)).slice(0, def.takes.max);
  else if (def.takes) {
    const { found, rest: left } = takeNames(c, rest);
    const keys: number[] = [];
    let unknown = false;
    for (const nodes of found) {
      const fit = nodes.filter((n) => def.takes!.kinds.includes(c.nodes[n].k));
      const said = y ? fit.filter((n) => c.nodes[n].k !== "race" || c.nodes[n].t?.startsWith(y)) : fit;
      const done = said.filter((n) => c.nodes[n].k !== "race" || results(c).some((r) => r.raceId === n));
      const pick = (done.length ? done : said).at(-1);
      if (pick != null) keys.push(pick);
      else if (nodes.some((n) => c.nodes[n].k === "circuit") && def.takes.kinds.includes("race")) {
        // A circuit stands for the race there: in the year that was named, else the newest that was run.
        const at = nodes.flatMap((n) => c.below[n]).filter((n) => c.nodes[n].k === "race" && (!y || c.nodes[n].t?.startsWith(y))).sort((a, b) => (c.nodes[a].t ?? "").localeCompare(c.nodes[b].t ?? ""));
        const run = at.filter((n) => results(c).some((r) => r.raceId === n));
        if (at.length) keys.push((run.length ? run : at).at(-1)!);
        else unknown = true;
      } else if (!nodes.some((n) => c.nodes[n].k === "season" || c.nodes[n].k === "past")) unknown = true;
    }
    if (unknown) return null;
    if (keys.length) spec.keys = [...new Set(keys)].slice(0, def.takes.max).map((k) => keyOf(c, k));
    rest = left;
  }
  rest = ` ${rest} `;
  if (def.season && y) spec.year = y;
  const y2 = def.second ? [...rest.matchAll(/\b(?:19|20)\d\d\b/g)].map((m) => m[0]).find((v) => v !== y) : undefined;
  if (y2) spec.opt = { [def.second!]: y2, ...spec.opt };
  rest = rest.replace(/\s(?:19|20)\d\d(?=\s)/g, " ");
  const take = (w: string) => { if (!rest.includes(` ${w} `)) return false; rest = rest.replace(` ${w} `, " "); return true; };
  const words = def.words2 ?? {};
  for (const w of Object.keys(words).sort((a, b) => b.length - a.length)) if (has(words, w) && take(w)) spec.opt = { [words[w][0]]: words[w][1], ...spec.opt };
  for (const [id, label] of [...def.views].sort((a, b) => b[1].length - a[1].length)) if (take(plain(label)) || take(id)) { spec.view = id; break; }
  if (rest.trim().split(/\s+/).some((w) => w && !SMALL.has(w))) return null;
  return spec;
}

/** Writes a screen as the line that opens it. */
export function sayScreen(c: Core, s: Spec): string {
  const def = byId.get(s.id);
  if (!def) return s.id;
  const names = (s.keys ?? []).map((k) => c.nodes[findNode(c, k)]?.n).filter(Boolean);
  const words = Object.entries(def.words2 ?? {});
  const opts = Object.entries(s.opt ?? {}).filter(([k, v]) => v !== "" && !(k === def.second && s.year)).map(([k, v]) => words.find(([, o]) => o[0] === k && o[1] === v)?.[0] ?? `${k}=${/\s/.test(v) ? `"${v}"` : v}`);
  const view = s.view && s.view !== def.views[0][0] ? [`view=${s.view}`] : [];
  const year = def.season && !def.free && s.year && !(def.takes?.kinds.includes("race")) ? [s.year] : def.free && def.season && s.year && !s.q?.includes(s.year) ? [`year=${s.year}`] : [];
  const second = def.second && s.year && s.opt?.[def.second] ? [s.opt[def.second]] : [];
  return [def.words[0], ...(s.q ? [s.q] : []), ...names, ...year, ...second, ...opts, ...view].join(" ");
}

/** Works a screen out. `until`: only what had happened by that day. Null: this career holds nothing for it. */
export function buildScreen(c: Core, s: Spec, until = Infinity): Screen | null {
  const def = byId.get(s.id);
  if (!def?.has(c)) return null;
  const past = until === Infinity ? undefined : results(c).filter((r) => r.day <= until).at(-1)?.seasonId;
  const run = seasonsRun(c);
  const season = seasonsAll(c).find((n) => yearOf(c, n) === s.year) ?? past ?? run.at(-1) ?? seasonsAll(c).at(-1) ?? -1;
  const nodes = (s.keys ?? []).map((k) => findNode(c, k)).filter((n) => n >= 0);
  return def.build(c, { season, year: s.year ?? yearOf(c, season), dated: s.year != null, nodes, opt: (k) => (s.opt && has(s.opt, k) ? s.opt[k] : undefined), q: s.q ?? "", until });
}

/** The same screen after a choice in one of its fields. */
export function changed(s: Spec, control: string, value: string): Spec {
  if (control === "year") return { ...s, year: value };
  if (control === "node") return { ...s, keys: value ? value.split(",") : undefined };
  if (control === "q") return { ...s, q: value, opt: undefined };
  // Another part has other values; another kind has other names.
  const keep = Object.entries(s.opt ?? {}).filter(([k]) => k !== control && !(control === "part" && k === "stat"));
  return { ...s, ...(control === "of" && ["compare", "scatter"].includes(s.id) ? { keys: undefined, q: s.id === "scatter" ? undefined : s.q } : {}), opt: { ...Object.fromEntries(control === "of" && s.id === "scatter" ? [] : keep), [control]: value } };
}
/** Whether two specs show the same thing, whatever tab is open. */
export const sameScreen = (a: Spec, b: Spec) => a.id === b.id && (a.year ?? "") === (b.year ?? "") && (a.q ?? "") === (b.q ?? "") && (a.keys ?? []).join() === (b.keys ?? []).join() && JSON.stringify(a.opt ?? {}) === JSON.stringify(b.opt ?? {});

/** Whatever came back from the memory of the browser, as a spec or not at all. */
export function parseSpec(raw: unknown): Spec | null {
  const r = raw as Partial<Spec> | null;
  if (!r || typeof r !== "object" || typeof r.id !== "string" || !byId.has(r.id)) return null;
  const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 300) : undefined);
  const opt = r.opt && typeof r.opt === "object" ? Object.fromEntries(Object.entries(r.opt).filter((e): e is [string, string] => typeof e[1] === "string").slice(0, 12)) : undefined;
  return { id: r.id, ...(text(r.year) ? { year: text(r.year) } : {}), ...(Array.isArray(r.keys) ? { keys: r.keys.filter((k): k is string => typeof k === "string").slice(0, 8) } : {}), ...(opt ? { opt } : {}), ...(text(r.q) ? { q: text(r.q) } : {}), ...(text(r.view) ? { view: text(r.view) } : {}) };
}

/** Screens that begin with what is typed. */
export const screenWords = (c: Core, input: string): string[] => {
  const q = plain(input);
  return q.length < 2 ? [] : WORDS.filter(({ w, id }) => w.startsWith(q) && w !== q && byId.get(id)!.has(c) && byId.get(id)!.words[0] === w).map(({ w }) => w);
};

/** Several screens at once, for one job each. */
export const DESKS: { id: string; label: string; about: string; lines: string[] }[] = [
  { id: "race control", label: "Race control", about: "Championship, results grid, last race, points", lines: ["standings", "race", "standings places", "grid"] },
  { id: "garage", label: "Garage", about: "Car values, development, reliability, pit crews", lines: ["car performance", "car development view=course", "reliability", "pit crews spread"] },
  { id: "office", label: "Office", about: "Finances, contracts, headquarters, board", lines: ["finances", "market", "headquarters", "board objectives"] },
  { id: "paddock", label: "Paddock", about: "Drivers: ratings, teammates, salaries, comparison", lines: ["driver ratings", "teammates", "market view=value", "compare view=radar"] },
  { id: "analyst", label: "Analyst", about: "Elo rating, title race, duels, grid value", lines: ["elo rating", "title race", "head to head", "grid value"] },
  { id: "seasons", label: "Two seasons", about: "Compare seasons, balance of power, streaks, order changes", lines: ["compare seasons", "balance of power", "streaks", "order changes"] },
  { id: "record book", label: "Record book", about: "Career, circuits, all-time totals, before the career", lines: ["overview", "circuits", "career records", "before the career"] },
];

const built = new WeakMap<Core, Map<string, Screen | null>>();
/** The same as `buildScreen`, kept while it is in use: a window, its tab and the light in the Core ask for one screen. */
export function screenOf(c: Core, s: Spec, until = Infinity): Screen | null {
  let kept = built.get(c);
  if (!kept) built.set(c, (kept = new Map()));
  // A comparison is worked out again once the second save has been read.
  const key = JSON.stringify([s.id, s.year, s.keys, s.opt, s.q, until, !!sideOf(s.opt?.with)]);
  if (!kept.has(key)) {
    if (kept.size > 80) kept.delete(kept.keys().next().value!);
    kept.set(key, buildScreen(c, s, until));
  }
  return kept.get(key)!;
}
/** The screen that says most about a thing. */
export function screenFor(c: Core, i: number): Spec {
  const [n, key] = [c.nodes[i], keyOf(c, i)];
  const raced = results(c).some((r) => r.driverId === i || r.teamId === i);
  if (n.k === "driver" && raced) return { id: "driver", keys: [key] };
  if (n.k === "team" && raced) return { id: "team", keys: [key] };
  if (n.k === "race") return { id: "race", keys: [key] };
  if (n.k === "season" && seasonsRun(c).includes(i)) return { id: "standings", year: yearOf(c, i) };
  if (n.k === "past") return { id: "before", opt: { past: String(n.id) } };
  return { id: "records", q: `node:${key}` };
}
