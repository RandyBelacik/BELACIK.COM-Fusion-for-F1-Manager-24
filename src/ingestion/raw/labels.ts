/**
 * Readable names for ids in raw tables (a driver id, an enum value), looked up in the same save. Names go
 * through the same rules as the import, so the explorer and the application call things alike.
 */
import type { Database } from "sql.js";
import { GRAND_PRIX_BY_TRACK, resolveLocKey, resolvePersonName, splitCamel } from "../adapters/f1m24/mapping";
import { columnInfo, quoteIdent, tableNames } from "./profile";

type Cell = string | number | null;
const text = (v: unknown) => resolveLocKey(v).text;
const person = (v: unknown) => resolvePersonName(v).text;

/** Labels for the values of `table`'s key column, or null when the table has nothing readable. */
export function labelsFor(db: Database, table: string): Record<string, string> | null {
  const names = new Set(tableNames(db));
  if (!names.has(table)) return null;
  const has = (t: string, ...cols: string[]) => names.has(t) && cols.every((c) => columnInfo(db, t).some((x) => x.name === c));
  const read = (sql: string) => (db.exec(sql)[0]?.values ?? []) as Cell[][];
  const out: Record<string, string> = {};

  if (/^Staff_(BasicData|GameData|DriverData|CommonData)$/.test(table) && has("Staff_BasicData", "StaffID", "FirstName", "LastName")) {
    for (const [id, first, last] of read("SELECT StaffID, FirstName, LastName FROM Staff_BasicData")) out[String(id)] = `${person(first)} ${person(last)}`.trim();
    return out;
  }
  if (table === "Teams" && has("Teams", "TeamID", "TeamName")) {
    const loc = has("Teams", "TeamNameLocKey") ? "TeamNameLocKey" : "NULL";
    for (const [id, name, key] of read(`SELECT TeamID, TeamName, ${loc} FROM Teams`)) {
      const k = resolveLocKey(key);
      out[String(id)] = (k.text && !k.heuristic ? k.text : text(name)) || `Team ${id}`;
    }
    return out;
  }
  if (table === "Races_Tracks" && has("Races_Tracks", "TrackID", "Name")) {
    for (const [id, name] of read("SELECT TrackID, Name FROM Races_Tracks")) out[String(id)] = GRAND_PRIX_BY_TRACK[text(name)]?.circuit ?? splitCamel(text(name));
    return out;
  }
  if (table === "Races" && has("Races", "RaceID", "SeasonID", "TrackID") && has("Races_Tracks", "TrackID", "Name")) {
    for (const [id, season, track] of read("SELECT r.RaceID, r.SeasonID, t.Name FROM Races r LEFT JOIN Races_Tracks t ON t.TrackID = r.TrackID")) {
      out[String(id)] = `${GRAND_PRIX_BY_TRACK[text(track)]?.event ?? splitCamel(text(track))} ${season}`;
    }
    return out;
  }
  if (table === "Countries" && has("Countries", "CountryID", "EnumName")) {
    for (const [id, name] of read("SELECT CountryID, EnumName FROM Countries")) out[String(id)] = splitCamel(text(name));
    return out;
  }
  // Enum tables: one key column and a Name.
  const cols = columnInfo(db, table);
  const key = cols.find((c) => c.pk === 1)?.name;
  const label = cols.find((c) => c.name === "Name")?.name;
  if (!key || !label || !/_Enum_/.test(table)) return null;
  for (const [id, name] of read(`SELECT ${quoteIdent(key)}, ${quoteIdent(label)} FROM ${quoteIdent(table)}`)) if (name != null) out[String(id)] = splitCamel(text(name));
  return out;
}
