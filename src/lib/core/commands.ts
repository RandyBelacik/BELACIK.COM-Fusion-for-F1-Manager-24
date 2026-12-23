import { plain } from "./ask";
import { FORMATIONS, type FormationId } from "./layout";
import { isoDay, type Core } from "./model";
import { FAMILY_LABEL, type Family } from "./types";

/** What a line can do instead of asking. Everything here also has a button. */
export type Command =
  | { do: "form"; form: FormationId }
  | { do: "year"; year: number | null }
  | { do: "family"; family: Family; on: boolean }
  | { do: "colour"; by: "family" | "team" }
  | { do: "clear" | "drift" | "replay" | "grow" | "show" | "pin" | "board" | "table" | "picture" | "record" | "alone" | "full" | "manual" | "tune" };

const PLAIN: [Exclude<Command["do"], "form" | "year" | "family" | "colour">, string[]][] = [
  ["clear", ["clear", "deselect", "nothing", "close"]],
  ["drift", ["drift", "surprise me", "random"]],
  ["replay", ["replay", "play"]],
  ["grow", ["grow", "build", "ignite"]],
  ["show", ["show", "tour", "present", "tell the story", "story"]],
  ["pin", ["pin", "pin this"]],
  ["board", ["pinboard", "pins", "my board"]],
  ["table", ["table", "as table"]],
  ["picture", ["picture", "save picture", "screenshot"]],
  ["record", ["video", "record video"]],
  ["alone", ["isolate", "only this", "alone"]],
  ["full", ["full screen", "fullscreen"]],
  ["manual", ["help", "manual", "?"]],
  ["tune", ["tune"]],
];
const FAMILIES: Record<string, Family> = { track: "track", "on track": "track", people: "people", money: "money", factory: "factory", archive: "archive", fields: "archive", before: "before", past: "before", history: "before", "before the career": "before" };

/** Reads a line as a command, or gives null, and the line is a question. A word that names a kind of record stays a question. */
export function command(c: Core, line: string): Command | null {
  if (line.trim() === "?") return { do: "manual" };
  const q = plain(line);
  const form = FORMATIONS.find((f) => [f.id, `go ${f.id}`, `go to ${f.id}`, `show ${f.id}`].includes(q));
  if (form) return { do: "form", form: form.id };
  for (const [id, words] of PLAIN) if (words.includes(q)) return { do: id };
  const year = /^(?:only|show|go|go to) (\d{4})$/.exec(q);
  if (year && years(c).includes(Number(year[1]))) return { do: "year", year: Number(year[1]) };
  if (/^(?:all years|whole career|show all|everything|today)$/.test(q)) return { do: "year", year: null };
  const fam = /^(hide|show) (.+)$/.exec(q);
  if (fam && FAMILIES[fam[2]]) return { do: "family", family: FAMILIES[fam[2]], on: fam[1] === "show" };
  if (/^colou?r (?:by )?(?:teams?|constructors?)$/.test(q)) return { do: "colour", by: "team" };
  if (/^colou?r (?:by )?(?:family|kinds?)$/.test(q)) return { do: "colour", by: "family" };
  return null;
}

/** Commands that begin with what is typed, two at most, so that they never crowd out the names. */
export function commandWords(c: Core, input: string): string[] {
  const q = plain(input);
  if (q.length < 2) return [];
  const all = [...FORMATIONS.map((f) => f.id), ...PLAIN.filter(([id]) => id !== "manual").map(([, w]) => w[0]), "manual", ...years(c).map((y) => `only ${y}`), "all years", ...["track", "people", "money", "factory", "history"].flatMap((f) => [`hide ${f}`, `show ${f}`]), "colour by constructor", "colour by family"];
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
  ["globe, wall, vortex …", "Another shape"],
  ["only 2025", "One year; all years brings the rest back"],
  ["hide money", `A family of records: ${Object.values(FAMILY_LABEL).slice(0, 4).join(", ").toLowerCase()}`],
  ["hide history", "The time before the career, here and on every page"],
  ["colour by constructor", "Or by family"],
  ["isolate", "Only what is chosen"],
  ["pin", "Puts what is open on the board"],
  ["table", "What is open, as a table with every field"],
  ["show", "The career as a guided show"],
  ["replay", "The career in time, with the championship"],
  ["grow", "Builds the Core again, record by record"],
  ["picture, video", "Saves what is seen"],
  ["clear", "Lets go of everything"],
];
