import { fmtNumber } from "@/lib/format";
import { once } from "./facts";
import { fmtCell, col, connection, day, neighbours, ofKind, recordDay, recordLine, tiesOf, type Core, type RecordRef } from "./model";
import { KIND_LABEL, type Cell, type CoreNode, type Field, type Format, type NodeKind, type RecordSet } from "./types";

/**
 * The brain of the Core: turns a line of text into a question about stored records and answers it. No language model and
 * no guessing: words are matched to names, measures and fields of this career. A line is answered whole or refused: one
 * word that means nothing here, or a filter the records cannot take, refuses it and names the part. The answer says how
 * the line was read. Runs in the browser on the graph that is already there.
 *
 *   most wins 2025            measure, direction, filter
 *   vantor pit stops by race  measure of one constructor, grouped
 *   marrow vs valcourt        head to head
 *   marrow > wind tunnel      not a name: says so; `a > b` finds the chain between two things
 *   results grid>10 position<=3   any field of any kind of record
 */
export type AnswerRow = { label: string; sub?: string; value: string; /** 0 to 1, length of the bar. */ share?: number; node?: number; ref?: RecordRef; /** The value as a number, in the format of the answer. */ n?: number };
export type Answer = {
  kind: "node" | "path" | "versus" | "rank" | "records" | "miss";
  title: string;
  /** How the line was understood, in the words of the interface. */
  read: string;
  value?: string;
  /** Whose the value is, when it is that of the first row: "Name", or "3 level". */
  lead?: string;
  rows: AnswerRow[];
  /** Rows that were found and not listed. */
  more: number;
  /** What lights up in the Core. */
  nodes: number[];
  refs: RecordRef[];
  focus?: number;
  notes: string[];
  /** Lines to try next. */
  hints: string[];
  /** Every value over races or seasons, in the order of time. */
  course?: { label: string; value: string; /** Null: nothing stored for it. */ n: number | null; node: number }[];
  /** Format of the numbers in the rows and in the course. */
  format?: Format;
  /** Head to head: names of the two sides. */
  sides?: [string, string];
};

type Op = "=" | "!=" | "<" | ">" | "<=" | ">=" | "~";
type Cond = { field: string; op: Op; value: Cell };
type Agg = "count" | "sum" | "avg" | "min" | "max" | "last";
export type Measure = {
  id: string;
  /** Sentence start: "Wins", "Fastest pit stop". */
  label: string;
  words: string[];
  set: string;
  field?: string;
  where?: Cond[];
  agg: Agg;
  best: "high" | "low";
  group: NodeKind;
  format?: Format;
  value?: (s: RecordSet, row: Cell[]) => number | null;
  note?: string;
  /** Rows of the set that do not belong into the measure. */
  keep?: (c: Core, s: RecordSet, row: Cell[]) => boolean;
  /** A running count: the largest value stands, also when the fewest are asked for. */
  fixed?: boolean;
  /** Places: the best is the smallest. */
  places?: string;
};

/** Asked for a championship: the points of one season, the newest when none is named. */
const CHAMPION = ["championship standings", "standings", "championship", "world champion", "champion", "champions"];
const MAIN: Cond = { field: "session", op: "=", value: "race" };
const BUDGET = "Season totals as the game keeps them. The running season counts up to the date of the save.";
export const MEASURES: Measure[] = [
  { id: "sprintwins", label: "Sprint wins", words: ["sprint wins", "sprint win", "sprints won"], set: "results", where: [{ field: "session", op: "=", value: "sprint" }, { field: "position", op: "=", value: 1 }], agg: "count", best: "high", group: "driver" },
  { id: "sprintpoles", label: "First in sprint qualifying", words: ["sprint pole positions", "sprint pole position", "sprint poles", "sprint pole"], set: "stages", where: [{ field: "stage", op: "=", value: "SQ3" }, { field: "position", op: "=", value: 1 }], agg: "count", best: "high", group: "driver" },
  { id: "sprintquali", places: "place in sprint qualifying", label: "Average place in sprint qualifying", words: ["sprint qualifying position", "sprint qualifying place", "sprint qualifying", "sprint shootout", "shootout"], set: "stages", field: "position", agg: "avg", best: "low", group: "driver", format: "num", keep: lastSprintStage, note: "The place in the last stage a driver took part in." },
  { id: "sprintlap", label: "Fastest lap in sprint qualifying", words: ["sprint qualifying laps", "sprint qualifying lap"], set: "stages", field: "lap", where: [{ field: "stage", op: "~", value: "SQ" }], agg: "min", best: "low", group: "driver" },
  { id: "wins", label: "Wins", words: ["wins", "win", "won", "victories", "victory", "winner", "winners", "race wins"], set: "results", where: [MAIN, { field: "position", op: "=", value: 1 }], agg: "count", best: "high", group: "driver" },
  { id: "podiums", label: "Podiums", words: ["podiums", "podium", "podium finishes", "top three"], set: "results", where: [MAIN, { field: "position", op: "<=", value: 3 }], agg: "count", best: "high", group: "driver" },
  { id: "points", label: "Points", words: ["points", "point", "scored", "score", ...CHAMPION], set: "results", field: "points", agg: "sum", best: "high", group: "driver", format: "points" },
  { id: "poles", label: "Pole positions", words: ["pole positions", "pole position", "poles", "pole"], set: "qualifying", where: [{ field: "position", op: "=", value: 1 }], agg: "count", best: "high", group: "driver" },
  { id: "dnf", label: "Retirements", words: ["retirements", "retirement", "dnfs", "dnf", "retired", "did not finish"], set: "results", where: [MAIN, { field: "status", op: "=", value: "dnf" }], agg: "count", best: "low", group: "driver", note: "The save does not record why a car retired." },
  { id: "fastest", label: "Fastest laps", words: ["fastest laps", "fastest lap awards"], set: "results", where: [{ field: "fastest", op: "=", value: true }], agg: "count", best: "high", group: "driver" },
  { id: "starts", label: "Starts", words: ["starts", "started", "races started"], set: "results", where: [MAIN, { field: "status", op: "!=", value: "dns" }], agg: "count", best: "high", group: "driver" },
  { id: "gained", label: "Places gained in one race", words: ["places gained", "positions gained", "gained", "climb", "comeback", "comebacks"], set: "results", where: [MAIN], agg: "max", best: "high", group: "driver", value: (s, r) => minus(r[col(s, "grid")], r[col(s, "position")]) },
  { id: "overtakes", label: "Overtakes", words: ["overtakes", "overtake", "overtaken cars", "passes"], set: "results", field: "overtakes", agg: "sum", best: "high", group: "driver" },
  { id: "racelap", label: "Fastest lap in a race", words: ["fastest lap", "fastest race lap", "race lap", "race laps"], set: "results", field: "best", agg: "min", best: "low", group: "driver" },
  { id: "finish", places: "finish", label: "Average finish", words: ["average finish", "finishing position", "finish", "finishes", "average position"], set: "results", field: "position", where: [MAIN], agg: "avg", best: "low", group: "driver", format: "num", note: "Races without a classified finish are left out." },
  { id: "grid", places: "grid position", label: "Average grid position", words: ["grid position", "grid", "starting position"], set: "results", field: "grid", where: [MAIN], agg: "avg", best: "low", group: "driver", format: "num" },
  { id: "stops", label: "Fastest pit stop", words: ["pit stops", "pit stop", "pitstops", "pitstop", "stops", "stop"], set: "stops", field: "duration", agg: "min", best: "low", group: "team" },
  { id: "lap", label: "Fastest qualifying lap", words: ["qualifying lap", "qualifying laps", "lap time", "laptime", "lap", "laps", "qualifying"], set: "qualifying", field: "lap", agg: "min", best: "low", group: "driver" },
  { id: "salary", label: "Salary a year", words: ["salary", "salaries", "paid", "wage", "wages", "earns", "earn", "earning", "highest paid", "expensive", "cheapest"], set: "contracts", field: "salary", agg: "max", best: "high", group: "driver" },
  { id: "contracts", label: "Contract ends after season", words: ["contracts", "contract", "expires", "expiring", "expire", "out of contract"], set: "contracts", field: "end", agg: "min", best: "low", group: "driver" },
  { id: "balance", label: "Balance", words: ["balance", "balances", "money", "cash", "rich", "richest", "poorest", "broke"], set: "balances", field: "balance", agg: "last", best: "high", group: "team" },
  { id: "income", label: "Income", words: ["income", "earned", "revenue"], set: "budgets", field: "income", agg: "sum", best: "high", group: "team", note: BUDGET },
  { id: "spending", label: "Spending", words: ["spending", "spent", "spend", "spends", "costs", "cost"], set: "budgets", field: "spending", agg: "sum", best: "high", group: "team", note: BUDGET },
  { id: "rating", label: "Mean of the stored ratings", words: ["ratings", "rating", "rated", "skill", "skills"], set: "ratings", field: "value", agg: "avg", best: "high", group: "driver", format: "num" },
  { id: "mentality", label: "Mentality", words: ["mentality", "morale", "mood", "happiest"], set: "states", field: "mentality", agg: "last", best: "high", group: "driver" },
  { id: "marketability", label: "Marketability", words: ["marketability", "marketable", "popular"], set: "states", field: "marketability", agg: "last", best: "high", group: "driver" },
  { id: "aggression", label: "Aggression", words: ["aggression", "aggressive"], set: "states", field: "aggression", agg: "last", best: "high", group: "driver" },
  { id: "facility", label: "Mean facility level", words: ["facilities", "facility", "buildings", "headquarters"], set: "facilities", field: "level", agg: "avg", best: "high", group: "team", format: "num" },
  { id: "titles", label: "Titles in the career records", words: ["titles", "title", "championships"], set: "careers", field: "titles", agg: "sum", best: "high", group: "driver", keep: inCareerTotal, note: "Formula 1. The game's own count: its total up to the start of the career, and the seasons since." },
  { id: "objectives", label: "Championship place the board asks for", words: ["objectives", "objective", "board", "expectations"], set: "objectives", field: "target", agg: "min", best: "low", group: "team" },
  { id: "engines", label: "Engines used in a season", words: ["engines", "power units", "engines used"], set: "units", field: "engines", agg: "max", best: "low", group: "team", fixed: true },
];
const STOP_COUNT: Measure = { id: "stopcount", label: "Pit stops", words: [], set: "stops", agg: "count", best: "high", group: "team" };
const STAFF_RATING: Measure = { id: "staffrating", label: "Mean of the stored ratings", words: [], set: "staffratings", field: "value", agg: "avg", best: "high", group: "staff", format: "num" };
/** The last stage of sprint qualifying a driver took part in at a race: the one that gives the place. */
function lastSprintStage(c: Core, s: RecordSet, row: Cell[]): boolean {
  const at = col(s, "stage");
  const all = once(c, "stage keys", () => new Set(s.rows.map((r) => `${r[0]} ${r[2]} ${r[at]}`)));
  const n = /^SQ(\d)$/.exec(String(row[at]))?.[1];
  return !!n && !all.has(`${row[0]} ${row[2]} SQ${Number(n) + 1}`);
}
/** The total before the game already holds the seasons up to its start, so only the seasons of this career are added to it. */
function inCareerTotal(c: Core, s: RecordSet, row: Cell[]): boolean {
  if (row[col(s, "series")] !== "Formula 1") return false;
  const season = row[col(s, "season")];
  return season == null || (season as number) >= Math.min(...c.nodes.flatMap((n) => (n.k === "season" ? [Number(n.a?.[0])] : [])));
}
const minus = (a: Cell, b: Cell) => (typeof a === "number" && typeof b === "number" ? a - b : null);

