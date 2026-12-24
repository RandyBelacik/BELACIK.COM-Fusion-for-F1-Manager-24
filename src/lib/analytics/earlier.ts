/**
 * The seasons before the career, counted in on request.
 *
 * A save keeps them in three unequal ways: a record of each season with starts, wins, podiums, poles and points for people
 * who are still in the game; the final table of each season with places and points only; and one total from the first race
 * of a person up to the start of the career. So a sum can be complete in one column and not in another. What is not
 * complete is a lower limit and says why. The figures of the career itself are never changed.
 */
export const COUNTS = ["starts", "wins", "podiums", "poles", "fastestLaps", "points", "titles"] as const;
export type Count = (typeof COUNTS)[number];
export type Counts = Record<Count, number | null>;
export type EarlierSeason = Counts & {
  season: number; place: number | null; /** Counted from some of the races of that season. */ partial?: Count[];
  /** From the real results instead of the save. */ real?: true; /** Constructor of that season, by its real name. */ team?: string; /** Engine of a constructor in it. */ engine?: string; /** Before the first season the save holds one by one. */ old?: true;
};
/** What can be reached for the first time. */
export type Marked = "starts" | "wins" | "podiums" | "poles" | "points" | "titles";
/** The day of a first or last time before the career; only the year where nothing better is known. */
export type Moment = { year: number; date: string | null; race: string | null };
/** What the save holds of one person or constructor from before the career. */
export type Earlier = { seasons: EarlierSeason[]; /** Up to the start of the career, as the game counts it. */ total: (Partial<Counts> & { first?: number | null; firstWin?: number | null }) | null;
  /** Name in the real results, when these were found (`real.ts`), with the first and last times. */
  real?: string; firsts?: Partial<Record<Marked, Moment>>; lasts?: Partial<Record<Marked, Moment>>;
  /** Seasons right before the career about which nothing is known. */ gap?: number[];
};

/** Counts of the career itself. `part`: some of its seasons are not stored, so the count is a lower limit. */
export type CareerCounts = Counts & { part?: Count[] };
/** Poles added up from seasons of which some are unknown: a lower limit, and nothing at all when what is known comes to zero. */
export function polesOver(seasons: (number | null)[]): Pick<CareerCounts, "poles" | "part"> {
  const known = seasons.filter((v): v is number => v != null).reduce((a, v) => a + v, 0);
  const short = seasons.some((v) => v == null);
  return { poles: short && !known ? null : known, ...(short && known ? { part: ["poles"] } : {}) };
}

/** How far back a figure reaches: the career, the earlier seasons stored one by one, or everything. */
export type Span = "career" | "since" | "all";
export type Tally = {
  v: Counts;
  /** Counts that are a lower limit, with the reason. */
  least: Partial<Record<Count, string>>;
  /** Earlier seasons taken in. */
  seasons: number[];
  /** Best final place in an earlier season, with its years. */
  best: { place: number; seasons: number[] } | null;
};

export const NONE: Counts = { starts: null, wins: null, podiums: null, poles: null, fastestLaps: null, points: null, titles: null };
/** Nothing yet, for counts that begin at the start of the career. */
export const ZERO: Counts = { starts: 0, wins: 0, podiums: 0, poles: 0, fastestLaps: 0, points: 0, titles: 0 };
const tidy = (v: number) => Math.round(v * 100) / 100;
/** Null stays null: a season without a figure is unknown, not zero. */
const add = (l: (number | null | undefined)[]) => (l.some((v) => v != null) ? tidy(l.reduce<number>((a, v) => a + (v ?? 0), 0)) : null);

export type RecordRow = { season: number; partial?: Count[] } & Partial<Counts>;
export type TableRow = { season: number; place: number | null; points: number | null };

/**
 * One row for each season before the career. The season record of the game is taken first (two of one year, after a change
 * of constructor, are added up); the final table fills what it lacks and gives the place. A first place is a title.
 */
export function earlierSeasons(records: RecordRow[], tables: TableRow[], began: number): EarlierSeason[] {
  const years = [...new Set([...records, ...tables].map((r) => r.season))].filter((y) => y < began).sort((a, b) => a - b);
  return years.map((season) => {
    const own = records.filter((r) => r.season === season);
    const table = tables.find((r) => r.season === season);
    const of = (k: Count) => add(own.map((r) => r[k]));
    const partial = [...new Set(own.flatMap((r) => r.partial ?? []))];
    return {
      season, place: table?.place ?? null, ...(partial.length ? { partial } : {}),
      starts: of("starts"), wins: of("wins"), podiums: of("podiums"), poles: of("poles"), fastestLaps: of("fastestLaps"),
      points: of("points") ?? table?.points ?? null,
      titles: table?.place != null ? Number(table.place === 1) : of("titles"),
    };
  });
}

