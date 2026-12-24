import { FILM_PARTS, LENSES, LIGHTS, type FilmPart } from "./film";
import { plain, takeNames } from "./ask";
import { FORMATIONS, type FormationId } from "./layout";
import { isoDay, ofKind, type Core } from "./model";
import { standings } from "./facts";
import type { Match } from "./story";
import { AXES, readAxes } from "./shapes";
import { FAMILY_LABEL, type Family } from "./types";

/** What a line can do instead of asking. Everything here also has a button. */
export type Command =
  | { do: "form"; form: FormationId }
  | { do: "year"; year: number | null }
  /** Two moments on the time axis, 0 to 1. */
  | { do: "range"; range: [number, number] }
  | { do: "family"; family: Family; on: boolean }
  | { do: "colour"; by: "family" | "team" | "finish" | "season" }
  /** The three axes of the space; what is not named stays. */
  | { do: "axes"; words: string[] }
  | { do: "style"; style: string }
  /** Light or lens of the picture. */
  | { do: "film"; part: FilmPart; id: string }
  /** The time before the career from the real results, or from the save alone. */
  | { do: "real"; on: boolean }
  /** `of`: a driver or a constructor; without it the whole career is told. */
  | { do: "show"; of?: number }
  /** One tone for every race of a driver or constructor. */
  | { do: "listen"; of: number }
  | { do: "volume"; to: number }
  /** Two drivers, constructors or seasons race each other through the Core. */
  | { do: "duel"; match: Match }
  /** The Core can be heard, or is silent. */
  | { do: "sound"; on: boolean }
  /** A driver or a constructor is followed, or no longer. */
  | { do: "follow"; of: number; on: boolean }
  | { do: "clear" | "ambient" | "drift" | "replay" | "grow" | "pin" | "board" | "table" | "picture" | "record" | "share" | "alone" | "full" | "manual" | "tune" | "shapes" | "reelshapes" | "frame" };

/** Ready settings of the picture: glow, size of the points, strength of the lines, turning, lines of a screen. */
export const STYLES: { id: string; label: string; tune: { glow: number; size: number; lines: number; turn: number; scan: number } }[] = [
  { id: "plain", label: "Plain", tune: { glow: 1, size: 1, lines: 1, turn: 1, scan: 0 } },
  { id: "monitor", label: "Monitor", tune: { glow: 1.35, size: 0.9, lines: 1.2, turn: 0.6, scan: 1 } },
  { id: "wire", label: "Wire", tune: { glow: 0.55, size: 0.45, lines: 2.2, turn: 1, scan: 0 } },
  { id: "dust", label: "Dust", tune: { glow: 0.35, size: 0.7, lines: 0, turn: 0.5, scan: 0 } },
  { id: "nebula", label: "Nebula", tune: { glow: 1.7, size: 1.9, lines: 0.35, turn: 0.5, scan: 0 } },
  { id: "blueprint", label: "Blueprint", tune: { glow: 0.25, size: 0.4, lines: 1.5, turn: 0.35, scan: 0.35 } },
  { id: "blaze", label: "Blaze", tune: { glow: 2.2, size: 1.35, lines: 1.7, turn: 1.6, scan: 0 } },
];

const PLAIN: [Exclude<Command["do"], "form" | "year" | "range" | "family" | "colour" | "axes" | "style" | "real" | "duel" | "film" | "sound" | "volume" | "listen" | "follow">, string[]][] = [
  ["clear", ["clear", "deselect", "nothing"]],
  ["drift", ["drift", "surprise me", "random"]],
  ["replay", ["replay", "play"]],
  ["grow", ["grow", "build", "ignite"]],
  ["show", ["show", "tour", "present", "tell the story", "story"]],
  ["pin", ["pin", "pin this"]],
  ["board", ["pinboard", "pins", "my board"]],
  ["table", ["table", "as table"]],
  ["picture", ["picture", "save picture", "screenshot"]],
  ["record", ["video", "record video"]],
  ["share", ["share", "share my core", "share picture", "card"]],
  ["alone", ["isolate", "only this", "alone"]],
  ["full", ["full screen", "fullscreen"]],
  ["manual", ["help", "manual", "?"]],
  ["tune", ["tune"]],
  ["shapes", ["shapes", "all shapes", "formations", "gallery"]],
  ["reelshapes", ["film of the shapes", "show shapes", "show all shapes", "cinema"]],
  ["ambient", ["ambient", "screensaver", "leave it running"]],
  ["frame", ["select", "frame", "lasso"]],
];
const FAMILIES: Record<string, Family> = { track: "track", "on track": "track", people: "people", money: "money", factory: "factory", archive: "archive", fields: "archive", before: "before", past: "before", history: "before", "before the career": "before" };

