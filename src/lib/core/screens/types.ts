import type { Core, RecordRef } from "../model";
import type { Run } from "../run";
import type { Cell, Format, NodeKind } from "../types";

/**
 * A screen is one page of the application as data: tables and charts of a career, worked out in the browser from the
 * graph. A window of the Core shows it, the console prints it. What a screen shows is said by a short line, such as
 * `standings 2026 constructors`, so it can be typed, shared, pinned and kept.
 */
export type Spec = {
  id: string;
  /** Year of the season, when the screen has one. */
  year?: string;
  /** Keys of the things it is about: `driver:12`. */
  keys?: string[];
  opt?: Record<string, string>;
  /** The question behind an answer, a chart or a table. */
  q?: string;
  view?: string;
};

export type Axis = { label: string; f: Format; unit?: string; /** Places: the best is at the top. */ places?: boolean; signed?: boolean };
export type Series = {
  name: string;
  node?: number;
  /** Colour of a constructor, or `second` for the other side of a comparison. Null: the accent. */
  color?: string | null;
  /** The second car of a constructor. */
  dash?: boolean;
  /** Drawn in the background until it is pointed at. */
  quiet?: boolean;
  v: (number | null)[];
};
export type Column = {
  label: string;
  /** `node`: the cell holds the index of a thing, or -1; a text there is a thing this career does not have. */
  f: Format | "node";
  tip?: string;
  unit?: string;
  signed?: boolean;
  /** The best value of the column stands out. */
  best?: "high" | "low";
  /** A bar behind the number: share of the largest value. */
  bar?: boolean;
};
export type Row = { v: Cell[]; /** Bars behind cells, by column, where a row has a scale of its own: 0 to 1. */ fill?: Record<number, number>; /** Cells, by column, that are a lower limit, with the reason. */ least?: Record<number, string>; /** What the row is about. */ node?: number; color?: string | null; ref?: RecordRef; /** Lit when pointed at, besides the thing itself. */ mark?: boolean };
/** Cells of a matrix are coloured by outcome or by a step from 1 (lowest) to 5. */
export type Tone = "p1" | "p2" | "p3" | "pts" | "ret" | "none" | 1 | 2 | 3 | 4 | 5;
export type MatrixCell = { t: string; /** How many went from the row to the column, where the matrix counts a way from one to the other. */ n?: number; tone?: Tone; tip: string; node?: number; strong?: boolean };

export type Block =
  | { is: "figures"; items: { label: string; value: string; sub?: string; node?: number }[] }
  | { is: "table"; title?: string; cols: Column[]; rows: Row[]; note?: string; /** Two rows that stand against each other: the columns become lines between them. */ against?: boolean }
  | { is: "lines"; title?: string; x: { label: string; short: string; node?: number; /** Something new begins here, a season for one: a line and this word. */ stop?: string }[]; y: Axis; series: Series[]; note?: string; /** A value holds until the next one. */ steps?: boolean }
  | { is: "bars"; title?: string; f: Format; signed?: boolean; unit?: string; keys?: { name: string; color?: string | null }[]; items: { label: string; node?: number; color?: string | null; v: number[]; text?: string }[]; note?: string }
  | { is: "scatter"; title?: string; x: Axis; y: Axis; points: { label: string; node: number; color?: string | null; x: number; y: number }[]; note?: string }
  | { is: "radar"; title?: string; axes: { label: string; max: number }[]; series: { name: string; node?: number; color?: string | null; dash?: boolean; v: (number | null)[] }[]; note?: string }
  | { is: "matrix"; title?: string; corner: string; cols: { label: string; short: string; node?: number; stop?: string }[]; rows: { label: string; node?: number; color?: string | null }[]; cells: (MatrixCell | null)[][]; legend?: [Tone, string][]; note?: string }
  /** A picture made of a driver, a constructor, a race, a season or the career (`lib/core/poster.ts`), up to a day. */
  | { is: "poster"; node: number; until: number; /** One of `DESIGNS`; left out: whatever was chosen last. */ design?: string }
  | { is: "spread"; title?: string; y: Axis; items: { label: string; node: number; color?: string | null; v: { v: number; tip: string }[] }[]; note?: string };

/** One of the forms a screen can take: the table, the course, the picture. */
export type View = { id: string; label: string; blocks: Block[] };
export type Control = { id: string; label: string; value: string; options: [value: string, label: string, /** Heading it stands under. */ group?: string][]; /** Several can be chosen; the values are keys of things. */ many?: number; /** Tabs in which the choice does something. Left out: all of them. */ only?: string[] };
export type Screen = {
  title: string;
  sub?: string;
  views: View[];
  controls?: Control[];
  /** The page of the application that shows the same. */
  href?: string;
  /** What lights up in the Core while the window is in front. */
  nodes?: number[];
  /** Lit in another colour: the other side of a comparison. */
  second?: number[];
  /** Two sides that race each other through the picture while the window is in front. */
  run?: Run | null;
  refs?: RecordRef[];
  /** Lines to try when there is nothing to show. */
  hints?: string[];
};
export type Ctx = {
  /** Season node, or -1. */
  season: number;
  year: string;
  /** The line names the year itself. */
  dated: boolean;
  nodes: number[];
  opt: (k: string) => string | undefined;
  q: string;
  /** The day at which the picture stands. Infinity: all of it. */
  until: number;
};
export type ScreenDef = {
  id: string;
  /** Words that open it, the first is the one it is written with. */
  words: string[];
  label: string;
  about: string;
  group: "Championship" | "Analysis" | "Patterns" | "Records" | "People" | "Operations" | "Anything";
  /** Tabs, so that a line can name one: `standings 2026 places`. */
  views: [id: string, label: string][];
  season?: boolean;
  /** Option that takes a second year of the line: `compare seasons 2026 2027`. */
  second?: string;
  /** Kinds of things it can be about, and how many. Needs: without one there is nothing to show. */
  takes?: { kinds: NodeKind[]; max: number; needs?: boolean };
  /** Words that set an option: `teams` sets of=teams. */
  words2?: Record<string, [opt: string, value: string]>;
  /** What follows the word is a question or a query, not names and years. */
  free?: boolean;
  size?: "wide" | "tall";
  has: (c: Core) => boolean;
  build: (c: Core, x: Ctx) => Screen | null;
};
