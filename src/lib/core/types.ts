/**
 * The Core: one career as a graph of things (drivers, constructors, races, part designs …) and of records (one per stored
 * row) that tie them together. The server builds it from the database (services/core.ts); everything in lib/core works
 * on this shape alone, so it runs in the browser and is tested without a database.
 */
import type { RealHistory } from "@/lib/analytics/real";

export const NODE_KINDS = ["season", "race", "circuit", "driver", "team", "staff", "design", "past", "former", "table"] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export const KIND_LABEL: Record<NodeKind, [one: string, many: string]> = {
  season: ["Season", "Seasons"],
  race: ["Race weekend", "Race weekends"],
  circuit: ["Circuit", "Circuits"],
  driver: ["Driver", "Drivers"],
  team: ["Constructor", "Constructors"],
  staff: ["Staff member", "Staff"],
  design: ["Part design", "Part designs"],
  past: ["Season before the career", "Seasons before the career"],
  former: ["Former driver", "Former drivers"],
  table: ["Save table", "Save tables"],
};

export type Cell = string | number | boolean | null;
export type Format = "int" | "num" | "points" | "lap" | "time" | "sec" | "money" | "date" | "text" | "code" | "bool" | "share";

export type CoreNode = {
  k: NodeKind;
  /** Database id, or the name of a table of the save. */
  id: number | string;
  n: string;
  /** Other names it answers to: a three-letter code, a country. */
  a?: string[];
  /** Stored colour of a constructor. */
  c?: string | null;
  /** One line that tells it apart. */
  d?: string | null;
  href?: string;
  /** ISO date, for things that happen on a day. */
  t?: string | null;
  /** Nodes it belongs to: design to constructor, race to season and circuit. */
  up?: number[];
  facts?: [label: string, value: Cell, format: Format][];
};

/** Where a record comes from, in families. They carry the colours of the Core. */
export type Family = "track" | "people" | "money" | "factory" | "archive" | "before";
export const FAMILY_LABEL: Record<Family, string> = { track: "On track", people: "People", money: "Money", factory: "Factory", archive: "Save fields", before: "Before the career" };

export type Field = { k: string; label: string; f: Format };
export type RecordSet = {
  id: string;
  /** "Pit stops" */
  label: string;
  family: Family;
  /** Kinds of the leading columns of each row; those columns hold node indexes, or -1. */
  links: NodeKind[];
  fields: Field[];
  rows: Cell[][];
};

export type CoreGraph = {
  career: { id: number; name: string; demo: boolean; asOf: string | null; playerTeam: number | null };
  nodes: CoreNode[];
  sets: RecordSet[];
  /** What its people had really done before the career. Not from the save, so it is no record and is counted nowhere among them. */
  real?: RealHistory<number> & { source: string };
};

/** The archive half: every table and column of the save, with what is known about it. */
export type Archive = { nodes: CoreNode[]; set: RecordSet; /** False: no save is at hand, the list is that of the examined saves. */ own: boolean };
