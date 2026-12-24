import { longestFinishing } from "../analytics";
import { ofKind, type Core } from "./model";
import { plain } from "./ask";
import type { Command } from "./commands";
import { results, standings } from "./facts";
import { brief, code, name, racesOf, seasonsRun, yearOf } from "./screens/base";

/**
 * Lines the manual does not name. They may joke, but never about the figures: whatever stands in an answer is read from the save. They
 * are looked up only after commands and orders, and a test keeps their words away from everything the terminal already understands.
 */
export type Found = {
  id: string;
  say?: string;
  text?: string;
  /** Rows of short words in colours, each row in the middle. */
  art?: { t: string; c?: string | null }[][];
  /** Pictures of signs one after the other, `ms` each; the last one stays. */
  play?: { list: string[]; ms: number };
  /** The five lamps, and how fast you are. */
  game?: "lamps";
  /** Is done once the pictures have run. */
  then?: Command;
  rows?: { label: string; sub?: string; value?: string; node?: number; line?: string }[];
};

type Secret = { id: string; words: string[]; /** Leads to it without giving it away. */ clue: string; make: (c: Core) => Omit<Found, "id"> };

const sec = (ms: number) => `${(ms / 1000).toFixed(ms % 10 ? 3 : 2)} s`;
const mains = (c: Core) => results(c).filter((r) => r.session === "race");
/** The same numbers for the same career, so that a picture does not change when it is drawn again. */
const dice = (seed: number) => { let s = seed || 1; return () => (s = (s * 48271) % 2147483647) / 2147483647; };

/** Winners as baubles on a tree in the colours of their cars, the newest race at the top. */
function tree(c: Core): Found["art"] {
  const wins = mains(c).filter((r) => r.finishPosition === 1).reverse();
  const rows: NonNullable<Found["art"]> = [[{ t: "★", c: "#ffd35c" }]];
  for (let i = 0, wide = 1; i < wins.length && wide < 10; i += wide++) rows.push(wins.slice(i, i + wide).map((r) => ({ t: brief(c, r.driverId).slice(0, 3).toUpperCase(), c: c.nodes[r.teamId]?.c ?? null })));
  return [...rows, [{ t: "┃┃┃" }], [{ t: "┗━━━━┛" }]];
}

/** Codes of the drivers falling through the terminal. */
function rain(c: Core): string[] {
  const names = [...new Set(mains(c).map((r) => r.driverId))].map((d) => ` ${brief(c, d)}`.toUpperCase());
  if (!names.length) return [];
  const [wide, high, roll] = [64, 12, dice(c.total)];
  const drops = Array.from({ length: wide / 2 }, () => ({ word: names[Math.floor(roll() * names.length)], at: Math.floor(roll() * 34) - 22, pace: 1 + Math.floor(roll() * 2) }));
  return Array.from({ length: 44 }, (_, t) => Array.from({ length: high }, (_, y) => drops.map((d) => { const k = y - d.at - Math.floor((t * d.pace) / 2); const n = d.word.length; return k <= 0 && k > -n ? `${d.word[n - 1 + k]} ` : "  "; }).join("").trimEnd()).join("\n"));
}

