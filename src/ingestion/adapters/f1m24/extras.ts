/**
 * F1 Manager 24: extended data beyond results (ratings, contracts, staff, career records, practice,
 * pit stops, finances, facilities, car part designs).
 *
 * STATUS: read from two real careers (game build 1.11.0, inspected 2026-12-17 and 2026-12-22). Findings:
 * - Staff_PerformanceStats holds (StaffID, StatID, Val, Max); StatID names come from
 *   Staff_Enum_PerformanceStatTypes. Drivers have stats 2–10 (Cornering … Accuracy); other staff types
 *   have their own subsets.
 * - Staff_Contracts.ContractType 0 = Current (Staff_Enum_ContractType). PosInTeam 1/2 are the race
 *   seats and 3 the reserve driver; other values are stored as they are.
 * - A pit stop's stationary time is the sum of its stage durations in Races_PitStopTimings: for the
 *   save's first race this sum equals Races_PitStopResults.FastestPitStopTime for every awarded stop.
 * - Races_PitStopResults stores FLT_MAX (3.4e38) as the time of a driver without a pit stop; it is
 *   imported as "no time".
 *   A stage's Duration already contains its IncidentDelay.
 * - Finance_Transactions covers the current calendar year only, for all F1 teams. It does not add up to the
 *   balance: positive EnginePurchase rows are cost cap credits, not cash, and some income of AI teams is not
 *   booked. Finance_TeamBudget does: opening balance + income - spending equals Finance_TeamBalance.
 * - Qualifying, practice, pit stop stages, part designs and transactions are cleared at the turn of the year.
 * - Every lookup checks that its table and columns exist; a missing table is reported, not fatal.
 */
import type { Database } from "sql.js";
import { PIT_STOP_STAGES, type CanonicalExtras, type CanonicalRace } from "../../canonical";
import { queryAll, type TableInfo } from "../../sqlite";
import { birthDate, gameDayToIso, resolvePersonName } from "./mapping";

type Extras = CanonicalExtras;
type RaceExtras = Pick<CanonicalRace, "practice" | "pitStops" | "pitStopAwards" | "powertrain">;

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
  /** Track id -> race id of the current season's completed races. */
  raceByTrack: Map<string, string>;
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

