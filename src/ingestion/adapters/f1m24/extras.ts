/**
 * F1 Manager 24: extended data beyond results (ratings, contracts, staff, career records, practice,
 * pit stops, finances, facilities, car part designs).
 *
 * STATUS: read from one real save (game build 1.11.0, inspected 2026-12-17). Findings:
 * - Staff_PerformanceStats holds (StaffID, StatID, Val, Max); StatID names come from
 *   Staff_Enum_PerformanceStatTypes. Drivers have stats 2–10 (Cornering … Accuracy); other staff types
 *   have their own subsets.
 * - Staff_Contracts.ContractType 0 = Current (Staff_Enum_ContractType). PosInTeam 1/2 are the race
 *   seats and 3 the reserve driver; other values are stored as they are.
 * - A pit stop's stationary time is the sum of its stage durations in Races_PitStopTimings: for the
 *   save's first race this sum equals Races_PitStopResults.FastestPitStopTime for every awarded stop.
 * - Races_PitStopResults stores FLT_MAX (3.4e38) as the time of a driver without a pit stop; it is
 *   imported as "no time".
 * - Finance_Transactions covers every day since 2024-01-01 for all F1 teams; Finance_TeamBalance is
 *   the balance at Player_State.Day.
 * - Every lookup checks that its table and columns exist; a missing table only adds a warning.
 */
import type { Database } from "sql.js";
import { PIT_STOP_STAGES, type CanonicalExtras, type CanonicalRace } from "../../canonical";
import { queryAll, type TableInfo } from "../../sqlite";
import { gameDayToIso, resolveLocKey } from "./mapping";

type Extras = CanonicalExtras;
type RaceExtras = Pick<CanonicalRace, "practice" | "pitStops" | "pitStopAwards">;

export type ExtrasContext = {
  db: Database;
  tables: TableInfo[];
  /** F1 teams that are part of the dataset. */
  teamRefs: Set<string>;
  /** Drivers already in the dataset; contracted drivers are added to it. */
  driverRefs: Set<string>;
  /** Race ids (as strings) imported, i.e. career races with results. */
  raceRefs: Set<string>;
  country: (id: unknown) => string | null;
  playerTeamRef: string | null;
  warnings: string[];
};

const STAFF_ROLE_BY_TYPE: Record<number, "technical_chief" | "race_engineer" | "head_of_aerodynamics" | "sporting_director"> = {
  1: "technical_chief",
  2: "race_engineer",
  3: "head_of_aerodynamics",
  4: "sporting_director",
};
/** Staff_Enum_PitStopStage order, mapped to stable keys. */
const STAGE_BY_ID = PIT_STOP_STAGES;

const n = (v: unknown): number | null => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
const int = (v: unknown): number | null => {
  const x = n(v);
  return x == null ? null : Math.round(x);
};
export const snake = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .toLowerCase()
    .replace(/^_+|_+$/g, "");

function has(tables: TableInfo[], name: string, columns: string[]) {
  const t = tables.find((x) => x.name === name);
  return !!t && columns.every((c) => t.columns.includes(c));
}

