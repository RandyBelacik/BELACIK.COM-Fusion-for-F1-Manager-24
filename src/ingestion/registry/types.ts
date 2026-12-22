/**
 * Field registry: what is known about every table and column found in F1 Manager 24 saves. It describes the
 * game's data only; which fields Fusion reads and where they go is in lineage.ts.
 */
export const FIELD_STATUSES = ["confirmed", "probable", "unknown", "deprecated", "not_investigated"] as const;
export type FieldStatus = (typeof FIELD_STATUSES)[number];
export const STATUS_LABEL: Record<FieldStatus, string> = {
  confirmed: "Confirmed",
  probable: "Probable",
  unknown: "Unknown",
  deprecated: "Deprecated",
  not_investigated: "Not yet investigated",
};
export const STATUS_HINT: Record<FieldStatus, string> = {
  confirmed: "The meaning was checked against other data in a real save.",
  probable: "The name and values suggest this meaning; it was not proven.",
  unknown: "Examined, meaning not established.",
  deprecated: "The game marks it as unused, or it holds no usable value.",
  not_investigated: "Found in a save, not examined yet.",
};

export const DOMAINS = {
  career: "Career",
  championship: "Championship",
  race: "Race",
  qualifying: "Qualifying",
  practice: "Practice",
  strategy: "Strategy",
  driver: "Drivers",
  staff: "Staff",
  constructor: "Constructors",
  car: "Car and parts",
  facility: "Facilities",
  finance: "Finances",
  sponsorship: "Sponsorship",
  regulation: "Regulations",
  media: "Mail and media",
  player: "Player",
  session: "Live session",
  reference: "Reference lists",
  mod: "Added by tools or mods",
  system: "System",
} as const;
export type Domain = keyof typeof DOMAINS;

/**
 * How a table behaves over time: history keeps growing, season is cleared or restarted with a new season,
 * snapshot is overwritten with the current state, reference never changes, session is filled only during one.
 */
export type TableScope = "history" | "season" | "snapshot" | "reference" | "session";
export const SCOPE_LABEL: Record<TableScope, string> = {
  history: "History, kept",
  season: "Current season only",
  snapshot: "State at the save date",
  reference: "Fixed reference",
  session: "Only during a session",
};

/** `type` is the type the save declares, which SQLite does not enforce. */
export type RegistryColumn = { type: string | null; meaning: string | null; unit: string | null; status: FieldStatus; ref: string | null; enum: string | null };
export type RegistryTable = {
  domain: Domain;
  summary: string;
  grain: string;
  status: FieldStatus;
  scope: TableScope;
  /** Can hold text the player typed, such as a name. */
  personal?: boolean;
  note?: string;
  columns: Record<string, RegistryColumn>;
};
export type Registry = Record<string, RegistryTable>;