/** "verstappen norris", "verstappen norris 2026", "2026 2027" or one year, whose first two are meant. */
function readDuel(c: Core, line: string): Match | null {
  const seasons = ofKind(c, "season");
  const own = [...line.matchAll(/\b\d{4}\b/g)].flatMap((m) => seasons.find((s) => c.nodes[s].a?.[0] === m[0]) ?? []);
  const { found, rest } = takeNames(c, line.replace(/\b\d{4}\b/g, " ").replace(/\b(vs|versus|against|and|with)\b/g, " "));
  if (rest.trim()) return null;
  const pick = found.map((l) => l.find((n) => c.nodes[n].k === "driver" || c.nodes[n].k === "team") ?? -1);
  if (!found.length && own.length === 2) return { sides: [own[0], own[1]] };
  if (!found.length && own.length === 1) { const t = standings(c, own[0]); return t.length > 1 ? { sides: [t[0].key, t[1].key], season: own[0] } : null; }
  return pick.length === 2 && pick[0] !== pick[1] && pick.every((n) => n >= 0) && c.nodes[pick[0]].k === c.nodes[pick[1]].k && own.length < 2 ? { sides: [pick[0], pick[1]], season: own[0] } : null;
}

/** Reads a line as a command, or gives null, and the line is a question. A word that names a kind of record stays a question. */
export function command(c: Core, line: string): Command | null {
  if (line.trim() === "?") return { do: "manual" };
  const q = plain(line);
  const form = FORMATIONS.find((f) => [f.id, `go ${f.id}`, `go to ${f.id}`, `show ${f.id}`].includes(q));
  if (form) return { do: "form", form: form.id };
  for (const [id, words] of PLAIN) if (words.includes(q)) return { do: id };
  const year = /^(?:only|show|go|go to) (\d{4})$/.exec(q);
  if (year && years(c).includes(Number(year[1]))) return { do: "year", year: Number(year[1]) };
  const range = /^(?:from|between|only)\s+(\d{4})(?:-(\d\d?))?\s+(?:to|and|until|till)\s+(\d{4})(?:-(\d\d?))?$/.exec(line.trim().toLowerCase());
  if (range) {
    const [lo, hi] = c.span;
    const at = (y: string, m: number) => (Date.UTC(Number(y), m, 1) / 86_400_000 - lo) / (hi - lo);
    // Months count from their first to their last day; a year without a month from January to December.
    const [a, z] = [at(range[1], range[2] ? Number(range[2]) - 1 : 0), at(range[3], range[4] ? Number(range[4]) : 12) - 1 / (hi - lo)].map((t) => Math.min(1, Math.max(0, t)));
    if (z > a) return { do: "range", range: [a, z] };
  }
  if (/^(?:all years|whole career|show all|everything|today)$/.test(q)) return { do: "year", year: null };
  const fam = /^(hide|show) (.+)$/.exec(q);
  const real = /^(?:(?:use |show )?real (?:history|results)(?: (on|off))?|(no|hide|without) real (?:history|results)|(?:use )?(save) (?:data )?only|only the (save))$/.exec(q);
  if (real) return { do: "real", on: !real.slice(1).some((w) => w && w !== "on") };
  if (fam && FAMILIES[fam[2]]) return { do: "family", family: FAMILIES[fam[2]], on: fam[1] === "show" };
  const duel = /^(?:duel|race)\s+(.+)$/.exec(q);
  if (duel) {
    const match = readDuel(c, duel[1]);
    if (match) return { do: "duel", match };
  }
  const star = /^(follow|unfollow|stop following) (.+)$/.exec(q);
  if (star) {
    const { found, rest } = takeNames(c, star[2]);
    const of = found.length === 1 && !rest ? found[0].filter((n) => c.nodes[n].k === "driver" || c.nodes[n].k === "team") : [];
    if (of.length) return { do: "follow", of: of[0], on: star[1] === "follow" };
  }
  const level = /^volume (\d{1,3})(?: ?%)?$/.exec(q);
  if (level && Number(level[1]) <= 100) return { do: "volume", to: Number(level[1]) / 100 };
  const ear = /^(?:listen(?: to)?|hear|play) (.+)$/.exec(q);
  if (ear) {
    const { found, rest } = takeNames(c, ear[1]);
    const of = found.length === 1 && !rest ? found[0].filter((n) => c.nodes[n].k === "driver" || c.nodes[n].k === "team") : [];
    if (of.length === 1) return { do: "listen", of: of[0] };
  }
  const told = /^(?:(?:guided )?show|story|tour)(?: of| about)? (.+)$/.exec(q);
  if (told) {
    // "show Verstappen" stays what it was, a way to find a driver; the story has to be asked for.
    const { found, rest } = takeNames(c, told[1]);
    const of = found.length === 1 && !rest && (/^(?:story|tour|guided)/.test(q) || / (?:of|about) /.test(q)) ? found[0].filter((n) => c.nodes[n].k === "driver" || c.nodes[n].k === "team") : [];
    if (of.length === 1) return { do: "show", of: of[0] };
  }
  if (/^colou?r (?:by )?(?:teams?|constructors?)$/.test(q)) return { do: "colour", by: "team" };
  if (/^colou?r (?:by )?(?:family|kinds?)$/.test(q)) return { do: "colour", by: "family" };
  if (/^colou?r (?:by )?(?:results?|finish|places?)$/.test(q)) return { do: "colour", by: "finish" };
  if (/^colou?r (?:by )?(?:years?|seasons?)$/.test(q)) return { do: "colour", by: "season" };
  const style = /^style (\w+)$/.exec(q);
  if (style && STYLES.some((x) => x.id === style[1])) return { do: "style", style: style[1] };
  const loud = /^(?:sound|music)(?: (on|off))?$|^(mute|silence)$/.exec(q);
  if (loud) return { do: "sound", on: loud[1] !== "off" && !loud[2] };
  const lit = /^(light|lens) (\w+)$/.exec(q);
  const part = lit && FILM_PARTS.find((x) => x.id === lit[1]);
  if (part && part.list.some((x) => x.id === lit[2])) return { do: "film", part: part.id, id: lit[2] };
  const axes = /^(?:axes|axis|space) (.+)$/.exec(q);
  if (axes) {
    const words = axes[1].split(/[ ,]+/).filter((w) => !["by", "and", "x", "vs"].includes(w));
    if (readAxes(words)) return { do: "axes", words };
  }
  return null;
}