export function extractExtras(ctx: ExtrasContext): { extras: Extras; byRace: Map<string, RaceExtras>; staffNames: Map<string, Record<string, unknown>> } {
  const { db, tables, teamRefs, driverRefs, raceRefs, warnings } = ctx;
  const missing: string[] = [];
  const need = (name: string, columns: string[]) => {
    const ok = has(tables, name, columns);
    if (!ok) missing.push(name);
    return ok;
  };
  const extras: Extras = { driverProfiles: [], staff: [], contracts: [], careerRecords: [], teamFinances: [], transactions: [], facilities: [], partDesigns: [] };
  const byRace = new Map<string, RaceExtras>();
  const raceBucket = (race: string) => byRace.get(race) ?? byRace.set(race, { practice: [], pitStops: [], pitStopAwards: [] }).get(race)!;

  // As-of date and player team ----------------------------------------------------------------
  if (need("Player_State", ["Day"])) extras.asOfDate = gameDayToIso(queryAll(db, `SELECT Day AS day FROM Player_State LIMIT 1`)[0]?.day);
  if (ctx.playerTeamRef && teamRefs.has(ctx.playerTeamRef)) extras.playerTeamRef = ctx.playerTeamRef;

  // Staff types, names and stat names -----------------------------------------------------------
  const staffType = new Map<string, number>();
  if (need("Staff_GameData", ["StaffID", "StaffType"])) for (const r of queryAll(db, `SELECT StaffID AS id, StaffType AS type FROM Staff_GameData`)) staffType.set(String(r.id), Number(r.type));
  const gameData = new Map(has(tables, "Staff_GameData", ["StaffID", "RetirementAge", "Retired"]) ? queryAll(db, `SELECT StaffID AS id, RetirementAge AS ra, Retired AS retired FROM Staff_GameData`).map((r) => [String(r.id), r]) : []);
  const statName = new Map<number, string>();
  if (need("Staff_Enum_PerformanceStatTypes", ["Value", "Name"])) for (const r of queryAll(db, `SELECT Value AS v, Name AS name FROM Staff_Enum_PerformanceStatTypes`)) statName.set(Number(r.v), snake(String(r.name)));
  const statsByStaff = new Map<string, { key: string; value: number; max: number | null }[]>();
  if (need("Staff_PerformanceStats", ["StaffID", "StatID", "Val"])) {
    for (const r of queryAll(db, `SELECT StaffID AS id, StatID AS stat, Val AS val${has(tables, "Staff_PerformanceStats", ["Max"]) ? ", Max AS max" : ""} FROM Staff_PerformanceStats`)) {
      const key = statName.get(Number(r.stat));
      const value = n(r.val);
      if (!key || value == null || value < 0 || value > 1000) continue;
      const list = statsByStaff.get(String(r.id)) ?? statsByStaff.set(String(r.id), []).get(String(r.id))!;
      list.push({ key, value: Math.round(value), max: int(r.max) });
    }
  }
  const staffNames = new Map(
    has(tables, "Staff_BasicData", ["StaffID", "FirstName", "LastName"])
      ? queryAll(db, `SELECT StaffID AS id, FirstName AS first, LastName AS last, CountryID AS country, DOB_ISO AS dob FROM Staff_BasicData`).map((r) => [String(r.id), r])
      : [],
  );

  // Contracts (current only, F1 teams of the dataset) -------------------------------------------
  if (need("Staff_Contracts", ["StaffID", "ContractType", "TeamID", "PosInTeam"])) {
    const rows = queryAll(db, `SELECT * FROM Staff_Contracts WHERE ContractType = 0`);
    const staffSeen = new Set<string>();
    for (const r of rows) {
      const teamRef = String(r.TeamID);
      const person = String(r.StaffID);
      if (!teamRefs.has(teamRef)) continue;
      const type = staffType.get(person);
      const base = {
        teamRef,
        positionInTeam: int(r.PosInTeam) ?? 0,
        startDate: gameDayToIso(r.StartDay),
        endSeason: int(r.EndSeason),
        salary: int(r.Salary),
        startingBonus: int(r.StartingBonus),
        raceBonus: int(r.RaceBonus),
        raceBonusTargetPosition: int(r.RaceBonusTargetPos) || null,
      };
      if (type === 0) {
        driverRefs.add(person);
        extras.contracts.push({ ...base, driverRef: person });
      } else if (type != null && STAFF_ROLE_BY_TYPE[type] && staffNames.has(person) && !staffSeen.has(person)) {
        staffSeen.add(person);
        const s = staffNames.get(person)!;
        extras.staff.push({
          ref: person,
          role: STAFF_ROLE_BY_TYPE[type],
          firstName: resolveLocKey(s.first).text,
          lastName: resolveLocKey(s.last).text || `Staff ${person}`,
          nationality: ctx.country(s.country),
          dateOfBirth: isoDate(s.dob),
          attributes: statsByStaff.get(person) ?? [],
        });
        extras.contracts.push({ ...base, staffRef: person });
      }
    }
  }

  // Driver profiles (for every driver in the dataset, including contracted reserves) -------------
  const driverData = new Map(
    has(tables, "Staff_DriverData", ["StaffID"]) ? queryAll(db, `SELECT * FROM Staff_DriverData`).map((r) => [String(r.StaffID), r]) : [],
  );
  for (const ref of driverRefs) {
    const d = driverData.get(ref);
    const g = gameData.get(ref);
    const attributes = statsByStaff.get(ref) ?? [];
    if (!d && !g && !attributes.length) continue;
    const pct = (v: unknown) => {
      const x = int(v);
      return x != null && x >= 0 && x <= 100 ? x : null;
    };
    const ra = int(g?.ra);
    extras.driverProfiles.push({
      driverRef: ref,
      marketability: pct(d?.Marketability),
      aggression: pct(d?.Aggression),
      improvability: pct(d?.Improvability),
      retirementAge: ra != null && ra >= 15 && ra <= 80 ? ra : null,
      retired: g?.retired == null ? null : Number(g.retired) === 1,
      superLicence: d?.HasSuperLicense == null ? null : Number(d.HasSuperLicense) === 1,
      attributes,
    });
  }

  // Career records ---------------------------------------------------------------------------------
  const recordFrom = (r: Record<string, unknown>) => {
    const starts = int(r.TotalStarts) ?? 0;
    const cap = (v: unknown) => Math.min(int(v) ?? 0, starts);
    const pos = (v: unknown) => {
      const x = int(v);
      return x != null && x > 0 && x <= 100 ? x : null;
    };
    const year = (v: unknown) => {
      const x = int(v);
      return x != null && x >= 1950 && x <= 2100 ? x : null;
    };
    return {
      starts,
      finishes: int(r.TotalFinishes),
      wins: cap(r.TotalWins),
      podiums: cap(r.TotalPodiums),
      poles: int(r.TotalPoles),
      points: Math.max(0, n(r.TotalPointsScored) ?? 0),
      pointsFinishes: int(r.TotalPointsScoringFinishes),
      fastestLaps: int(r.TotalFastestLaps),
      sprintWins: int(r.TotalSprintWins),
      championships: int(r.TotalChampionshipWins),
      bestChampionshipPosition: pos(r.BestChampionPlace),
      bestFinish: pos(r.BestFinish),
      firstRaceYear: year(r.FirstRace),
      firstWinYear: year(r.FirstWin),
    };
  };
  if (need("Staff_Driver_RaceRecordBeforeGameStart", ["StaffID", "Formula", "TotalStarts", "TotalWins", "TotalPodiums", "TotalPointsScored"])) {
    for (const r of queryAll(db, `SELECT * FROM Staff_Driver_RaceRecordBeforeGameStart`)) {
      const ref = String(r.StaffID);
      const series = int(r.Formula);
      if (!driverRefs.has(ref) || series == null || series < 1 || series > 3) continue;
      extras.careerRecords.push({ driverRef: ref, scope: "before_game", series, ...recordFrom(r) });
    }
  }
  if (need("Staff_Driver_RaceRecordPerSeason", ["StaffID", "SeasonID", "TotalStarts", "TotalWins", "TotalPodiums", "TotalPointsScored"])) {
    // This table has no series column: a season record is F1 when its team is an F1 team.
    for (const r of queryAll(db, `SELECT * FROM Staff_Driver_RaceRecordPerSeason`)) {
      const ref = String(r.StaffID);
      const teamRef = r.TeamID != null ? String(r.TeamID) : null;
      if (!driverRefs.has(ref) || !teamRef || !teamRefs.has(teamRef)) continue;
      const season = int(r.SeasonID);
      if (season == null || season < 1950 || season > 2100) continue;
      extras.careerRecords.push({ driverRef: ref, scope: "season", series: 1, season, teamRef, ...recordFrom(r) });
    }
  }

  // Practice -------------------------------------------------------------------------------------------
  if (need("Races_PracticeResults", ["RaceID", "PracticeSession", "DriverID", "TeamID", "BestLapTime"])) {
    const formula = has(tables, "Races_PracticeResults", ["RaceFormula"]) ? " WHERE RaceFormula = 1" : "";
    for (const r of queryAll(db, `SELECT * FROM Races_PracticeResults${formula}`)) {
      const race = String(r.RaceID);
      const driverRef = String(r.DriverID);
      const teamRef = String(r.TeamID);
      const session = int(r.PracticeSession);
      if (!raceRefs.has(race) || !teamRefs.has(teamRef) || session == null || session < 1 || session > 3) continue;
      driverRefs.add(driverRef);
      const lap = n(r.BestLapTime);
      raceBucket(race).practice.push({
        session,
        driverRef,
        teamRef,
        bestLapMs: lap != null && lap > 0 ? Math.round(lap * 1000) : null,
        laps: int(r.LapCount),
        timeOnTrackS: n(r.TimeOnTrack) != null ? Math.round(n(r.TimeOnTrack)! * 10) / 10 : null,
      });
    }
  }

  // Pit stops ------------------------------------------------------------------------------------------
  if (need("Races_PitStopTimings", ["RaceID", "TeamID", "DriverID", "PitStopID", "PitStopStage", "Duration"])) {
    const stops = new Map<string, { race: string; driverRef: string; teamRef: string; stop: number; lap: number | null; delay: number; stages: Map<number, number> }>();
    for (const r of queryAll(db, `SELECT * FROM Races_PitStopTimings`)) {
      const race = String(r.RaceID);
      const teamRef = String(r.TeamID);
      const stop = int(r.PitStopID);
      const stage = int(r.PitStopStage);
      const dur = n(r.Duration);
      if (!raceRefs.has(race) || !teamRefs.has(teamRef) || stop == null || stop < 1 || stage == null || dur == null || dur < 0) continue;
      const key = `${race}|${r.DriverID}|${stop}`;
      const s = stops.get(key) ?? stops.set(key, { race, driverRef: String(r.DriverID), teamRef, stop, lap: int(r.Lap), delay: 0, stages: new Map() }).get(key)!;
      s.stages.set(stage, (s.stages.get(stage) ?? 0) + dur);
      s.delay = Math.max(s.delay, n(r.IncidentDelay) ?? 0);
    }
    for (const s of stops.values()) {
      driverRefs.add(s.driverRef);
      const total = [...s.stages.values()].reduce((a, b) => a + b, 0);
      raceBucket(s.race).pitStops.push({
        driverRef: s.driverRef,
        teamRef: s.teamRef,
        stop: s.stop,
        lap: s.lap,
        durationMs: Math.round(total * 1000),
        incidentDelayMs: Math.round(s.delay * 1000),
        stages: [...s.stages.entries()].filter(([id]) => STAGE_BY_ID[id]).map(([id, d]) => ({ stage: STAGE_BY_ID[id], durationMs: Math.round(d * 1000) })),
      });
    }
  }
  if (need("Races_PitStopResults", ["RaceID", "TeamID", "FinishPosition", "FastestPitStopTime", "Points"])) {
    for (const r of queryAll(db, `SELECT * FROM Races_PitStopResults`)) {
      const race = String(r.RaceID);
      const teamRef = String(r.TeamID);
      const pos = int(r.FinishPosition);
      if (!raceRefs.has(race) || !teamRefs.has(teamRef) || pos == null || pos < 1) continue;
      const t = n(r.FastestPitStopTime);
      const driverRef = r.DriverID != null && driverRefs.has(String(r.DriverID)) ? String(r.DriverID) : null;
      raceBucket(race).pitStopAwards.push({ teamRef, driverRef, position: pos, timeMs: t != null && t > 0 && t < 600 ? Math.round(t * 1000) : null, points: Math.max(0, n(r.Points) ?? 0) });
    }
  }

  // Finances ---------------------------------------------------------------------------------------------
  if (need("Finance_TeamBalance", ["TeamID", "Balance"])) {
    for (const r of queryAll(db, `SELECT TeamID AS team, Balance AS balance FROM Finance_TeamBalance`)) {
      const b = int(r.balance);
      if (teamRefs.has(String(r.team)) && b != null) extras.teamFinances.push({ teamRef: String(r.team), balance: b });
    }
  }
  if (need("Finance_Transactions", ["TeamID", "Day", "Value", "TransactionType"])) {
    const typeName = new Map<number, string>();
    if (has(tables, "Finance_Enum_TransactionType", ["TransactionType", "Name"])) for (const r of queryAll(db, `SELECT TransactionType AS v, Name AS name FROM Finance_Enum_TransactionType`)) typeName.set(Number(r.v), snake(String(r.name)));
    for (const r of queryAll(db, `SELECT * FROM Finance_Transactions`)) {
      const teamRef = String(r.TeamID);
      const date = gameDayToIso(r.Day);
      const amount = int(r.Value);
      if (!teamRefs.has(teamRef) || !date || amount == null) continue;
      const t = int(r.TransactionType);
      extras.transactions.push({ teamRef, date, amount, category: (t != null && typeName.get(t)) || `type_${t ?? "unknown"}`, affectsCostCap: r.AffectsCostCap == null ? null : Number(r.AffectsCostCap) === 1 });
    }
  }

  // Facilities --------------------------------------------------------------------------------------------
  if (need("Buildings_HQ", ["BuildingID", "TeamID"]) && need("Buildings", ["BuildingID", "Type", "UpgradeLevel"]) && need("Building_Enum_Types", ["Type", "Name"])) {
    const rows = queryAll(
      db,
      `SELECT h.TeamID AS team, t.Name AS facility, b.UpgradeLevel AS level, h.DegradationValue AS cond FROM Buildings_HQ h JOIN Buildings b ON b.BuildingID = h.BuildingID JOIN Building_Enum_Types t ON t.Type = b.Type`,
    );
    const seen = new Set<string>();
    for (const r of rows) {
      const teamRef = String(r.team);
      const facility = String(r.facility ?? "").trim();
      const level = int(r.level);
      const key = `${teamRef}|${facility}`;
      if (!teamRefs.has(teamRef) || !facility || level == null || level < 0 || level > 20 || seen.has(key)) continue;
      seen.add(key);
      const c = n(r.cond);
      extras.facilities.push({ teamRef, facility, level, condition: c != null && c >= 0 && c <= 1 ? Math.round(c * 1000) / 1000 : null });
    }
  }

  // Car part designs -------------------------------------------------------------------------------------
  if (need("Parts_Designs", ["DesignID", "PartType", "TeamID", "DesignNumber"]) && need("Parts_Enum_Type", ["Value", "Name"])) {
    const partName = new Map(queryAll(db, `SELECT Value AS v, Name AS name FROM Parts_Enum_Type`).map((r) => [Number(r.v), snake(String(r.name))]));
    const statKey = new Map(has(tables, "Parts_Enum_Stats", ["Value", "Name"]) ? queryAll(db, `SELECT Value AS v, Name AS name FROM Parts_Enum_Stats`).map((r) => [Number(r.v), snake(String(r.name))]) : []);
    const fitted = new Map<string, number>();
    if (has(tables, "Parts_CarLoadout", ["DesignID"])) for (const r of queryAll(db, `SELECT DesignID AS d, COUNT(*) AS c FROM Parts_CarLoadout GROUP BY DesignID`)) fitted.set(String(r.d), Number(r.c));
    const stats = new Map<string, { stat: string; value: number; unitValue: number | null }[]>();
    if (has(tables, "Parts_Designs_StatValues", ["DesignID", "PartStat", "Value"])) {
      for (const r of queryAll(db, `SELECT DesignID AS d, PartStat AS s, Value AS v, UnitValue AS u FROM Parts_Designs_StatValues`)) {
        const stat = statKey.get(Number(r.s));
        const v = n(r.v);
        if (!stat || stat.startsWith("deprecated") || v == null) continue;
        (stats.get(String(r.d)) ?? stats.set(String(r.d), []).get(String(r.d))!).push({ stat, value: v, unitValue: n(r.u) });
      }
    }
    for (const r of queryAll(db, `SELECT * FROM Parts_Designs`)) {
      const teamRef = String(r.TeamID);
      const partType = partName.get(Number(r.PartType));
      const number = int(r.DesignNumber);
      if (!teamRefs.has(teamRef) || !partType || number == null || number < 0) continue;
      const day = (v: unknown) => (int(v) != null && int(v)! > 0 ? gameDayToIso(v) : null);
      extras.partDesigns.push({
        ref: String(r.DesignID),
        teamRef,
        partType,
        designNumber: number,
        createdDate: day(r.DayCreated),
        completedDate: day(r.DayCompleted),
        designCost: int(r.DesignCost),
        buildCost: int(r.BuildCost),
        fitted: Math.min(fitted.get(String(r.DesignID)) ?? 0, 10),
        stats: stats.get(String(r.DesignID)) ?? [],
      });
    }
  }

  if (missing.length) warnings.push(`Extended data not available in this save (tables missing or different): ${[...new Set(missing)].join(", ")}.`);
  return { extras, byRace, staffNames };
}

function isoDate(v: unknown): string | null {
  const m = typeof v === "string" ? /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v.trim()) : null;
  if (!m) return null;
  const iso = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}