export function extractExtras(ctx: ExtrasContext): { extras: Extras; byRace: Map<string, RaceExtras>; missing: string[] } {
  const { db, tables, teamRefs, driverRefs, raceRefs } = ctx;
  const missing: string[] = [];
  const need = (name: string, columns: string[]) => {
    const ok = has(tables, name, columns);
    if (!ok) missing.push(name);
    return ok;
  };
  const extras: Extras = { driverProfiles: [], staff: [], contracts: [], careerRecords: [], teamFinances: [], transactions: [], facilities: [], partDesigns: [], budgets: [], objectives: [], carParts: [], expertise: [], pitCrews: [], facilityHistory: [] };
  const byRace = new Map<string, RaceExtras>();
  const raceBucket = (race: string) => byRace.get(race) ?? byRace.set(race, { practice: [], pitStops: [], pitStopAwards: [], powertrain: [] }).get(race)!;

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
      ? queryAll(db, `SELECT * FROM Staff_BasicData`).map((r) => [String(r.StaffID), r])
      : [],
  );
  const mentality = new Map(has(tables, "Staff_State", ["StaffID", "Mentality"]) ? queryAll(db, "SELECT StaffID AS id, Mentality AS m FROM Staff_State").map((r) => [String(r.id), r.m]) : []);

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
          firstName: resolvePersonName(s.FirstName).text,
          lastName: resolvePersonName(s.LastName).text || `Staff ${person}`,
          nationality: ctx.country(s.CountryID),
          dateOfBirth: birthDate(s.DOB, s.DOB_ISO),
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
      mentality: pct(mentality.get(ref)),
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
        tyreCode: lap != null && lap > 0 && int(r.BestLapTyre) != null && int(r.BestLapTyre)! >= 0 && int(r.BestLapTyre)! <= 20 ? int(r.BestLapTyre) : null,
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

  if (need("Finance_TeamBudget", ["TeamID", "SeasonID", "InitialBalance", "TotalIncome", "TotalSpending"])) {
    const category = new Map(has(tables, "Finance_Enum_BudgetCategory", ["Value", "Name"]) ? queryAll(db, "SELECT Value AS v, Name AS name FROM Finance_Enum_BudgetCategory").map((r) => [Number(r.v), snake(String(r.name))]) : []);
    const buckets = new Map<string, Record<string, [number, number]>>();
    if (has(tables, "Finance_TeamBudget_SpendingBuckets", ["TeamID", "SeasonID", "Category", "AllocatedAmount", "UsedAmount"])) {
      for (const r of queryAll(db, "SELECT TeamID AS team, SeasonID AS season, Category AS c, AllocatedAmount AS a, UsedAmount AS u FROM Finance_TeamBudget_SpendingBuckets")) {
        const name = category.get(Number(r.c));
        if (!name) continue;
        const k = `${r.team}|${r.season}`;
        (buckets.get(k) ?? buckets.set(k, {}).get(k)!)[name] = [int(r.a) ?? 0, int(r.u) ?? 0];
      }
    }
    for (const r of queryAll(db, "SELECT TeamID AS team, SeasonID AS season, InitialBalance AS o, TotalIncome AS i, TotalSpending AS s FROM Finance_TeamBudget")) {
      const season = int(r.season);
      if (!teamRefs.has(String(r.team)) || season == null || season < 1950 || season > 2100) continue;
      extras.budgets!.push({ teamRef: String(r.team), season, openingBalance: int(r.o) ?? 0, income: int(r.i) ?? 0, spending: int(r.s) ?? 0, categories: buckets.get(`${r.team}|${r.season}`) ?? {} });
    }
  }
  if (need("Board_SeasonObjectives", ["TeamID", "SeasonID", "TargetPos"])) {
    const OUTCOME = ["ongoing", "complete", "failed", "critically_failed"] as const;
    for (const r of queryAll(db, "SELECT * FROM Board_SeasonObjectives")) {
      const [season, target] = [int(r.SeasonID), int(r.TargetPos)];
      if (!teamRefs.has(String(r.TeamID)) || season == null || target == null || target < 1 || target > 30) continue;
      extras.objectives!.push({ teamRef: String(r.TeamID), season, targetPosition: target, outcome: OUTCOME[int(r.State) ?? -1] ?? null });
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

  if (has(tables, "Building_Enum_Types", ["Type", "Name"]) && has(tables, "Buildings", ["BuildingID", "UpgradeLevel"]) && need("Buildings_HQ_History", ["BuildingID", "Type", "TeamID", "DayConstructed"])) {
    const seen = new Set<string>();
    for (const r of queryAll(db, `SELECT h.TeamID AS team, t.Name AS facility, b.UpgradeLevel AS level, h.DayConstructed AS day FROM Buildings_HQ_History h JOIN Buildings b ON b.BuildingID = h.BuildingID JOIN Building_Enum_Types t ON t.Type = h.Type`)) {
      const date = gameDayToIso(r.day);
      const level = int(r.level);
      const facility = String(r.facility ?? "").trim();
      const k = `${r.team}|${facility}|${level}|${date}`;
      if (!teamRefs.has(String(r.team)) || !date || !facility || level == null || level < 0 || level > 20 || seen.has(k)) continue;
      seen.add(k);
      extras.facilityHistory!.push({ teamRef: String(r.team), facility, level, completedDate: date });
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
        progress: n(r.DesignWorkMax) ? Math.round(Math.min(1, Math.max(0, (n(r.DesignWork) ?? 0) / n(r.DesignWorkMax)!)) * 1000) / 1000 : null,
        stats: stats.get(String(r.DesignID)) ?? [],
      });
    }
  }

  // Parts fitted to the cars, power units used, design expertise ------------------------------------------
  const partName = new Map(has(tables, "Parts_Enum_Type", ["Value", "Name"]) ? queryAll(db, "SELECT Value AS v, Name AS name FROM Parts_Enum_Type").map((r) => [Number(r.v), snake(String(r.name))]) : []);
  if (need("Parts_CarLoadout", ["TeamID", "LoadoutID", "PartType", "DesignID", "ItemID"]) && need("Parts_Items", ["ItemID", "Condition"])) {
    const faults = has(tables, "Parts_Items_Faults", ["ItemID", "FaultSeverity"]);
    const designs = new Set(extras.partDesigns.map((d) => d.ref));
    const FAULT = { 1: "minor", 2: "major", 3: "total" } as const;
    const rows = queryAll(
      db,
      `SELECT l.TeamID AS team, l.LoadoutID AS car, l.PartType AS part, l.DesignID AS design, i.Condition AS cond${faults ? ", (SELECT MAX(f.FaultSeverity) FROM Parts_Items_Faults f WHERE f.ItemID = l.ItemID) AS fault" : ""} FROM Parts_CarLoadout l LEFT JOIN Parts_Items i ON i.ItemID = l.ItemID`,
    );
    const seen = new Set<string>();
    for (const r of rows) {
      const partType = partName.get(Number(r.part));
      const car = int(r.car);
      const k = `${r.team}|${car}|${partType}`;
      if (!teamRefs.has(String(r.team)) || !partType || (car !== 1 && car !== 2) || seen.has(k)) continue;
      seen.add(k);
      const c = n(r.cond);
      extras.carParts!.push({ teamRef: String(r.team), car, partType, designRef: designs.has(String(r.design)) ? String(r.design) : null, condition: c != null && c >= 0 && c <= 1 ? Math.round(c * 1000) / 1000 : null, fault: FAULT[int(r.fault) as keyof typeof FAULT] ?? null });
    }
  }
  if (need("Parts_PowertrainRaceHistoryData", ["TrackID", "TeamID", "AssociatedCar", "EnginePartsUsed", "ERSPartsUsed", "GearboxPartsUsed"])) {
    for (const r of queryAll(db, "SELECT * FROM Parts_PowertrainRaceHistoryData")) {
      const race = ctx.raceByTrack.get(String(r.TrackID));
      const car = int(r.AssociatedCar);
      if (!race || !teamRefs.has(String(r.TeamID)) || (car !== 1 && car !== 2)) continue;
      raceBucket(race).powertrain!.push({ teamRef: String(r.TeamID), car, engines: int(r.EnginePartsUsed) ?? 0, ers: int(r.ERSPartsUsed) ?? 0, gearboxes: int(r.GearboxPartsUsed) ?? 0 });
    }
  }
  if (need("Parts_TeamExpertise", ["TeamID", "PartType", "PartStat", "Expertise", "SeasonStartExpertise"]) && has(tables, "Parts_Enum_Stats", ["Value", "Name"])) {
    for (const r of queryAll(db, "SELECT e.TeamID AS team, e.PartType AS part, s.Name AS stat, e.Expertise AS v, e.SeasonStartExpertise AS o FROM Parts_TeamExpertise e JOIN Parts_Enum_Stats s ON s.Value = e.PartStat")) {
      const partType = partName.get(Number(r.part));
      const stat = snake(String(r.stat));
      const [v, o] = [n(r.v), n(r.o)];
      if (!teamRefs.has(String(r.team)) || !partType || stat.startsWith("deprecated") || v == null || o == null) continue;
      extras.expertise!.push({ teamRef: String(r.team), partType, stat, value: v, seasonStart: o });
    }
  }

  if (need("Staff_PitCrew_PerformanceStats", ["TeamID", "StatID", "Val"])) {
    const start = has(tables, "Staff_PitCrew_PerformanceStats", ["MonthStartVal"]);
    for (const r of queryAll(db, "SELECT * FROM Staff_PitCrew_PerformanceStats")) {
      const attribute = statName.get(Number(r.StatID));
      const [v, m] = [n(r.Val), start ? n(r.MonthStartVal) : null];
      if (!teamRefs.has(String(r.TeamID)) || !attribute || v == null || v < 0 || v > 1000) continue;
      extras.pitCrews!.push({ teamRef: String(r.TeamID), attribute, value: v, monthStart: m != null && m >= 0 && m <= 1000 ? m : null });
    }
  }

  return { extras, byRace, missing: [...new Set(missing)] };
}