/** Facts of nodes that can be ranked: the oldest driver, the race with the most safety cars. */
const FACTS: { words: string[]; kind: NodeKind; fact: string; label: string; best: "high" | "low"; age?: boolean; /** Can be added up. */ sum?: boolean }[] = [
  { words: ["oldest", "youngest", "age", "old", "young"], kind: "driver", fact: "Born", label: "Age", best: "high", age: true },
  { words: ["safety cars", "safety car"], kind: "race", fact: "Safety cars", label: "Safety cars", best: "high", sum: true },
  { words: ["hottest", "coldest", "temperature", "hot", "cold"], kind: "race", fact: "Air in the race, °C", label: "Air in the race, °C", best: "high" },
  { words: ["design cost", "design costs", "expensive design", "expensive part", "expensive designs", "expensive parts"], kind: "design", fact: "Design cost", label: "Design cost", best: "high" },
  { words: ["longest circuit", "circuit length", "shortest circuit"], kind: "circuit", fact: "Length in km", label: "Length in km", best: "high" },
];

/** Which kind a name means when several answer to it: the career before what came before it. */
const WEIGHT: NodeKind[] = ["driver", "team", "circuit", "race", "season", "staff", "design", "past", "former", "table"];
const GROUPS = new Map<string, NodeKind>([["who", "driver"], ["drives", "driver"], ["drive", "driver"], ["driver", "driver"], ["drivers", "driver"], ["team", "team"], ["teams", "team"], ["constructor", "team"], ["constructors", "team"], ["circuit", "circuit"], ["circuits", "circuit"], ["track", "circuit"], ["tracks", "circuit"], ["where", "circuit"], ["race", "race"], ["races", "race"], ["round", "race"], ["rounds", "race"], ["weekend", "race"], ["season", "season"], ["seasons", "season"], ["year", "season"], ["years", "season"], ["when", "season"], ["staff", "staff"]]);
const HIGH = ["most", "highest", "biggest", "largest", "longest", "greatest", "maximum", "max", "slowest", "richest", "oldest", "hottest", "happiest"];
const LOW = ["least", "fewest", "lowest", "smallest", "minimum", "min", "fastest", "quickest", "shortest", "poorest", "youngest", "coldest", "broke", "cheapest"];
const FILLER = new Set("the a an of in at on for with has have had is are was were did does do what which show me list all top best worst by per and to from how many much total number count average mean ever that their his her its it get gets got most least any every season's during please career grand prix gp so now today currently current game save stored f1 formula and or can you tell give there been out over make made makes each".split(" "));

export const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’']s\b/g, "").replace(/[^a-z0-9_.+ -]/g, " ").replace(/\.(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------------------------------------------- names

const GENERIC = new Set("circuit international autodromo city street racing course park bay strip ring corniche autodrome speedway de of the grand nazionale red bull".split(" "));
type Name = { text: string; nodes: number[] };
const nameCache = new WeakMap<Core, Name[]>();
const RESERVED = new Set([...FILLER, ...HIGH, ...LOW, ...GROUPS.keys(), ...MEASURES.flatMap((m) => m.words), ...FACTS.flatMap((x) => x.words)]);

/** Every name a line can mention, longest first. Words of the language never count as a short name. */
function names(c: Core): Name[] {
  const known = nameCache.get(c);
  if (known) return known;
  const map = new Map<string, Set<number>>();
  const add = (text: string, i: number, full = false) => {
    const t = plain(text);
    if (t.length < 2 || (!full && RESERVED.has(t))) return;
    (map.get(t) ?? map.set(t, new Set()).get(t)!).add(i);
  };
  // The start of a constructor's name, as long as only one begins that way: "alfa", "alfa romeo", "red bull".
  const starts = (n: CoreNode) => { const w = plain(n.n).split(" "); return w.slice(0, -1).map((_, i) => w.slice(0, i + 1).join(" ")).filter((t) => t.length > 3); };
  // The words of a circuit that are its own: "spa", "silverstone", "las vegas".
  const own = (n: CoreNode) => { const w = plain(n.n).split(" "); return [...w.filter((t) => t.length > 3), ...w.flatMap((t) => (t.includes("-") ? t.split("-").filter((x) => x.length > 2) : [])), ...w.slice(1).map((t, i) => `${w[i]} ${t}`)].filter((t) => !t.split(" ").every((x) => GENERIC.has(x))); };
  const shorts = new Map<string, number>();
  const short = (n: CoreNode) => (n.k === "team" ? starts(n) : n.k === "circuit" ? own(n) : []);
  for (const n of c.nodes) for (const t of new Set(short(n))) shorts.set(`${n.k} ${t}`, (shorts.get(`${n.k} ${t}`) ?? 0) + 1);
  c.nodes.forEach((n, i) => {
    // Tables carry the names of ordinary words ("Races"), so a line has to say that it means the table.
    if (n.k === "table") {
      if (n.n.includes("_")) add(n.n, i, true);
      return add(`table ${n.n}`, i, true);
    }
    // "Front wing 3" exists once per constructor; the names of parts stay words of the language.
    if (n.k === "design") return add(n.n, i, true);
    add(n.n, i, true);
    n.a?.forEach((a) => {
      // A country names a circuit as well as its races; the race answers to its own name.
      if (n.k === "race" && a !== n.a![0]) return;
      add(a, i);
      if (n.k === "race") {
        add(a.replace(/grand prix/i, "GP"), i);
        add(a.replace(/ grand prix/i, ""), i);
      }
    });
    for (const t of new Set(short(n))) if (shorts.get(`${n.k} ${t}`) === 1) add(t, i);
  });
  const out = [...map].map(([text, set]) => ({ text, nodes: [...set] })).sort((a, b) => b.text.length - a.text.length);
  nameCache.set(c, out);
  return out;
}

/** Takes the names out of a line. What is left are the words of the question. */
export function takeNames(c: Core, line: string): { found: number[][]; rest: string } {
  let rest = ` ${line} `;
  const found: { at: number; nodes: number[] }[] = [];
  for (const { text, nodes } of names(c)) {
    const at = rest.indexOf(` ${text} `);
    if (at < 0) continue;
    found.push({ at, nodes });
    rest = `${rest.slice(0, at)} ${"\u0001".repeat(text.length)} ${rest.slice(at + text.length + 2)}`;
  }
  return { found: found.sort((a, b) => a.at - b.at).map((x) => x.nodes), rest: plain(rest.replace(/\u0001/g, " ")) };
}

/** Names close to a word, for "did you mean". */
export function suggest(c: Core, text: string, max = 5): number[] {
  const q = plain(text);
  if (!q) return [];
  const score = (t: string) => {
    if (t === q) return 0;
    if (t.startsWith(q)) return 1;
    if (t.split(" ").some((w) => w.startsWith(q))) return 2;
    if (q.length > 2 && t.includes(q)) return 3;
    return q.length > 3 && Math.abs(t.length - q.length) < 3 && distance(t, q) <= (q.length > 6 ? 2 : 1) ? 4 : 9;
  };
  const best = new Map<number, number>();
  for (const { text: t, nodes } of names(c)) {
    const s = score(t);
    if (s < 9) for (const n of nodes) best.set(n, Math.min(best.get(n) ?? 9, s));
  }
  return [...best].sort((a, b) => a[1] - b[1] || WEIGHT.indexOf(c.nodes[a[0]].k) - WEIGHT.indexOf(c.nodes[b[0]].k) || c.touching[b[0]].length - c.touching[a[0]].length).slice(0, max).map(([n]) => n);
}
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

// ---------------------------------------------------------------------------------------------------- records

const test = (v: Cell, { op, value }: Cond): boolean => {
  if (op === "~") return v != null && plain(String(v)).includes(plain(String(value)));
  if (v == null) return op === "!=" && value != null;
  if (typeof v === "string") {
    const a = v.toLowerCase();
    const b = String(value).toLowerCase();
    return op === "=" ? a === b || a.startsWith(b) : op === "!=" ? a !== b : op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b : a >= b;
  }
  const a = Number(v);
  const b = typeof value === "string" ? Number(value === "yes" || value === "true" ? 1 : value === "no" || value === "false" ? 0 : value) : Number(value);
  return op === "=" ? a === b : op === "!=" ? a !== b : op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b : a >= b;
};

/** The node of a kind a record belongs to, straight or through its race. */
function linkOf(c: Core, s: RecordSet, row: Cell[], kind: NodeKind): number {
  const direct = s.links.indexOf(kind);
  if (direct >= 0) return row[direct] as number;
  if (kind === "circuit" || kind === "season") {
    const race = s.links.indexOf("race");
    if (race >= 0) return c.nodes[row[race] as number]?.up?.find((u) => c.nodes[u].k === kind) ?? -1;
  }
  if (kind === "season") {
    const y = col(s, "season");
    const d = recordDay(c, s, row);
    const year = y >= 0 ? row[y] : d == null ? null : new Date(d * 86_400_000).getUTCFullYear();
    return year == null ? -1 : c.nodes.findIndex((n) => n.k === "season" && n.a?.[0] === String(year));
  }
  return -1;
}
const reaches = (s: RecordSet, kind: NodeKind) => s.links.includes(kind) || ((kind === "circuit" || kind === "season") && s.links.includes("race")) || (kind === "season" && s.fields.some((f) => f.k === "season" || f.k === "date"));