const SECRETS: Secret[] = [
  { id: "lamps", words: ["lights out", "five lights", "reaction", "reaction test"], clue: "Five of them, and then away we go", make: () => ({ say: "Five lamps. When they go out, be quick.", game: "lamps" }) },
  {
    id: "box", words: ["box box", "box box box", "box"], clue: "What the engineer calls when the tyres are gone", make: (c) => {
      const s = c.sets.find((x) => x.id === "stops");
      const at = s?.fields.findIndex((f) => f.k === "duration") ?? -1;
      const own = s ? s.rows.flatMap((r) => { const v = r[s.links.length + at]; return at >= 0 && typeof v === "number" && v > 0 ? [{ v, d: r[0] as number, race: r[2] as number }] : []; }).sort((a, b) => a.v - b.v) : [];
      return own.length ? { say: `Box, box. The quickest of ${own.length.toLocaleString("en-GB")} stops stood ${sec(own[0].v)}: ${name(c, own[0].d)}, ${name(c, own[0].race)}. Beat that.`, rows: own.slice(0, 3).map((x) => ({ label: name(c, x.d), sub: name(c, x.race), value: sec(x.v), node: x.race })) } : { say: "Box, box. The crew is not ready: this save holds no pit stops." };
    },
  },
  { id: "drs", words: ["drs", "drs enabled", "push to pass"], clue: "Opens within one second of the car in front", make: () => ({ say: "DRS enabled. style plain closes the flap.", then: { do: "style", style: "blaze" } }) },
  { id: "matrix", words: ["matrix", "the matrix", "red pill", "follow the white rabbit"], clue: "There is no spoon", make: (c) => ({ play: { list: [...rain(c), `Wake up. ${c.total.toLocaleString("en-GB")} records are waiting.`], ms: 90 } }) },
  { id: "destruct", words: ["self destruct", "selfdestruct", "destroy", "big bang"], clue: "Every reactor on film has a button for it", make: (c) => ({ play: { list: [...[5, 4, 3, 2, 1].map((n) => `CORE COLLAPSE IN ${n}\n${"█".repeat(n * 6)}${"░".repeat(30 - n * 6)}`), `Nothing was lost. ${c.total.toLocaleString("en-GB")} records find their places again.`], ms: 800 }, then: { do: "grow" } }) },
  {
    id: "glock", words: ["is that glock", "glock", "2008"], clue: "Interlagos, the last corner, four words of a commentator", make: (c) => {
      const done = seasonsRun(c).filter((s) => { const run = new Set(results(c).map((r) => r.raceId)); return racesOf(c, s).every((r) => run.has(r)); });
      const close = done.flatMap((s) => { const t = standings(c, s); return t.length > 1 ? [{ s, t, by: Math.round((t[0].points - t[1].points) * 100) / 100 }] : []; }).sort((a, b) => a.by - b.by)[0];
      return close ? { say: `One point decided it in 2008. The closest title here: ${yearOf(c, close.s)}, ${name(c, close.t[0].key)} by ${close.by} ${close.by === 1 ? "point" : "points"} over ${name(c, close.t[1].key)}.` } : { say: "One point decided it in 2008. Here no season is over yet, so everything can still happen." };
    },
  },
  {
    id: "smooth", words: ["smooth operator", "smooth"], clue: "A song on the team radio, sung by a Spaniard", make: (c) => {
      const best = longestFinishing(mains(c), seasonsRun(c).flatMap((s) => racesOf(c, s)));
      return best ? { say: `The smoothest operator: ${name(c, best.runs[0].driverId)}, ${best.n} ${best.n === 1 ? "start" : "starts"} in a row to the flag${best.runs.length > 1 ? `, a mark that ${best.runs.length - 1} more ${best.runs.length === 2 ? "holds" : "hold"}` : ""}.` } : { say: "Nobody has seen a flag yet." };
    },
  },
  { id: "bwoah", words: ["bwoah", "leave me alone", "leave me alone i know what i m doing", "kimi"], clue: "A Finn who has said enough", make: () => ({ say: "Bwoah.", then: { do: "clear" } }) },
  {
    id: "tree", words: ["xmas", "christmas", "merry christmas", "christmas tree", "vianoce", "vesele vianoce"], clue: "Best typed at the end of December", make: (c) => ({ say: "Merry Christmas. Every bauble is a winner, the newest race at the top.", art: tree(c) }) },
  { id: "sudo", words: ["sudo", "sudo win", "sudo make me champion", "rm rf"], clue: "The word that makes every other terminal obey", make: (c) => ({ say: `You are not in the list of stewards. This incident will be investigated after the race. All ${c.total.toLocaleString("en-GB")} records are still here.` }) },
  { id: "coffee", words: ["coffee", "make coffee", "tea", "kava"], clue: "For the races that start at five in the morning", make: () => ({ say: "418. This is a reactor, not a teapot.", text: "      ( (\n       ) )\n    ........\n    |      |]\n    \\      /\n     `----'" }) },
  {
    id: "answer", words: ["42", "the answer", "meaning of life"], clue: "The answer to everything, as a race of the career", make: (c) => {
      const list = seasonsRun(c).flatMap((s) => racesOf(c, s)).filter((r) => mains(c).some((x) => x.raceId === r));
      const race = list[41];
      const win = mains(c).find((r) => r.raceId === race && r.finishPosition === 1);
      return race != null && win ? { say: `Race 42 of the career: the ${name(c, race)}, won by ${name(c, win.driverId)}.`, rows: [{ label: name(c, race), sub: code(c, race), node: race }] } : { say: `Race 42 has not been run yet. ${Math.max(0, 42 - list.length)} to go.` };
    },
  },
];

export const SECRET_IDS = SECRETS.map((s) => s.id);
export const SECRET_WORDS = SECRETS.flatMap((s) => s.words);

/** Reads a line as one of the hidden ones. A name of the career goes first, whoever bears it. */
export function secret(c: Core, line: string): Found | null {
  const q = plain(line);
  const s = SECRETS.find((x) => x.words.some((w) => plain(w) === q)) ?? (/^sudo\b/i.test(line.trim()) ? SECRETS.find((x) => x.id === "sudo") : undefined);
  if (!s || (["driver", "team", "race", "season"] as const).some((k) => ofKind(c, k).some((i) => plain(c.nodes[i].n) === q || c.nodes[i].a?.some((a) => plain(a) === q)))) return null;
  return { id: s.id, ...s.make(c) };
}

/** What has been found so far, and a word on what has not. */
export const secretList = (found: string[]): { say: string; rows: Found["rows"] } => ({
  say: found.length >= SECRETS.length ? `All ${SECRETS.length} found. The stewards are impressed.` : `${SECRETS.filter((s) => found.includes(s.id)).length} of ${SECRETS.length} found. The rest are hinted at.`,
  rows: SECRETS.map((s) => (found.includes(s.id) ? { label: s.words[0], sub: "found", line: s.words[0] } : { label: "?", sub: s.clue })),
});