/** Commands that begin with what is typed, two at most, so that they never crowd out the names. */
export function commandWords(c: Core, input: string): string[] {
  const q = plain(input);
  if (q.length < 2) return [];
  const all = [...FORMATIONS.map((f) => f.id), ...PLAIN.filter(([id]) => id !== "manual").map(([, w]) => w[0]), "manual", ...years(c).map((y) => `only ${y}`), "all years", ...["track", "people", "money", "factory", "history"].flatMap((f) => [`hide ${f}`, `show ${f}`]), "colour by constructor", "colour by result", "colour by year", "colour by family", ...STYLES.map((x) => `style ${x.id}`), "axes date finish driver", ...AXES.map((a) => `axes ${a.words[0]}`)];
  return all.filter((w) => w.startsWith(q) && w !== q).slice(0, 2);
}

/** Years the career spans. */
export function years(c: Core): number[] {
  const [a, z] = c.span.map((d) => Number(isoDay(d).slice(0, 4)));
  return Array.from({ length: z - a + 1 }, (_, i) => a + i);
}
/** A year as a part of the time axis, 0 to 1. */
export function yearWindow(c: Core, year: number): [number, number] {
  const [lo, hi] = c.span;
  const at = (y: number, end: boolean) => Math.min(1, Math.max(0, ((Date.UTC(y, 0, 1) / 86_400_000 - (end ? 1 : 0) - lo) / (hi - lo))));
  return [at(year, false), at(year + 1, true)];
}

/** Commands for the manual: the line, and what it does. */
export const COMMANDS: [string, string][] = [
  ["globe, crown, tree …", "Another shape"],
  ["shapes", "All of them side by side"],
  ["axes date finish grid", `The three axes of the space: ${AXES.map((a) => a.words[0]).join(", ")}`],
  ["only 2025", "One year; all years brings the rest back"],
  ["from 2026-03 to 2026-08", "A part of the career, by month or by year"],
  ["hide money", `A family of records: ${Object.values(FAMILY_LABEL).slice(0, 4).join(", ").toLowerCase()}`],
  ["hide history", "The time before the career, here and on every page"],
  ["save only", "Firsts, ages and lifetime totals from the save alone; \"real history\" brings the real results back"],
  ["colour by result", "Or by constructor, by year, by family"],
  [`style ${STYLES[1].id}`, `Another picture: ${STYLES.map((x) => x.id).join(", ")}`],
  ["ambient", "The shapes one after the other without an end, for a screen nobody works at"],
  ["sound on", "Title fights, scenes and the replay can be heard: a higher tone is a larger lead or a better place"],
  ["light noir", `The light of the picture: ${LIGHTS.map((x) => x.id).join(", ")}`],
  ["lens wide", `The lens: ${LENSES.map((x) => x.id).join(", ")}`],
  ["film of the shapes", "All shapes one after the other, as a show"],
  ["select", "Draw a frame around points to see what they are"],
  ["isolate", "Only what is chosen"],
  ["follow Hamilton", "Marks a driver or a constructor in every table and names them in the Core; unfollow lets go"],
  ["pin", "Puts what is open on the board"],
  ["table", "What is open, as a table with every field"],
  ["show", "The career as a guided show"],
  ["story of Hamilton", "The same for one driver or one constructor"],
  ["listen Hamilton", "One tone for every race of a driver or constructor, the higher the better the place"],
  ["volume 60", "How loud the sound is, 0 to 100"],
  ["duel Hamilton Leclerc", "Two race each other through the career; a year after them limits it to that season, two years set seasons against each other"],
  ["replay", "The career in time, with the championship"],
  ["grow", "Builds the Core again, record by record"],
  ["picture, video", "Saves what is seen"],
  ["share", "A picture of the Core with the career on it, and a link others can compare with"],
  ["clear", "Lets go of everything"],
];