type Scope = Map<NodeKind, Set<number>>;
/** A contract has no season, but it ends with one: "contracts 2028" means those. Takes the season out of the scope. */
function endOfContract(c: Core, set: string, scope: Scope): { cond: Cond; said: string }[] {
  const seasons = scope.get("season");
  if (set !== "contracts" || seasons?.size !== 1) return [];
  scope.delete("season");
  const value = Number(c.nodes[[...seasons][0]].a?.[0]);
  return [{ cond: { field: "end", op: "=", value }, said: `ends after season ${value}` }];
}
/** What part of the career a kind of record covers, when it is not all of it. */
function coverNote(c: Core, s: RecordSet): string[] {
  if (s.id === "money" && s.rows.length) {
    const days = s.rows.map((r) => r[col(s, "date")] as string).sort();
    return [`Transactions: stored from ${fmtCell(days[0], "date")} to ${fmtCell(days.at(-1), "date")}. The game deletes older ones.`];
  }
  const results = c.set("results");
  if (!results || s === results || s.family !== "track" || !s.links.includes("race")) return [];
  const races = (x: RecordSet) => new Set(x.rows.map((r) => r[x.links.indexOf("race")])).size;
  const [n, of] = [races(s), races(results)];
  return n < of ? [`${s.label}: stored for ${n} of ${of} races, so this is not the whole career.`] : [];
}
function scopeOf(c: Core, found: number[][]): Scope {
  const m: Scope = new Map();
  for (const nodes of found) {
    // One name can mean a circuit and its races; the kind with the fewest nodes is the specific one.
    const kinds = Map.groupBy(nodes, (n) => c.nodes[n].k);
    const kind = WEIGHT.find((k) => kinds.has(k))!;
    for (const n of kinds.get(kind)!) (m.get(kind) ?? m.set(kind, new Set()).get(kind)!).add(n);
  }
  return m;
}

function select(c: Core, set: string, conds: Cond[], scope: Scope): RecordRef[] {
  const si = c.sets.findIndex((s) => s.id === set);
  if (si < 0) return [];
  const s = c.sets[si];
  const checks = conds.map((x) => ({ x, i: col(s, x.field) }));
  const scopes = [...scope].filter(([k]) => reaches(s, k));
  return s.rows.flatMap((row, ri) => (checks.every(({ x, i }) => i >= 0 && test(row[i], x)) && scopes.every(([k, set]) => set.has(linkOf(c, s, row, k))) ? [[si, ri] as const] : []));
}

const title = (c: Core, ref: RecordRef, without?: NodeKind): string => {
  const s = c.sets[ref[0]];
  const row = s.rows[ref[1]];
  return s.links.flatMap((k, i) => (k !== without && (row[i] as number) >= 0 ? [c.nodes[row[i] as number].n] : [])).join(", ");
};
/** One record as a line of an answer: what it ties together, and its values. */
export function recordRow(c: Core, ref: RecordRef, without?: NodeKind): AnswerRow {
  const s = c.sets[ref[0]];
  const row = s.rows[ref[1]];
  const main = s.links.findIndex((k, i) => k !== without && (row[i] as number) >= 0);
  const d = recordDay(c, s, row);
  // A field of the save is known by its own name; the table it stands in is the lesser half.
  const name = s.id === "fields" ? `${title(c, ref)}.${row[col(s, "field")]}` : title(c, ref, without) || s.label;
  return { label: name, sub: d != null && !s.links.includes("race") ? fmtCell(new Date(d * 86_400_000).toISOString(), "date") : undefined, value: recordLine(s, row, 3), node: main >= 0 ? (row[main] as number) : undefined, ref };
}

/** Rows an answer lists. A chart or a table asks for all of them. */
let LIST = 12;
/**
 * A grouping over races or seasons is also a course in time. Races whose records hold no value stay in it, or distant races
 * would look like neighbours: `zero` when a count of nothing is meant, otherwise a gap.
 */
function courseOf(c: Core, by: NodeKind, rows: { node: number; v: number }[], held: number[], zero: boolean, show: (v: number) => string): Answer["course"] {
  if ((by !== "race" && by !== "season") || rows.length < 2) return undefined;
  const value = new Map(rows.map((r) => [r.node, r.v]));
  const when = (n: number) => c.nodes[n].t ?? c.nodes[n].a?.[0] ?? "";
  const all = [...new Set([...rows.map((r) => r.node), ...held])].sort((a, b) => when(a).localeCompare(when(b))).map((node) => {
    const n = value.get(node) ?? (zero ? 0 : null);
    return { label: c.nodes[node].n, value: n == null ? "nothing stored" : show(n), n, node };
  });
  return all.length > 2 && all.some((x) => x.n !== all[0].n) ? all : undefined;
}
/** Bars: the longest is the best one shown. Of times and places the smallest is, so those bars are turned round. */
const shares = (rows: (AnswerRow & { n: number })[], low = false): AnswerRow[] => {
  const least = Math.min(...rows.map((r) => r.n));
  if (low && least > 0) return rows.map((r) => ({ ...r, share: least / r.n }));
  const top = Math.max(...rows.map((r) => Math.abs(r.n)), 0);
  return rows.map((r) => ({ ...r, share: top ? Math.max(0, r.n) / top : 0 }));
};