const years = (l: number[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`);

/** The figures of a career with those from before it, as far back as asked. */
export function reachBack(career: CareerCounts, before: Earlier | undefined, span: Span): Tally {
  const seasons = span === "career" ? [] : (before?.seasons ?? []).filter((s) => span === "all" || !s.old);
  const v = { ...NONE };
  const least: Tally["least"] = {};
  const placed = seasons.filter((s) => s.place != null);
  const top = placed.length ? Math.min(...placed.map((s) => s.place!)) : null;
  // Whoever began in the years that are stored season by season needs no total.
  const total = span === "all" && before?.total && !(before.total.first != null && seasons.length && before.total.first >= seasons[0].season) ? before.total : null;
  for (const k of COUNTS) {
    const known = add(seasons.map((s) => s[k]));
    const missing = seasons.filter((s) => s[k] == null || s.partial?.includes(k)).map((s) => s.season);
    const sum = total?.[k];
    // Which seasons the total takes in differs from person to person, so the larger of the two stands and stays a lower limit.
    const past = sum != null ? Math.max(sum, known ?? 0) : known;
    v[k] = add([career[k], past]);
    if (v[k] == null) continue;
    if (sum != null) least[k] = "The game's own total up to the career; it may leave out the last seasons before it";
    else if (missing.length) least[k] = `Not stored in full for ${years(missing)}`;
    else if (span !== "career" && before?.gap) least[k] = `Nothing is known about ${years(before.gap)}`;
    else if (career[k] == null || career.part?.includes(k)) least[k] = "Not stored for every race of the career";
  }
  return { v, least, seasons: seasons.map((s) => s.season), best: top == null ? null : { place: top, seasons: placed.filter((s) => s.place === top).map((s) => s.season) } };
}

/** A count as it is written: "at least 0" says nothing, so it is unknown. */
export const shownCount = (t: Tally, k: Count): number | null => (t.v[k] === 0 && t.least[k] ? null : t.v[k]);

/** What somebody had before the career: how often, whether that is the exact number, and when for the first and the last time. */
export type Prior = { n: number; exact: boolean; first: Moment | null; last: Moment | null };
/**
 * The state in which somebody entered the career. `kept`: the save keeps such records at all, so somebody without one had
 * done nothing yet. A season without points is a season without a win or a podium, also where only its table is stored.
 */
export function priorOf(before: Earlier | undefined, k: Marked, kept: boolean): Prior {
  if (!before) return { n: 0, exact: kept, first: null, last: null };
  const { v, least } = reachBack(ZERO, before, "all");
  const n = v[k] ?? 0;
  const nothing = (s: EarlierSeason) => s[k] === 0 || (s.points === 0 && k !== "starts" && k !== "poles") || (k === "titles" && s.place != null && s.place > 1);
  const at = (s: EarlierSeason | undefined): Moment | null => (s ? { year: s.season, date: null, race: null } : null);
  if (!n) return { n, exact: !before.gap && before.seasons.every(nothing) && (!before.total || before.total[k] === 0) && (before.seasons.length > 0 || before.total != null || before.real != null || kept), first: null, last: null };
  const said = k === "wins" ? before.total?.firstWin : k === "starts" ? before.total?.first : null;
  // The first season with one is the first only when no older one is unknown and no total reaches further back.
  const i = before.seasons.findIndex((s) => !nothing(s));
  const found = !before.total?.[k] && i >= 0 && before.seasons[i][k] ? at(before.seasons[i]) : null;
  const last = before.seasons.findLast((s) => !nothing(s));
  return { n, exact: !least[k], first: before.firsts?.[k] ?? (said ? { year: said, date: null, race: null } : found), last: before.lasts?.[k] ?? (!before.gap && last?.[k] ? at(last) : null) };
}

/**
 * Poles of a season whose qualifying is no longer in the save, from the season record of the game. It is used only when the
 * record counts as many starts as there are results: some records count more starts than races were held.
 */
export function polesFromRecord(starts: number, records: { starts: number | null; poles: number | null }[]): number | null {
  if (!records.length || records.some((r) => r.starts == null || r.poles == null)) return null;
  return records.reduce((a, r) => a + r.starts!, 0) === starts ? records.reduce((a, r) => a + r.poles!, 0) : null;
}