/** "1 race result", "12 race results". */
const counted = (n: number, plural: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? plural.replace(/ies$/, "y").replace(/s$/, "") : plural}`;
type Ranked = { node: number; v: number; ref?: RecordRef; refs: RecordRef[] };
function rank(c: Core, m: Pick<Measure, "set" | "field" | "agg" | "value">, refs: RecordRef[], group: NodeKind): Ranked[] {
  const s = c.set(m.set)!;
  const fi = m.field ? col(s, m.field) : -1;
  const by = new Map<number, { ref: RecordRef; v: number }[]>();
  for (const ref of refs) {
    const row = s.rows[ref[1]];
    const node = linkOf(c, s, row, group);
    if (node < 0) continue;
    const v = m.agg === "count" ? 1 : m.value ? m.value(s, row) : (row[fi] as number | null);
    if (v == null || typeof v !== "number") continue;
    (by.get(node) ?? by.set(node, []).get(node)!).push({ ref, v });
  }
  return [...by].map(([node, list]) => {
    const all = list.map((x) => x.ref);
    if (m.agg === "min" || m.agg === "max") {
      const b = list.reduce((a, x) => ((m.agg === "min" ? x.v < a.v : x.v > a.v) ? x : a));
      return { node, v: b.v, ref: b.ref, refs: [b.ref] };
    }
    if (m.agg === "last") {
      const b = list.reduce((a, x) => ((recordDay(c, s, s.rows[x.ref[1]]) ?? 0) >= (recordDay(c, s, s.rows[a.ref[1]]) ?? 0) ? x : a));
      return { node, v: b.v, ref: b.ref, refs: [b.ref] };
    }
    const sum = list.reduce((a, x) => a + x.v, 0);
    return { node, v: m.agg === "avg" ? sum / list.length : sum, refs: all };
  });
}

const formatOf = (c: Core, m: Measure, agg: Agg): Format => (agg === "avg" ? (fieldOf(c, m)?.f === "sec" ? "sec" : fieldOf(c, m)?.f === "lap" ? "lap" : fieldOf(c, m)?.f === "money" ? "money" : "num") : (m.format ?? (agg === "count" ? "int" : (fieldOf(c, m)?.f ?? "num"))));
const fieldOf = (c: Core, m: Measure): Field | undefined => c.set(m.set)?.fields.find((f) => f.k === m.field);

const empty = { rows: [], more: 0, nodes: [], refs: [], notes: [], hints: [] };
export const EXAMPLES = ["most wins", "fastest pit stops", "highest salary", "biggest climb", "oldest driver", "spending by team", "results grid>10 position<=3"];

const miss = (c: Core, line: string, why: string): Answer => ({ ...empty, kind: "miss", title: why, read: "Not understood, so nothing was guessed.", nodes: [], hints: [...suggest(c, line, 4).map((n) => c.nodes[n].n), ...EXAMPLES.slice(0, 3)] });

// ---------------------------------------------------------------------------------------------------- the question

/** Words that stand for something of this career: "my team", "this season", "last race". A line that uses none stays as it is. */
function resolve(c: Core, line: string): string {
  const races = c.nodes.filter((n) => n.k === "race" && n.t).sort((a, b) => a.t!.localeCompare(b.t!));
  const done = (n: CoreNode) => n.facts?.some(([l, v]) => l === "Completed" && v === true);
  const last = races.filter(done).at(-1);
  const next = races.find((n) => !done(n) && (!last || n.t! > last.t!));
  const years = c.nodes.flatMap((n) => (n.k === "season" ? [Number(n.a?.[0])] : [])).sort((a, b) => a - b);
  const year = last ? Number(last.t!.slice(0, 4)) : years.at(-1);
  const team = c.career.playerTeam == null ? null : c.nodes[c.career.playerTeam]?.n;
  let out = line.replace(/\ball[- ]time\b/gi, " ").replace(/\b(this|the) (career|save|game)\b/gi, " ").replace(/\b(best|worst) (race )?results?\b/gi, "$1 finish");
  // "2026 to 2028" holds the years between as well.
  out = out.replace(/\b(\d{4})\s*(?:to|until|till|through|-|–)\s*(\d{4})\b/gi, (all, a, b) => (Number(b) > Number(a) && Number(b) - Number(a) < 60 ? Array.from({ length: Number(b) - Number(a) + 1 }, (_, i) => Number(a) + i).filter((y) => years.includes(y) || y === Number(a) || y === Number(b)).join(" ") : all));
  if (last) out = out.replace(/\b(last|latest|most recent|previous) (race|grand prix|gp)\b/gi, last.n);
  if (next) out = out.replace(/\bnext (race|grand prix|gp)\b/gi, next.n);
  if (year) out = out.replace(/\b(this|current) (season|year)\b/gi, String(year));
  if (year && years.includes(year - 1)) out = out.replace(/\b(last|previous) (season|year)\b/gi, String(year - 1));
  if (team) out = out.replace(/\b(my|our) (team|constructor)\b/gi, team).replace(/\b(my|our|we|i)\b/gi, team);
  return out;
}

const readable = (w: string) => FILLER.has(w) || GROUPS.has(w);
const many = (k: NodeKind) => KIND_LABEL[k][1].toLowerCase();
const one = (k: NodeKind) => KIND_LABEL[k][0].toLowerCase();

/** Answers one line. Never throws: a line that means nothing here comes back as a miss with things to try. */
export function ask(c: Core, input: string, /** Leaves out the lines to try next; they are found by asking them. */ brief = false): Answer {
  const line = input.trim().slice(0, 300);
  if (!line) return miss(c, "", "Type a name or a question");
  const query = formal(c, line);
  if (query) return query;

  const chain = /^(?:path\s+|how (?:is|are)\s+)?(.+?)\s*(?:->|>|→|\bconnected to\b|\blinked to\b)\s*(.+)$/i.exec(line);
  if (chain) return path(c, chain[1].replace(/^path\s+/i, ""), chain[2]);

  const clear = resolve(c, line);
  const versus = /\s(?:vs\.?|versus|against)\s/i.test(clear);
  const { found, rest } = takeNames(c, plain(clear.replace(/\b(vs\.?|versus|against)\b/gi, " ")));
  const scope = scopeOf(c, found);

  // --- words of the question ---
  let words = ` ${rest} `;
  const has = (w: string) => words.includes(` ${w} `);
  const drop = (w: string) => { while (has(w)) words = words.replace(` ${w} `, " "); };
  /** Refuses the line, names the part that stands in the way, and offers the line without it if that can be read. */
  const refuse = (why: string, without: string[] = []): Answer => {
    const rows = [...scope].flatMap(([, set]) => (set.size === 1 ? [...set] : [])).slice(0, 4).map((n) => ({ label: c.nodes[n].n, sub: KIND_LABEL[c.nodes[n].k][0], value: "", node: n }));
    const shorter = without.reduce((l, w) => l.replace(new RegExp(`(^|\\s)${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[\\s?!.,]|$)`, "gi"), " "), clear).replace(/\s+/g, " ").trim();
    const works = without.length > 0 && shorter && shorter !== clear && shorter.length > 1 ? ask(c, shorter, true) : null;
    const near = without.flatMap((w) => suggest(c, w, 3)).map((n) => c.nodes[n].n);
    return { ...empty, kind: "miss", title: why, read: "Refused, so that nothing is guessed.", rows, nodes: rows.map((r) => r.node), hints: [...new Set([...(works && works.kind !== "miss" ? [shorter] : []), ...near, ...(near.length ? [] : EXAMPLES.slice(0, 3))])].slice(0, 5) };
  };
  const quoted = (l: string[]) => `"${l.join(" ")}"`;

  const groups = [...words.matchAll(/\s(?:by|per)(?=\s(\w+)\s)/g)].flatMap((m) => (GROUPS.has(m[1]) ? [m[1]] : []));
  if (groups.length > 1) return refuse("An answer can be grouped by one thing at a time", [`by ${groups[1]}`, `and ${groups[1]}`]);
  const askedGroup = groups.length ? GROUPS.get(groups[0]) : undefined;
  if (askedGroup) words = words.replace(new RegExp(`\\s(by|per)\\s${groups[0]}\\s`), " ");

  // Direction. A word inside a longer phrase belongs to the phrase: "fastest laps" is a measure, not a question for the smallest.
  const phrase = MEASURES.flatMap((m) => m.words).filter((w) => w.includes(" ") && has(w)).sort((a, b) => b.length - a.length)[0];
  const loose = phrase ? words.replace(` ${phrase} `, " ") : words;
  const top = HIGH.find((w) => loose.includes(` ${w} `));
  const low = LOW.find((w) => loose.includes(` ${w} `));
  const worst = ["worst", "bottom"].find(has);
  const best = ["best", "top"].find(has);
  if (top && low) return refuse(`"${top}" and "${low}" ask for opposite ends`);
  const counts = /\b(how many|how much|number of|count|total)\b/.test(rest);

  // A role narrows the staff: "race engineer".
  let staff = false;
  const role = [...new Set(c.nodes.flatMap((n) => (n.k === "staff" && n.d ? [n.d] : [])))].find((d) => has(plain(d)) || has(`${plain(d)}s`) || has(plain(d).replace(/^head of/, "heads of")));
  if (role) {
    for (const w of [plain(role), `${plain(role)}s`, plain(role).replace(/^head of/, "heads of")]) drop(w);
    const all = new Set(c.nodes.flatMap((n, i) => (n.k === "staff" && n.d === role ? [i] : [])));
    scope.set("staff", scope.has("staff") ? new Set([...scope.get("staff")!].filter((n) => all.has(n))) : all);
    staff = true;
  }
  if (has("staff")) staff = true;

  // A kind of part narrows the designs: "front wing". Unless it is part of a stored name, "engine purchase".
  const stored = storedValue(c, words);
  const spoken = (t: string) => MEASURES.some((m) => m.words.some((w) => w.split(" ").includes(t) && has(w)));
  const part = stored && !stored.part ? undefined : [...new Set(c.nodes.flatMap((n) => (n.k === "design" && n.a?.[0] ? [n.a[0]] : [])))].find((t) => has(plain(t)) || (has(`${plain(t)}s`) && !spoken(`${plain(t)}s`)));
  const season = (n: CoreNode) => scope.get("season") && [...scope.get("season")!].some((x) => n.facts?.some(([l, v]) => l === "Season" && String(v) === c.nodes[x].a?.[0]));
  if (part) {
    drop(plain(part));
    drop(`${plain(part)}s`);
    scope.set("design", new Set(c.nodes.flatMap((n, i) => (n.k === "design" && n.a?.[0] === part ? [i] : []))));
  }

  // Facts of things: ages, safety cars, temperatures, the cost of a design.
  const price = part ? ["cost", "costs", "expensive", "price", "cheapest"].find(has) : undefined;
  const fact = price ? { x: FACTS.find((x) => x.fact === "Design cost")!, hit: price } : FACTS.map((x) => ({ x, hit: x.words.find(has) })).find((x) => x.hit);
  if (fact?.hit) {
    drop(fact.hit);
    const open = words.trim().split(" ").filter((w) => w && !readable(w) && !HIGH.includes(w) && !LOW.includes(w));
    if (open.length) return refuse(`${quoted(open)} means nothing here`, open);
    return rankFacts(c, staff && fact.x.age ? { ...fact.x, kind: "staff" } : fact.x, !!low, !!(top || low), scope, /\b(average|mean)\b/.test(rest)) ?? refuse(`${fact.x.label} cannot be asked that way`);
  }

  const notes: string[] = [];
  const said: string[] = [];
  // Weather is a fact of the race; it narrows every kind of record that names one.
  const wet = ["wet", "rain", "rainy", "raining"].find(has);
  const dry = wet ? undefined : has("dry") ? "dry" : undefined;
  // Rain on Saturday and rain on Sunday are stored apart.
  const saturday = ["pole", "poles", "pole position", "pole positions", "qualifying", "qualifying lap", "qualifying laps"].some(has);
  if (wet || dry) {
    const races = c.nodes.flatMap((n, i) => (n.k === "race" ? [{ i, rain: n.facts?.find(([l]) => l === (saturday ? "Rain in qualifying" : "Rain in the race"))?.[1] ?? null, done: n.facts?.some(([l, v]) => l === "Completed" && v === true) }] : [])).filter((r) => r.done);
    const unknown = races.filter((r) => r.rain == null).length;
    if (unknown) notes.push(`The weather of ${saturday ? "qualifying" : "the race"} is stored for ${races.length - unknown} of ${races.length} races.`);
    const fit = new Set(races.filter((r) => r.rain === !!wet && (!scope.has("race") || scope.get("race")!.has(r.i))).map((r) => r.i));
    drop((wet ?? dry)!);
    scope.set("race", fit);
    said.push(saturday ? (wet ? "rain in qualifying" : "dry qualifying") : wet ? "rain in the race" : "dry races");
    if (!fit.size) return refuse(wet ? `No ${saturday ? "qualifying" : "race"} with rain is stored for that` : `No dry ${saturday ? "qualifying" : "race"} is stored for that`);
  }
  const sprint = ["sprint", "sprints"].find(has);

  // The longest matching phrase names the measure, so "sprint wins" is not read as "wins".
  const named = MEASURES.filter((m) => c.set(m.set))
    .flatMap((m) => m.words.filter(has).map((w) => ({ m, w })))
    .sort((a, b) => b.w.length - a.w.length)[0];
  let m = named?.m;
  if (named) {
    drop(named.w);
    // "contracts expiring": every word of the measure is understood once the measure is.
    for (const w of named.m.words) if (!CHAMPION.includes(w) || CHAMPION.includes(named.w)) drop(w);
  }
  if (m?.id === "stops" && (/\b(how many|number of|count|total)\b/.test(rest) || ["most", "fewest", "least"].includes(top ?? low ?? ""))) m = STOP_COUNT;
  if (staff && (!m || m.id === "rating") && (m || best || worst || top || low)) m = STAFF_RATING;
  let agg = m?.agg ?? "count";
  let label = m?.label ?? "";
  let dir: "high" | "low" = top ? "high" : low ? "low" : worst ? (m?.best === "high" ? "low" : "high") : m?.id === "dnf" ? "high" : (m?.best ?? "high");
  if (m?.places && (best || worst || top || low)) {
    // Of places the best is the smallest, whatever word asks for it.
    const good = !!best || ["highest", "greatest"].includes(top ?? "");
    if (!good && !worst && low !== "lowest") return refuse(`"${top ?? low}" does not fit a place. Ask for the best, the worst or the average`);
    [agg, dir, label] = good ? ["min", "low", `Best ${m.places}`] : ["max", "high", `Worst ${m.places}`];
  }
  const champion = !!named && CHAMPION.includes(named.w);
  if (champion) {
    drop("won");
    drop("win");
    drop("winner");
    if (!scope.has("season")) {
      const newest = c.nodes.flatMap((n, i) => (n.k === "season" && c.touching[i].length + c.below[i].length ? [i] : [])).filter((i) => c.below[i].some((r) => c.touching[r].length)).sort((a, b) => Number(c.nodes[b].a?.[0]) - Number(c.nodes[a].a?.[0]))[0];
      if (newest != null) scope.set("season", new Set([newest]));
    }
    if (scope.get("season")?.size !== 1) return refuse("A championship belongs to one season");
    label = "Championship points";
    notes.push("Points of all stored sessions added up. A running season is not decided yet, and equal points are not separated here; the season page does both.");
  }

  let conds: Cond[] = [...(m?.where ?? [])];
  if (stored && !part && (!m || m.set === stored.set || m.id === "rating" || m.id === "facility" || (stored.set === "money" && ["income", "spending"].includes(m.id)))) {
    const field = stored.set === "money" ? "amount" : stored.set === "facilities" ? "level" : stored.set === "stopstages" ? "duration" : "value";
    if (!(m && m.set === stored.set && m.id !== "rating" && m.id !== "facility")) {
      m = { id: "stored", label: `${stored.value} (${c.set(stored.set)!.label.toLowerCase()})`, words: [], set: stored.set, field, agg: stored.set === "money" ? "sum" : stored.set === "stopstages" ? "min" : "max", best: stored.set === "stopstages" ? "low" : "high", group: c.set(stored.set)!.links[0], value: stored.set === "money" ? (s, r) => Math.abs(r[col(s, "amount")] as number) : undefined };
      agg = m.agg;
      conds = [];
      if (!top && !low) dir = worst ? (m.best === "high" ? "low" : "high") : m.best;
    }
    conds.push({ field: stored.field, op: stored.part ? "~" : "=", value: stored.value });
    label = m.id === "stored" ? m.label : `${m.label}, ${stored.value}`;
    drop(stored.part ?? plain(stored.value));
  }
  if (sprint && m?.set === "results" && m.id !== "sprintwins") {
    conds = [...conds.filter((x) => x.field !== "session"), { field: "session", op: "=", value: "sprint" }];
    label = `${label}, sprints`;
    drop(sprint);
  }

  const entities = [...scope].flatMap(([, set]) => [...set]);
  const only = (k: NodeKind) => (scope.get(k)?.size === 1 ? [...scope.get(k)!][0] : -1);
  const results = m ? undefined : ["results", "result", "classification"].find(has);
  if (results) {
    drop(results);
    if (sprint) drop(sprint);
    if (top || low || best || worst) return refuse(`"${top ?? low ?? best ?? worst}" of the results by which measure?`, [(top ?? low ?? best ?? worst)!]);
  }
  const transactions = m ? undefined : ["transactions", "transaction"].find(has);
  if (transactions) drop(transactions);
  const open = words.trim().split(" ").filter((w) => w && !readable(w) && w !== worst && !(HIGH.includes(w) || LOW.includes(w)));
  if (open.length) return refuse(m || entities.length || top || low ? `${quoted(open)} means nothing here` : `Nothing in this career is called ${quoted(open)}`, open);

  if (!m) {
    if (transactions && c.set("money")) {
      const si = c.sets.findIndex((s) => s.id === "money");
      const s = c.sets[si];
      if ([...scope.keys()].some((k) => !reaches(s, k))) return refuse(`Transactions do not name a ${one([...scope.keys()].find((k) => !reaches(s, k))!)}`);
      const size = (r: RecordRef) => Math.abs(s.rows[r[1]][col(s, "amount")] as number);
      const refs = select(c, "money", [], scope).sort((a, b) => (low ? size(a) - size(b) : size(b) - size(a)));
      return { ...empty, kind: "records", title: refs.length ? counted(refs.length, "transactions") : "Transactions: nothing stored for that", read: ["transactions", ...entities.map((n) => c.nodes[n].n), `${low ? "smallest" : "largest"} first, in or out`].join(" · "), rows: refs.slice(0, LIST).map((r) => recordRow(c, r)), more: Math.max(0, refs.length - LIST), refs, notes: coverNote(c, s) };
    }
    const groupsSaid = words.trim().split(" ").flatMap((w) => GROUPS.get(w) ?? []);
    if (results && entities.length && c.set("results")) return listResults(c, scope, sprint ? "sprint" : undefined, [...said], notes) ?? refuse(`No ${sprint ? "sprint" : "race"} result is stored for that`);
    if (sprint) return refuse(`"${sprint}" means nothing here`, [sprint]);
    if (results) return refuse("Results of what? Name a race, a circuit, a season, a driver or a constructor");
    if (top || low || best || worst) return { ...refuse(`"${top ?? low ?? best ?? worst}" by which measure?`), hints: groupsSaid.includes("team") ? ["most points by team", "spending by team", "fastest pit stops"] : ["most wins", "most points by driver", "elo rating", "ratings"] };
    if (said.length && !scope.has("driver") && !scope.has("team")) {
      const list = select(c, "results", [MAIN, { field: "position", op: "=", value: 1 }], scope);
      const races = [...new Set(list.map(([, i]) => c.set("results")!.rows[i][2] as number))].sort((a, b) => c.nodes[a].t!.localeCompare(c.nodes[b].t!));
      if (races.length) return { ...empty, kind: "records", title: `${races.length} ${races.length === 1 ? "race" : "races"}`, read: [...said, "in order of date"].join(" · "), rows: races.slice(0, LIST).map((n) => ({ label: c.nodes[n].n, value: `won by ${list.filter(([, i]) => c.set("results")!.rows[i][2] === n).map(([, i]) => c.nodes[c.set("results")!.rows[i][0] as number].n).join(", ")}`, node: n })), more: Math.max(0, races.length - LIST), nodes: races, notes };
    }
    if (said.length) return refuse("What about it? Add a measure, such as wins or points");
    // The people of one constructor.
    const crew = groupsSaid.includes("staff") || staff ? "staff" : groupsSaid.includes("driver") && !has("who") ? "driver" : /\b(drives?)\b/.test(rest) ? "driver" : undefined;
    if (crew && only("team") >= 0 && c.set("contracts") && !scope.has("driver")) {
      const s = c.set("contracts")!;
      const refs = select(c, "contracts", [], new Map([...scope].filter(([k]) => k === "team" || k === "staff"))).filter(([, i]) => (s.rows[i][s.links.indexOf(crew)] as number) >= 0);
      const at = (r: RecordRef) => s.rows[r[1]][s.links.indexOf(crew)] as number;
      const seat = (r: RecordRef) => String(s.rows[r[1]][col(s, "seat")]);
      refs.sort((a, b) => Number(!/race/i.test(seat(a))) - Number(!/race/i.test(seat(b))) || seat(a).localeCompare(seat(b), "en", { numeric: true }));
      if (refs.length && ![...scope.keys()].some((k) => !["team", "staff"].includes(k))) return { ...empty, kind: "records", title: `${c.nodes[only("team")].n}: ${refs.length} ${many(crew)} under contract`, read: `contracts · ${c.nodes[only("team")].n}, at the date of the save`, rows: refs.slice(0, LIST).map((r) => ({ label: c.nodes[at(r)].n, value: recordLine(s, s.rows[r[1]], 3), node: at(r), ref: r })), more: Math.max(0, refs.length - LIST), nodes: refs.map(at), refs };
    }
    if (versus) {
      const pair = (["driver", "team"] as const).map((k) => [...(scope.get(k) ?? [])]).find((l) => l.length === 2);
      if (!pair) return refuse("Two drivers or two constructors can be compared");
      return headToHead(c, pair[0], pair[1], new Map([...scope].filter(([k]) => k !== c.nodes[pair[0]].k))) ?? refuse("That part of the career cannot be compared");
    }
    if (part) {
      const list = [...scope.get("design")!].filter((n) => (!scope.has("team") || c.nodes[n].up?.some((u) => scope.get("team")!.has(u))) && (!scope.has("season") || season(c.nodes[n])));
      if ([...scope.keys()].some((k) => !["design", "team", "season"].includes(k)) || !list.length) return refuse(`No ${part.toLowerCase()} design is stored for that`);
      list.sort((a, b) => (c.nodes[b].t ?? "").localeCompare(c.nodes[a].t ?? ""));
      return { ...empty, kind: "records", title: counted(list.length, `${part.toLowerCase()} designs`), read: "part designs, the newest first", rows: list.slice(0, LIST).map((n) => ({ label: c.nodes[n].n, value: [c.nodes[n].d, c.nodes[n].t ? fmtCell(c.nodes[n].t, "date") : null].filter(Boolean).join(", "), node: n })), more: Math.max(0, list.length - LIST), nodes: list };
    }
    // A circuit and a season name a race.
    if (scope.size === 2 && scope.has("season") && scope.has("circuit")) {
      const races = c.nodes.flatMap((n, i) => (n.k === "race" && [...scope.values()].every((set) => n.up?.some((u) => set.has(u))) ? [i] : []));
      if (races.length === 1) return aboutNode(c, races[0]);
      if (!races.length) return refuse("There was no race there in that season");
    }
    // "Hamilton team", "how many races 2025": the things of one kind that belong to another.
    const kin = groupsSaid.find((g) => entities.length === 1 && g !== c.nodes[entities[0]].k);
    if (kin) {
      const near = new Map(neighbours(c, entities[0]).filter((x) => c.nodes[x.node].k === kin).map((x) => [x.node, 0]));
      // A season or a circuit has its records through its races.
      for (const at of [entities[0], ...c.below[entities[0]].filter((n) => c.nodes[n].k === "race")]) {
        for (const n of c.nodes[at].up ?? []) if (n !== entities[0] && c.nodes[n].k === kin && !near.has(n)) near.set(n, 0);
        for (const [si, ri] of tiesOf(c, at)) {
          const x = linkOf(c, c.sets[si], c.sets[si].rows[ri], kin);
          if (x >= 0) near.set(x, (near.get(x) ?? 0) + 1);
        }
      }
      const list = [...near].map(([node, records]) => ({ node, records })).sort((a, b) => b.records - a.records || a.node - b.node);
      if (!list.length) return refuse(`No ${one(kin)} is stored for that`);
      if (kin === "race" || kin === "season") list.sort((a, b) => String(c.nodes[a.node].t ?? c.nodes[a.node].a?.[0]).localeCompare(String(c.nodes[b.node].t ?? c.nodes[b.node].a?.[0])));
      const done = kin === "race" ? list.filter((x) => c.nodes[x.node].facts?.some(([l, v]) => l === "Completed" && v === true)).length : null;
      return { ...empty, kind: "records", title: `${c.nodes[entities[0]].n}: ${list.length} ${list.length === 1 ? one(kin) : many(kin)}`, read: `${many(kin)} linked to ${c.nodes[entities[0]].n}${done != null ? `, ${done} of them run` : ""}`, rows: list.slice(0, LIST).map((x) => ({ label: c.nodes[x.node].n, value: x.records ? counted(x.records, "records") : "no record yet", node: x.node })), more: Math.max(0, list.length - LIST), nodes: list.map((x) => x.node) };
    }
    if (entities.length === 1) return aboutNode(c, entities[0]);
    if (found.length === 2 && found.every((f) => f.length === 1)) return path(c, c.nodes[found[0][0]].n, c.nodes[found[1][0]].n);
    if (entities.length) {
      const list = entities.slice(0, LIST);
      return { ...empty, kind: "records", title: role ? `${entities.length} ${entities.length === 1 ? role.toLowerCase() : `in the role ${role.toLowerCase()}`}` : `${entities.length} things answer to that name`, read: role ? "staff by role" : "by name", rows: list.map((n) => ({ label: c.nodes[n].n, value: c.nodes[n].d ?? KIND_LABEL[c.nodes[n].k][0], node: n })), more: entities.length - list.length, nodes: entities };
    }
    const g = groupsSaid[0];
    if (g) {
      const all = c.nodes.flatMap((n, i) => (n.k === g ? [i] : [])).sort((a, b) => c.touching[b].length - c.touching[a].length);
      return { ...empty, kind: "records", title: `${all.length} ${many(g)}`, read: "everything of this kind, the ones with the most records first", rows: all.slice(0, LIST).map((n) => ({ label: c.nodes[n].n, value: `${c.touching[n].length} records`, node: n })), more: Math.max(0, all.length - LIST), nodes: all };
    }
    return miss(c, line, "That line names nothing stored in this career");
  }

  // --- a measure ---
  if (versus && !(["driver", "team", "staff"] as const).some((k) => (scope.get(k)?.size ?? 0) > 1)) return refuse("Two drivers or two constructors can be set against each other. For seasons or races, group by them", ["vs", "vs.", "versus", "against"]);
  const s = c.set(m.set);
  if (!s) return refuse(`${label}: this career holds no such records`);
  if (m.id === "contracts") for (const x of endOfContract(c, m.set, scope)) conds.push(x.cond);
  const field = fieldOf(c, m);
  const time = ["sec", "lap", "time"].includes(field?.f ?? "");
  const mean = /\b(average|mean)\b/.test(rest);
  // "Average points per race": the total shared out over the races, not a mean of every single row.
  const spreadOut = mean && !m.places && (askedGroup === "race" || askedGroup === "season") && ["count", "sum"].includes(agg);
  if (spreadOut) label = `Average ${label.replace(/^\w/, (x) => x.toLowerCase())} per ${askedGroup}`;
  else if (mean && !m.places) {
    if (!field) return refuse(`${label} are counted, so they have no average here`, ["average", "mean"]);
    if (agg !== "avg") label = `Average ${label.replace(/^Fastest /, "").replace(/^\w/, (x) => x.toLowerCase())}`;
    agg = "avg";
  } else if (/\btotal\b/.test(rest) && field && !time && agg !== "avg") {
    if (agg === "max") label = `Total ${label.toLowerCase()}`;
    agg = "sum";
  } else if (!m.places && !m.fixed && agg === "min" && dir === "high") [agg, label] = ["max", label.replace(/^Fastest/, "Slowest")];
  else if (!m.places && !m.fixed && agg === "max" && dir === "low") agg = "min";
  notes.push(...(m.note ? [m.note] : []), ...coverNote(c, s));

  const unable = [...scope.keys()].find((k) => !reaches(s, k));
  // What came before the career has records of its own, in the words of the game's history.
  if (unable === "past" || unable === "former") return { ...refuse(`${s.label} begin with the career`), hints: [...scope.get(unable)!].slice(0, 2).flatMap((n) => ["pastresults", "finals"].filter((x) => c.set(x)).map((x) => `${x} ${(c.nodes[n].a?.[0] ?? c.nodes[n].n).toLowerCase()}`)) };
  if (unable) return refuse(`${s.label} do not name a ${one(unable)}`, [...scope.get(unable)!].flatMap((n) => [c.nodes[n].n, ...(c.nodes[n].a ?? [])]).filter((t) => plain(clear).includes(plain(t))));
  if (askedGroup && !reaches(s, askedGroup)) return refuse(`${s.label} do not name a ${one(askedGroup)}`, [`by ${groups[0]}`, `per ${groups[0]}`]);

  // Asked about one driver or constructor: the answer is theirs, spread over seasons or races, and not a list of one.
  const subject = (["driver", "staff", "team"] as const).find((k) => only(k) >= 0 && reaches(s, k));
  const saidGroup = words.trim().split(" ").map((w) => GROUPS.get(w)).find((g) => g && reaches(s, g));
  let group = askedGroup ?? saidGroup ?? (staff && reaches(s, "staff") ? "staff" : reaches(s, m.group) ? m.group : s.links[0]);
  const spread = !!subject && !askedGroup && (!saidGroup || scope.get(saidGroup)?.size === 1);
  if (spread) {
    const seasons = c.nodes.filter((n) => n.k === "season").length;
    if (s.links.includes("race")) group = seasons > 1 && !scope.has("season") ? "season" : "race";
    else if (s.id === "budgets") group = scope.has("season") ? "team" : "season";
    else group = subject;
  }
  if (["lap", "racelap"].includes(m.id) && !scope.has("circuit") && !scope.has("race")) notes.push("Laps of different circuits cannot be compared. Add a circuit.");

  const keep = m.keep;
  const refs = select(c, m.set, conds, scope).filter(([, i]) => !keep || keep(c, s, s.rows[i]));
  const ranked: Ranked[] = rank(c, { ...m, agg }, refs, group);
  // A count of nothing is zero only for those who have records it could have counted.
  const base = m.agg === "count" ? rank(c, { set: m.set, agg: "count" }, select(c, m.set, [...conds.filter((x) => x.field === "session"), ...(m.set === "results" ? [{ field: "status", op: "!=", value: "dns" } as Cond] : [])], scope), group) : [];
  const chances = new Map(base.map((x) => [x.node, x.v]));
  if (dir === "low" || spread) for (const x of base) if (!ranked.some((r) => r.node === x.node)) ranked.push({ node: x.node, v: 0, refs: [] });
  const format = formatOf(c, m, agg);
  const chronological = !top && !low && !best && !worst && (group === "season" || group === "race");
  const when = (n: number) => c.nodes[n].t ?? c.nodes[n].a?.[0] ?? "";
  ranked.sort((a, b) => (chronological ? when(a.node).localeCompare(when(b.node)) : dir === "high" ? b.v - a.v : a.v - b.v) || (chances.get(b.node) ?? 0) - (chances.get(a.node) ?? 0) || c.nodes[a.node].n.localeCompare(c.nodes[b.node].n));
  const inScope = [...scope].flatMap(([k, set]) => (k === "race" && said.length ? said : k === "staff" && role ? [role.toLowerCase()] : set.size > 3 ? [`${set.size} ${many(k)}`] : [...set].map((n) => c.nodes[n].n)));
  const read = [s.label.toLowerCase(), ...conds.map((x) => `${s.fields.find((f) => f.k === x.field)?.label.toLowerCase()} ${x.op === "~" ? "contains" : x.op} ${x.value === true ? "yes" : fmtCell(x.value, s.fields.find((f) => f.k === x.field)?.f ?? "text")}`), ...inScope, `by ${one(group)}`].join(" · ");
  const name = [label, ...inScope].join(", ");
  if (!ranked.length) return { ...empty, kind: "rank", title: `${name}: ${base.length ? "none" : "nothing stored"}`, value: base.length ? "0" : undefined, read, notes, hints: EXAMPLES.slice(0, 3) };
  const list = ranked.slice(0, LIST);
  // The figure answers the question: the subject's own total, mean or extreme; the sum when a number was asked for; else the first of the ranking.
  // Over seasons or races the rows stand in order of date, so the first of them answers nothing: the figure is that of all together.
  const all = rank(c, { ...m, agg }, refs, group).reduce((a, r) => a + r.v, 0);
  const extreme = Math[dir === "high" ? "max" : "min"](...ranked.map((r) => r.v));
  const together = agg === "avg" ? ranked.reduce((a, r) => a + r.v * r.refs.length, 0) / Math.max(1, ranked.reduce((a, r) => a + r.refs.length, 0)) : ["count", "sum"].includes(agg) ? all : agg === "last" ? null : extreme;
  const whole = spreadOut ? all / ranked.length : chronological || (subject && group === askedGroup && !top && !low) ? together : subject && !askedGroup && !(saidGroup && !spread) && !((top || low) && ["count", "sum", "avg"].includes(agg)) ? (rank(c, { ...m, agg }, refs, subject)[0]?.v ?? 0) : counts && ["count", "sum"].includes(agg) && !top && !low ? all : list[0].v;
  const first = !chronological && !spreadOut && whole === list[0].v && ranked.length > 1 && !(counts && ["count", "sum"].includes(agg) && !top && !low);
  const level = ranked.filter((r) => r.v === list[0].v).length;
  const bare = clear.replace(/\b(by|per|each)\s+\w+/gi, " ").replace(/\s+/g, " ").trim();
  const next = brief ? [] : (["driver", "team", "season", "circuit", "race"] as NodeKind[]).filter((g) => g !== group && reaches(s, g)).map((g) => `${bare} by ${one(g).replace("race weekend", "race").replace("staff member", "staff")}`).filter((q) => { const a = ask(c, q, true); return a.kind === "rank" && a.rows.length > 1; });
  const show = (v: number) => fmtCell(agg === "avg" && format !== "num" ? Math.round(v) : v, format);
  return {
    kind: "rank",
    title: name,
    read,
    value: whole == null ? undefined : spreadOut ? (format === "money" ? show(Math.round(whole)) : fmtNumber(whole, 1)) : show(whole),
    lead: first ? (level > 1 ? `${level} level` : c.nodes[list[0].node].n) : undefined,
    rows: shares(list.map((r) => ({ label: c.nodes[r.node].n, sub: r.ref ? title(c, r.ref, group) || undefined : agg === "avg" ? (r.refs.length > 1 ? `${r.refs.length} records` : undefined) : low && chances.has(r.node) ? `of ${chances.get(r.node)}` : undefined, value: show(r.v), node: r.node, ref: r.ref, n: r.v })), m.best === "low" && dir === "low"),
    more: ranked.length - list.length,
    format,
    course: courseOf(c, group, ranked, m.agg === "count" ? base.map((x) => x.node) : rank(c, { set: m.set, agg: "count" }, select(c, m.set, [], scope), group).map((x) => x.node), m.agg === "count", show),
    nodes: [...new Set([...ranked.map((r) => r.node), ...(entities.length > 12 ? [] : entities)])],
    refs: ranked.flatMap((r) => r.refs),
    focus: subject ? only(subject) : undefined,
    notes,
    hints: next.slice(0, 3),
  };
}

/** The same answer with every row, for a chart or a table. */
export function askAll(c: Core, line: string, rows = 5000): Answer {
  const was = LIST;
  LIST = rows;
  try {
    return ask(c, line, true);
  } finally {
    LIST = was;
  }
}

/** The results of a race, of a circuit over the years, or of a driver, in order. */
function listResults(c: Core, scope: Scope, session: string | undefined, said: string[], notes: string[]): Answer | null {
  const s = c.set("results")!;
  if ([...scope.keys()].some((k) => !reaches(s, k))) return null;
  const refs = select(c, "results", session ? [{ field: "session", op: "=", value: session }] : [], scope);
  if (!refs.length) return null;
  const at = (r: RecordRef, k: string) => s.rows[r[1]][col(s, k)];
  const date = (r: RecordRef) => c.nodes[s.rows[r[1]][2] as number].t ?? "";
  refs.sort((a, b) => date(b).localeCompare(date(a)) || String(at(a, "session")).localeCompare(String(at(b, "session"))) || ((at(a, "position") as number) ?? 99) - ((at(b, "position") as number) ?? 99));
  const names = [...scope].flatMap(([k, set]) => (k === "race" && said.length ? said : set.size > 3 ? [`${set.size} ${many(k)}`] : [...set].map((n) => c.nodes[n].n)));
  return { ...empty, kind: "records", title: `${counted(refs.length, "results")}, ${names.join(", ")}`, read: ["race results", ...(session ? [session] : []), ...names, "the newest race first, then by place"].join(" · "), rows: refs.slice(0, Math.max(40, LIST)).map((r) => recordRow(c, r)), more: Math.max(0, refs.length - Math.max(40, LIST)), refs, notes };
}

/** A value of a text field used as a word: a rating, a facility, a kind of transaction. */
function storedValue(c: Core, words: string): { set: string; field: string; value: string; /** Only a word of the stored value: "sponsorship". */ part?: string } | null {
  const FIELDS: [string, string][] = [["ratings", "rating"], ["facilities", "facility"], ["money", "category"], ["designstats", "stat"], ["staffratings", "rating"], ["crew", "rating"], ["stopstages", "stage"]];
  let best: ReturnType<typeof storedValue> = null;
  for (const [set, field] of FIELDS) {
    const s = c.set(set);
    if (!s) continue;
    const i = col(s, field);
    for (const v of new Set(s.rows.map((r) => r[i] as string))) if (words.includes(` ${plain(v)} `) && v.length > (best?.value.length ?? 0)) best = { set, field, value: v };
  }
  if (best) return best;
  for (const w of words.trim().split(" ").filter((x) => x.length > 4 && !RESERVED.has(x)))
    for (const [set, field] of FIELDS) {
      const s = c.set(set);
      if (s?.rows.some((r) => plain(r[col(s, field)] as string).split(" ").includes(w))) return { set, field, value: `${w.charAt(0).toUpperCase()}${w.slice(1)}`, part: w };
    }
  return null;
}

/** Ranks things by one of their own facts. Null when the line narrows them by something they do not know. */
function rankFacts(c: Core, x: (typeof FACTS)[number], low: boolean, ends: boolean, scope: Scope, mean = false): Answer | null {
  const asOf = c.career.asOf ?? (c.span[1] > 366 ? new Date(c.span[1] * 86_400_000).toISOString().slice(0, 10) : null);
  if (x.age && !asOf) return { ...empty, kind: "miss", title: "No date is stored for this career, so no age can be given", read: "Refused, so that nothing is guessed.", hints: EXAMPLES.slice(0, 3) };
  const contracts = c.set("contracts");
  const under = (i: number, teams: Set<number>) => !!contracts && c.touching[i].some(([si, ri]) => c.sets[si] === contracts && teams.has(contracts.rows[ri][2] as number));
  const people = x.kind === "driver" || x.kind === "staff";
  const fits = ([k, set]: [NodeKind, Set<number>], i: number): boolean | null => {
    const n = c.nodes[i];
    if (k === x.kind) return set.has(i);
    if (people) return k === "team" ? under(i, set) : null;
    if (x.kind === "race" && (k === "season" || k === "circuit")) return !!n.up?.some((u) => set.has(u));
    if (x.kind === "design" && k === "team") return !!n.up?.some((u) => set.has(u));
    if (x.kind === "design" && k === "season") return n.facts?.some(([l, v]) => l === "Season" && [...set].some((s) => c.nodes[s].a?.[0] === String(v))) ?? false;
    return null;
  };
  const all = ofKind(c, x.kind);
  if (all.length && [...scope].some((e) => fits(e, all[0]) === null)) return null;
  const rows = all.filter((i) => [...scope].every((e) => fits(e, i))).flatMap((i) => {
    const n = c.nodes[i];
    const f = n.facts?.find(([l]) => l === x.fact);
    if (!f || f[1] == null) return [];
    const v = x.age ? (day(asOf!) - day(f[1] as string)) / 365.2425 : Number(f[1]);
    return [{ label: n.n, sub: n.k === "design" ? (n.d ?? undefined) : x.age ? fmtCell(f[1], "date") : undefined, value: x.age ? String(Math.floor(v)) : fmtCell(f[1], f[2]), node: i, n: v }];
  });
  rows.sort((a, b) => (low ? a.n - b.n : b.n - a.n) || a.label.localeCompare(b.label));
  const list = rows.slice(0, LIST);
  const names = [...scope].flatMap(([k, set]) => (set.size > 3 ? [`${set.size} ${KIND_LABEL[k][1].toLowerCase()}`] : [...set].map((n) => c.nodes[n].n)));
  const add = x.sum && !ends;
  const read = [KIND_LABEL[x.kind][1].toLowerCase(), x.fact.toLowerCase(), ...names, `${low ? "lowest" : "highest"} first`].join(" · ");
  const total = rows.reduce((a, r) => a + r.n, 0);
  const format = all.map((i) => c.nodes[i].facts?.find(([l]) => l === x.fact)?.[2]).find((f) => f) ?? "num";
  const title = [x.age ? `${mean ? "Average age" : x.label} on ${fmtCell(asOf, "date")}` : mean ? `Average, ${x.label}` : x.label, ...names].join(", ");
  if (!rows.length) return { ...empty, kind: "rank", title: `${title}: nothing stored`, read };
  return { ...empty, kind: "rank", title, read, value: mean ? (x.age || ["int", "num"].includes(format) ? fmtNumber(total / rows.length, 1) : fmtCell(Math.round(total / rows.length), format)) : add ? fmtNumber(total, 0) : list[0].value, lead: mean || add || rows.length < 2 ? undefined : rows[1].value === rows[0].value ? `${rows.filter((r) => r.value === rows[0].value).length} level` : rows[0].label, rows: shares(list), format: x.age ? "int" : format, more: rows.length - list.length, nodes: rows.map((r) => r.node), notes: mean ? [`The mean of the ${rows.length} that store it.`] : add ? [`Added up over the ${rows.length} races that store it.`] : [] };
}

function aboutNode(c: Core, node: number): Answer {
  const n = c.nodes[node];
  const near = neighbours(c, node);
  return { ...empty, kind: "node", title: n.n, read: `${KIND_LABEL[n.k][0].toLowerCase()} · by name`, value: `${c.touching[node].length} records`, rows: [], nodes: [node, ...near.slice(0, 40).map((x) => x.node)], refs: c.touching[node], focus: node };
}

function path(c: Core, a: string, b: string): Answer {
  const pick = (t: string) => {
    const q = plain(t);
    const exact = names(c).find((x) => x.text === q)?.nodes;
    return exact ?? takeNames(c, q).found[0] ?? suggest(c, q, 1).filter((n) => plain([c.nodes[n].n, ...(c.nodes[n].a ?? [])].join(" ")).split(" ").some((w) => w.startsWith(q)));
  };
  const [from, to] = [pick(a)[0], pick(b)[0]];
  if (from == null) return miss(c, a, `Nothing in this career is called "${a.trim()}"`);
  if (to == null) return miss(c, b, `Nothing in this career is called "${b.trim()}"`);
  const steps = connection(c, from, to);
  const names2 = `${c.nodes[from].n} to ${c.nodes[to].n}`;
  if (!steps) return { ...empty, kind: "path", title: `${names2}: no connection`, read: "No chain of stored records ties the two together.", nodes: [from, to] };
  return {
    ...empty,
    kind: "path",
    title: names2,
    read: "The shortest chain of stored records between the two",
    value: `${steps.length - 1} ${steps.length === 2 ? "step" : "steps"}`,
    rows: steps.map((x) => ({ label: c.nodes[x.node].n, value: x.via ? `${c.sets[x.via[0]].label}: ${recordLine(c.sets[x.via[0]], c.sets[x.via[0]].rows[x.via[1]], 2)}` : x.node === from ? KIND_LABEL[c.nodes[x.node].k][0] : "belongs together", node: x.node, ref: x.via ?? undefined })),
    nodes: steps.map((x) => x.node),
    refs: steps.flatMap((x) => (x.via ? [x.via] : [])),
  };
}

/** Two drivers or constructors side by side, over the career or the part of it the line names. */
function headToHead(c: Core, a: number, b: number, within: Scope): Answer | null {
  const kind = c.nodes[a].k;
  if (["driver", "team", "staff", "design", "table"].some((k) => within.has(k as NodeKind))) return null;
  const ids = kind === "team" ? ["points", "wins", "podiums", "poles", "dnf", "stops", "balance", "facility"] : ["points", "wins", "podiums", "poles", "finish", "dnf", "overtakes", "salary", "rating"];
  const refs: RecordRef[] = [];
  const notes = new Set<string>();
  const rows = ids.flatMap((id): AnswerRow[] => {
    const m = MEASURES.find((x) => x.id === id)!;
    const s = c.set(m.set);
    // What does not know the season or circuit asked for is left out, not shown for the whole career.
    if (!s || !s.links.includes(kind) || [...within.keys()].some((k) => !reaches(s, k))) return [];
    const scope: Scope = new Map([[kind, new Set([a, b])], ...within]);
    const r = rank(c, m, select(c, m.set, m.where ?? [], scope), kind);
    const base = rank(c, { set: m.set, agg: "count" }, select(c, m.set, (m.where ?? []).filter((x) => x.field === "session"), scope), kind);
    const va = r.find((x) => x.node === a);
    const vb = r.find((x) => x.node === b);
    if (!base.length) return [];
    // A count of nothing is zero only for the one who has records; without them the value is missing.
    const of = (v: Ranked | undefined, n: number) => v?.v ?? (m.agg === "count" && base.some((x) => x.node === n) ? 0 : null);
    if (id === "points" || id === "wins") refs.push(...(va?.refs ?? []), ...(vb?.refs ?? []));
    for (const t of coverNote(c, s)) notes.add(t);
    const f = formatOf(c, m, m.agg);
    const [x, y] = [of(va, a), of(vb, b)];
    if (x == null && y == null) return [];
    // The longer side is the better one: of retirements and places that is the smaller number. A salary is neither, and debts make no bar.
    const total = id === "salary" || x == null || y == null || x < 0 || y < 0 ? 0 : x + y;
    return [{ label: m.label, value: `${fmtCell(x, f)} : ${fmtCell(y, f)}`, share: total ? (m.best === "low" ? y! : x!) / total : undefined }];
  });
  const where = [...within].flatMap(([, set]) => [...set].map((n) => c.nodes[n].n));
  return { ...empty, kind: "versus", title: `${c.nodes[a].n} against ${c.nodes[b].n}`, sides: [c.nodes[a].n, c.nodes[b].n], read: [KIND_LABEL[kind][1].toLowerCase(), ...(where.length ? where : ["whole career in this workspace"])].join(" · "), rows, nodes: [a, b], refs, notes: rows.length ? [...notes] : ["Neither has records that can be compared."] };
}

// ---------------------------------------------------------------------------------------------------- the formal language

const NUM = /^(-?\d+(?:\.\d+)?)(k|m|b|s|%)?$/i;
/** "2.2s" is stored in milliseconds, "20m" in dollars, "80%" as a share, "1:23.4" as a lap. */
export function parseValue(raw: string, f: Format): Cell {
  const v = raw.replace(/^["']|["']$/g, "");
  const lap = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(v);
  if (lap && (f === "lap" || f === "time")) return Math.round((Number(lap[1]) * 60 + Number(lap[2])) * 1000);
  const n = NUM.exec(v);
  if (!n || f === "text" || f === "date") return v;
  const x = Number(n[1]);
  const u = n[2]?.toLowerCase();
  if (f === "sec" || f === "lap" || f === "time") return u === "s" || Math.abs(x) < 400 ? Math.round(x * 1000) : x;
  if (u === "%") return x / 100;
  return x * (u === "k" ? 1e3 : u === "m" ? 1e6 : u === "b" ? 1e9 : 1);
}

/**
 * `<kind of record> <field><op><value> … [count|sum|avg|min|max [field] by <thing>] [sort <field> [asc|desc]]`
 * Null when the line is not written that way, so the plain reading gets its turn.
 */
function formal(c: Core, line: string): Answer | null {
  const parts = line.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];
  const s = c.sets.find((x) => x.id === parts[0]?.toLowerCase());
  if (!s) return null;
  const conds: Cond[] = [];
  const scope: number[][] = [];
  const without: [NodeKind, Set<number>][] = [];
  const said: string[] = [];
  let tail: { agg: Agg; field?: string; by: NodeKind } | null = null;
  let sort: Field | undefined;
  let turn: "asc" | "desc" | undefined;
  const isCond = (p: string) => /^[a-z]+(<=|>=|!=|=|<|>|~|:)/i.test(p);
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i];
    const e = /^([a-z]+)(<=|>=|!=|=|<|>|~|:)(.+)$/i.exec(p);
    if (e) {
      const key = e[1].toLowerCase();
      const op = (e[2] === ":" ? "=" : e[2]) as Op;
      const kind = GROUPS.get(key);
      const field = s.fields.find((f) => f.k === key);
      if (field) {
        conds.push({ field: key, op, value: parseValue(e[3], field.f) });
        said.push(`${field.label.toLowerCase()} ${op} ${e[3].replace(/["']/g, "")}`);
      } else if (kind) {
        let name = plain(e[3].replace(/["']/g, ""));
        // The name can go on in the next words: "team!=vantor gp".
        for (let n = 4; n > 0; n--) {
          const more = parts.slice(i + 1, i + 1 + n);
          const longer = more.length === n && !more.some(isCond) ? plain([name, ...more].join(" ")) : null;
          if (!longer || !names(c).some((x) => x.text === longer && x.nodes.some((k) => c.nodes[k].k === kind))) continue;
          name = longer;
          i += n;
          break;
        }
        const nodes = (names(c).find((x) => x.text === name)?.nodes ?? suggest(c, name, 8)).filter((n) => c.nodes[n].k === kind);
        if (!nodes.length) return miss(c, name, `No ${KIND_LABEL[kind][0].toLowerCase()} is called "${name}"`);
        const as = nodes.length === 1 ? c.nodes[nodes[0]].n : `${nodes.length} matches for ${name}`;
        if (!["=", "~", "!="].includes(op)) return { ...miss(c, "", `A ${KIND_LABEL[kind][0].toLowerCase()} is a name: write ${key}= or ${key}!=`), hints: [] };
        if (op === "!=") {
          if (!reaches(s, kind)) return { ...miss(c, "", `${s.label} do not name a ${KIND_LABEL[kind][0].toLowerCase()}`), hints: [] };
          without.push([kind, new Set(nodes)]);
          said.push(`not ${as}`);
        } else {
          scope.push(nodes);
          said.push(as);
        }
      } else return { ...miss(c, "", `${s.label} have no field "${key}"`), hints: s.fields.map((f) => `${s.id} ${f.k}`).slice(0, 6), read: `Fields: ${s.fields.map((f) => f.k).join(", ")}` };
      continue;
    }
    const w = p.toLowerCase();
    const next = parts[i + 1]?.toLowerCase();
    // "max" is also a first name: it is a sum of the line only before a field or "by".
    if (["count", "sum", "avg", "min", "max"].includes(w) && (!next || next === "by" || s.fields.some((f) => f.k === next))) {
      const field = s.fields.find((f) => f.k === parts[i + 1]?.toLowerCase());
      if (field) i++;
      const by = parts[i + 1]?.toLowerCase() === "by" ? GROUPS.get(parts[i + 2]?.toLowerCase() ?? "") : undefined;
      if (!by || (w !== "count" && !field)) return { ...miss(c, "", `Write it as: ${s.id} ${w} ${w === "count" ? "" : `${s.fields.find((f) => f.f !== "text")?.k ?? "field"} `}by ${s.links[0]}`), hints: [] };
      if (!reaches(s, by)) return miss(c, "", `${s.label} do not name a ${KIND_LABEL[by][0].toLowerCase()}`);
      tail = { agg: w as Agg, field: field?.k, by };
      i += 2;
    } else if (w === "sort") {
      i++;
      sort = s.fields.find((f) => f.k === next);
      if (!sort) return { ...miss(c, "", next ? `${s.label} have no field "${next}"` : "Sort by which field?"), hints: s.fields.slice(0, 6).map((f) => `${s.id} sort ${f.k}`), read: `Fields: ${s.fields.map((f) => f.k).join(", ")}` };
      const way = parts[i + 1]?.toLowerCase();
      if (way === "asc" || way === "desc") {
        turn = way;
        i++;
      }
    } else {
      // A field named on its own: list the records by it. Anything else has to be a name.
      const field = s.fields.find((f) => f.k === w);
      if (field) {
        sort = field;
        continue;
      }
      // A name can have several words: the longest run of words that is one counts.
      let words = 0;
      while (words < 5 && parts[i + words] && !isCond(parts[i + words])) words++;
      let hit: number[] | undefined;
      for (; words > 0 && !hit; words--) {
        const name = plain(parts.slice(i, i + words).join(" "));
        hit = names(c).find((x) => x.text === name)?.nodes;
        if (hit) i += words - 1;
      }
      if (!hit) return null;
      scope.push(hit);
      said.push(hit.length === 1 ? c.nodes[hit[0]].n : `${hit.length} matches for ${p}`);
    }
  }
  const within = scopeOf(c, scope);
  for (const x of endOfContract(c, s.id, within)) {
    conds.push(x.cond);
    // The year was noted as a season when it was read.
    const at = said.findIndex((w) => w === `${x.cond.value} season`);
    said.splice(at < 0 ? said.length : at, at < 0 ? 0 : 1, x.said);
  }
  const lost = [...within.keys()].find((k) => !reaches(s, k));
  if (lost) return { ...miss(c, "", `${s.label} do not name a ${KIND_LABEL[lost][0].toLowerCase()}`), hints: [s.id] };
  const refs = select(c, s.id, conds, within).filter(([, i]) => without.every(([k, set]) => !set.has(linkOf(c, s, s.rows[i], k))));
  const read = [s.label.toLowerCase(), ...said].join(" · ");
  if (tail) {
    const t = tail;
    const field = s.fields.find((f) => f.k === t.field);
    const ranked = rank(c, { set: s.id, field: t.field, agg: t.agg }, refs, t.by).sort((a, b) => (t.agg === "min" ? a.v - b.v : b.v - a.v));
    const f = t.agg === "count" ? "int" : (field?.f ?? "num");
    const list = ranked.slice(0, LIST);
    const show = (v: number) => fmtCell(t.agg === "avg" && f !== "num" ? Math.round(v) : v, f);
    return { ...empty, kind: "rank", format: f, course: courseOf(c, t.by, ranked, rank(c, { set: s.id, agg: "count" }, select(c, s.id, [], within), t.by).map((x) => x.node), t.agg === "count", show), title: `${t.agg === "count" ? "Count" : `${t.agg} of ${field!.label.toLowerCase()}`} by ${KIND_LABEL[t.by][0].toLowerCase()}`, read, value: `${refs.length} records`, rows: shares(list.map((r) => ({ label: c.nodes[r.node].n, value: show(r.v), node: r.node, ref: r.ref, n: r.v }))), more: ranked.length - list.length, nodes: ranked.map((r) => r.node), refs: ranked.flatMap((r) => r.refs) };
  }
  if (sort) {
    const i = col(s, sort.k);
    const v = (r: RecordRef) => s.rows[r[1]][i];
    const down = turn ? turn === "desc" : !["sec", "lap", "time", "date", "text"].includes(sort.f) && sort.k !== "position" && sort.k !== "grid";
    refs.sort((a, b) => (v(a) == null ? 1 : v(b) == null ? -1 : (v(a)! < v(b)! ? -1 : v(a)! > v(b)! ? 1 : 0) * (down ? -1 : 1)));
  }
  return { ...empty, kind: "records", title: counted(refs.length, s.label.toLowerCase()), read, value: undefined, rows: refs.slice(0, Math.max(40, LIST)).map((r) => recordRow(c, r)), more: Math.max(0, refs.length - Math.max(40, LIST)), nodes: [], refs, notes: refs.length ? [] : ["No record fits all of these at once."] };
}

/** Words that can follow what is typed: names first, then measures, kinds of records and fields. */
export function complete(c: Core, input: string, max = 6): string[] {
  const parts = input.split(/\s+/);
  const last = parts.at(-1) ?? "";
  const q = plain(last);
  if (!q) return [];
  const s = c.sets.find((x) => x.id === parts[0].toLowerCase());
  const head = parts.slice(0, -1).join(" ");
  const join = (w: string) => (head ? `${head} ${w}` : w);
  if (s && parts.length > 1) {
    const fields = s.fields.filter((f) => f.k.startsWith(q)).map((f) => join(f.k));
    if (fields.length) return fields.slice(0, max);
  }
  // After "most" a measure follows, not a name.
  const asks = [...HIGH, ...LOW].includes(plain(parts.at(-2) ?? ""));
  const people = (asks ? [] : suggest(c, last, 3)).filter((n) => plain(c.nodes[n].n).split(" ").some((w) => w.startsWith(q))).map((n) => join(c.nodes[n].n));
  const measures = MEASURES.filter((m) => c.set(m.set)).flatMap((m) => m.words.filter((w) => w.startsWith(q) && !(head && CHAMPION.includes(w))).slice(0, 1)).map(join);
  const sets = head ? [] : c.sets.filter((x) => x.id.startsWith(q)).map((x) => x.id);
  return [...new Set(head ? [...measures, ...people] : [...people, ...measures, ...sets])].filter((x) => x.toLowerCase() !== input.trim().toLowerCase()).slice(0, max);
}
