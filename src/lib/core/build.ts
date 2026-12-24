/**
 * The one place that says which things and which records a career has in the Core, and how its fields are called. The
 * server fills it with rows of the database (services/core.ts), the import page with the save it has just read
 * (from-dataset.ts), so both show the same thing. Values are passed on as they are stored; nothing is calculated here.
 */
import { ROLE_LABEL, seatLabel, SERIES_LABEL } from "@/components/extended/labels";
import type * as db from "@/db/schema";
import { driverName, humanize } from "@/lib/format";
import type { Cell, CoreGraph, CoreNode, Family, Field, Format, NodeKind, RecordSet } from "./types";

/** Rows as the database holds them, without the columns the Core does not read. */
type Row<T extends { $inferSelect: unknown }, Unread extends string = never> = Omit<T["$inferSelect"], "sourceId" | "sourceRef" | "createdAt" | Unread>;
export type GraphRows = {
  seasonRows: Row<typeof db.seasons, "lastImportId">[];
  raceRows: { r: Row<typeof db.races> }[];
  circuitRows: Row<typeof db.circuits>[];
  driverRows: Row<typeof db.drivers>[];
  teamRows: Row<typeof db.teams>[];
  staffRows: Row<typeof db.staffMembers>[];
  designRows: Row<typeof db.partDesigns>[];
  results: Row<typeof db.raceResults, "id">[];
  quali: Row<typeof db.qualifyingResults, "id">[];
  stages: Row<typeof db.qualifyingStages, "id">[];
  practice: Row<typeof db.practiceResults, "id">[];
  stops: Row<typeof db.pitStops, "id">[];
  stopStages: { s: Row<typeof db.pitStopStages, "id" | "pitStopId">; driverId: number; teamId: number; raceId: number; stop: number }[];
  awards: Row<typeof db.pitStopAwards, "id">[];
  units: Row<typeof db.powertrainUsage, "id">[];
  contractRows: Row<typeof db.contracts, "id">[];
  dAttrs: Row<typeof db.driverAttributes, "id">[];
  sAttrs: Row<typeof db.staffAttributes, "id">[];
  careerRows: Row<typeof db.driverCareerRecords, "id">[];
  txns: Row<typeof db.financeTransactions, "id">[];
  facilityRows: Row<typeof db.teamFacilities, "id">[];
  facilityDates: Row<typeof db.facilityHistory, "id">[];
  dStats: { s: Row<typeof db.partDesignStats, "id"> }[];
  parts: Row<typeof db.carParts, "id">[];
  budgets: Row<typeof db.teamBudgets, "id" | "categories">[];
  objectives: Row<typeof db.teamObjectives, "id">[];
  expertise: Row<typeof db.teamExpertise, "id">[];
  crew: Row<typeof db.pitCrewAttributes, "id">[];
  pastTables: Row<typeof db.pastStandings, "id">[];
  pastResults: { race: Pick<typeof db.pastRaces.$inferSelect, "season" | "name" | "raceDate" | "circuitId">; r: Row<typeof db.pastResults, "id" | "raceId"> }[];
  pastTotals: Row<typeof db.pastTeamTotals>[];
  dStates: { s: Row<typeof db.driverSnapshotStates, "id" | "snapshotId" | "attributes">; date: string }[];
  tStates: { s: Row<typeof db.teamSnapshotStates, "id" | "snapshotId" | "facilities">; date: string }[];
};

export const field = (k: string, label: string, format: Format = "int"): Field => ({ k, label, f: format });

const f = field;

export function buildGraph(career: Omit<CoreGraph["career"], "playerTeam"> & { playerTeamId: number | null }, rows: GraphRows): CoreGraph {
  const { seasonRows, raceRows, circuitRows, driverRows, teamRows, staffRows, designRows, results, quali, stages, practice, stops, stopStages, awards, units, contractRows, dAttrs, sAttrs, careerRows, txns, facilityRows, facilityDates, dStats, parts, budgets, objectives, expertise, crew, dStates, tStates, pastTotals } = rows;
  // A later save can list a season of the career as history, once the game has dropped its results.
  const began = Math.min(...raceRows.flatMap(({ r }) => (r.completed ? [seasonRows.find((s) => s.id === r.seasonId)?.year ?? Infinity] : [])));
  const pastTables = rows.pastTables.filter((x) => x.season < began);
  const pastResults = rows.pastResults.filter((x) => x.race.season < began);
  const nodes: CoreNode[] = [];
  const index = new Map<string, number>();
  const add = (n: CoreNode) => {
    index.set(`${n.k}:${n.id}`, nodes.length);
    nodes.push(n);
  };
  const at = (k: NodeKind, id: number | string | null) => (id == null ? -1 : (index.get(`${k}:${id}`) ?? -1));
  const up = (...i: number[]) => i.filter((x) => x >= 0);

  for (const s of seasonRows)
    add({ k: "season", id: s.id, n: `${s.year} season`, a: [String(s.year)], href: `/seasons/${s.id}`, facts: [["Status", humanize(s.status), "text"], ["Board confidence", s.boardConfidence, "int"], ["Cost cap", s.rules?.spendingCap ?? null, "money"], ["Engines allowed a car", s.rules?.engineLimit ?? null, "int"], ["ERS units allowed a car", s.rules?.ersLimit ?? null, "int"], ["Gearboxes allowed a car", s.rules?.gearboxLimit ?? null, "int"]] });
  for (const c of circuitRows)
    add({ k: "circuit", id: c.id, n: c.name, a: c.country ? [c.country] : [], d: c.country, facts: [["Type", c.layout && humanize(c.layout), "text"], ["Race laps", c.raceLaps, "int"], ["Length in km", c.lengthKm, "num"], ["Lap record", c.lapRecordMs, "lap"], ["Record set in", c.lapRecordYear, "code"], ["First grand prix", c.firstRaceYear, "code"]] });
  for (const t of teamRows) add({ k: "team", id: t.id, n: t.name, c: t.color, d: t.nationality, href: `/teams/${t.id}` });
  for (const d of driverRows)
    add({ k: "driver", id: d.id, n: driverName(d), a: [d.lastName, d.abbreviation ?? ""].filter(Boolean), d: d.nationality, href: `/drivers/${d.id}`, facts: [["Born", d.dateOfBirth, "date"], ["Number", d.racingNumber, "code"]] });
  for (const s of staffRows)
    add({ k: "staff", id: s.id, n: driverName(s), a: [s.lastName], d: ROLE_LABEL[s.role] ?? humanize(s.role), facts: [["Nationality", s.nationality, "text"], ["Born", s.dateOfBirth, "date"]] });
  const year = new Map(seasonRows.map((s) => [s.id, s.year]));
  for (const { r } of raceRows)
    add({
      k: "race", id: r.id, n: `${year.get(r.seasonId)} ${r.name}`, a: [r.name, r.country ?? ""].filter(Boolean), d: `Round ${r.round}`, t: r.raceDate, href: `/races/${r.id}`,
      up: up(at("season", r.seasonId), at("circuit", r.circuitId)),
      facts: [["Date", r.raceDate, "date"], ["Completed", r.completed, "bool"], ["Sprint weekend", r.hasSprint, "bool"], ["Air in the race, °C", r.raceTempC, "num"], ["Rain in the race", r.raceRain, "bool"], ["Rain in qualifying", r.qualifyingRain, "bool"], ["Safety cars", r.safetyCars, "int"], ["Virtual safety cars", r.virtualSafetyCars, "int"]],
    });
  const teamName = new Map(teamRows.map((t) => [t.id, t.name]));
  for (const d of designRows)
    add({
      k: "design", id: d.id, n: `${humanize(d.partType)} ${d.designNumber}`, a: [humanize(d.partType)], d: teamName.get(d.teamId) ?? null, t: d.completedDate ?? d.createdDate, href: `/teams/${d.teamId}?tab=car`,
      up: up(at("team", d.teamId)),
      facts: [["Started", d.createdDate, "date"], ["Finished", d.completedDate, "date"], ["Design cost", d.designCost, "money"], ["Build cost", d.buildCost, "money"], ["Cars it is fitted to", d.fitted, "int"], ["Work done", d.progress, "share"], ["Season", d.season, "code"]],
    });

  // Before the career: its seasons, and the people of that time who are not in the career.
  const champion = (y: number, of: string) => pastTables.find((x) => x.season === y && x.championship === of && x.position === 1)?.name ?? null;
  for (const y of [...new Set([...pastTables.map((x) => x.season), ...pastResults.map((x) => x.race.season)])].sort((a, b) => a - b))
    add({ k: "past", id: y, n: `${y}, before the career`, a: [String(y), `${y} season`], href: `/before?year=${y}`, facts: [["Champion", champion(y, "driver"), "text"], ["Constructors' champion", champion(y, "constructor"), "text"]] });
  const known = new Set(driverRows.map((d) => d.id));
  const former = (x: { driverId: number | null; name: string }) => (x.driverId != null && known.has(x.driverId) ? -1 : at("former", x.name));
  for (const name of [...new Set([...pastTables.filter((x) => x.championship === "driver"), ...pastResults.map((x) => x.r)].filter((x) => x.driverId == null || !known.has(x.driverId)).map((x) => x.name))])
    add({ k: "former", id: name, n: name, a: [name.split(" ").at(-1)!], d: "Raced before the career only", href: "/before" });

  const sets: RecordSet[] = [];
  const set = <T,>(id: string, label: string, family: Family, links: NodeKind[], fields: Field[], rows: T[], row: (r: T) => Cell[]) => {
    if (rows.length) sets.push({ id, label, family, links, fields, rows: rows.map(row) });
  };
  const D = (id: number | null) => at("driver", id);
  const T = (id: number | null) => at("team", id);
  const R = (id: number | null) => at("race", id);

  const DTR: NodeKind[] = ["driver", "team", "race"];
  set("results", "Race results", "track", DTR,
    [f("session", "Session", "text"), f("position", "Finished"), f("grid", "Grid"), f("status", "Status", "text"), f("points", "Points", "points"), f("laps", "Laps"), f("fastest", "Fastest lap", "bool"), f("time", "Elapsed", "time"), f("best", "Best lap", "lap"), f("overtakes", "Overtakes"), f("overtaken", "Overtakes lost"), f("defended", "Defences won"), f("beaten", "Defences lost"), f("verdict", "Game verdict, 0 to 3"), f("target", "Sponsor target"), f("met", "Target met", "bool")],
    results, (r) => [D(r.driverId), T(r.teamId), R(r.raceId), r.session, r.finishPosition, r.gridPosition, r.status, r.points, r.lapsCompleted, r.fastestLap, r.totalTimeMs, r.bestLapMs, r.overtakesWon, r.overtakesLost, r.defencesWon, r.defencesLost, r.performance, r.targetPosition, r.targetMet]);
  set("qualifying", "Qualifying", "track", DTR, [f("position", "Position"), f("lap", "Best lap", "lap")], quali, (q) => [D(q.driverId), T(q.teamId), R(q.raceId), q.position, q.bestLapMs]);
  set("stages", "Qualifying stages", "track", DTR, [f("stage", "Stage", "text"), f("position", "Position"), f("lap", "Lap", "lap"), f("laps", "Laps driven")], stages, (q) => [D(q.driverId), T(q.teamId), R(q.raceId), `${q.shootout ? "SQ" : "Q"}${q.stage}`, q.position, q.lapMs, q.laps]);
  set("practice", "Practice", "track", DTR, [f("session", "Session"), f("lap", "Best lap", "lap"), f("laps", "Laps"), f("seconds", "Seconds on track", "num"), f("tyre", "Tyre code", "code")], practice, (p) => [D(p.driverId), T(p.teamId), R(p.raceId), p.session, p.bestLapMs, p.laps, p.timeOnTrackS, p.tyreCode]);
  set("stops", "Pit stops", "track", DTR, [f("stop", "Stop"), f("lap", "In lap"), f("duration", "Stationary", "sec"), f("delay", "Lost to an incident", "sec")], stops, (p) => [D(p.driverId), T(p.teamId), R(p.raceId), p.stop, p.lap, p.durationMs, p.incidentDelayMs]);
  set("stopstages", "Pit stop stages", "track", DTR, [f("stop", "Stop"), f("stage", "Stage", "text"), f("duration", "Time", "sec")], stopStages, (p) => [D(p.driverId), T(p.teamId), R(p.raceId), p.stop, humanize(p.s.stage), p.s.durationMs]);
  set("awards", "Fastest-stop awards", "track", DTR, [f("position", "Place"), f("time", "Time", "sec"), f("points", "Points", "points")], awards, (a) => [D(a.driverId), T(a.teamId), R(a.raceId), a.position, a.timeMs, a.points]);
  set("units", "Power unit use", "track", ["team", "race"], [f("car", "Car"), f("engines", "Engines so far"), f("ers", "ERS so far"), f("gearboxes", "Gearboxes so far")], units, (u) => [T(u.teamId), R(u.raceId), u.car, u.engines, u.ers, u.gearboxes]);

  const teamOfDesign = new Map(designRows.map((d) => [d.id, d.teamId]));
  const S = (id: number | null) => at("staff", id);
  set("contracts", "Contracts", "people", ["driver", "staff", "team"], [f("seat", "Seat", "text"), f("from", "Runs from", "date"), f("end", "Ends after season", "code"), f("salary", "Salary a year", "money"), f("signing", "Signing bonus", "money"), f("bonus", "Race bonus", "money"), f("bonusfor", "Bonus from position")], contractRows, (c) => [D(c.driverId), S(c.staffId), T(c.teamId), c.driverId != null ? seatLabel(c.positionInTeam) : "Staff", c.startDate, c.endSeason, c.salary, c.startingBonus, c.raceBonus, c.raceBonusTargetPosition]);
  set("ratings", "Driver ratings", "people", ["driver"], [f("rating", "Rating", "text"), f("value", "Value"), f("max", "Ceiling")], dAttrs, (a) => [D(a.driverId), humanize(a.attribute), a.value, a.max]);
  set("states", "Driver states", "people", ["driver", "team"], [f("date", "Date", "date"), f("end", "Contract ends", "code"), f("salary", "Salary a year", "money"), f("mentality", "Mentality"), f("marketability", "Marketability"), f("aggression", "Aggression"), f("improvability", "Improvability"), f("retires", "Retirement age"), f("retired", "Retired", "bool")], dStates, ({ s, date }) => [D(s.driverId), T(s.teamId), date, s.contractEndSeason, s.salary, s.mentality, s.marketability, s.aggression, s.improvability, s.retirementAge, s.retired]);
  set("careers", "Career records", "people", ["driver", "team"], [f("series", "Series", "text"), f("season", "Season", "code"), f("starts", "Starts"), f("wins", "Wins"), f("podiums", "Podiums"), f("poles", "Poles"), f("points", "Points", "points"), f("fastest", "Fastest laps"), f("titles", "Titles"), f("rank", "Best championship place"), f("first", "First race", "code"), f("firstwin", "First win", "code")], careerRows, (c) => [D(c.driverId), T(c.teamId), SERIES_LABEL[c.series] ?? `Series ${c.series}`, c.season, c.starts, c.wins, c.podiums, c.poles, c.points, c.fastestLaps, c.championships, c.bestChampionshipPosition, c.firstRaceYear, c.firstWinYear]);
  set("staffratings", "Staff ratings", "people", ["staff"], [f("rating", "Rating", "text"), f("value", "Value"), f("max", "Ceiling")], sAttrs, (a) => [S(a.staffId), humanize(a.attribute), a.value, a.max]);
  set("money", "Transactions", "money", ["team"], [f("date", "Date", "date"), f("amount", "Amount", "money"), f("category", "Category", "text"), f("capped", "Counts to the cost cap", "bool")], txns, (t) => [T(t.teamId), t.txnDate, t.amount, humanize(t.category), t.affectsCostCap]);
  set("balances", "Balances", "money", ["team"], [f("date", "Date", "date"), f("balance", "Balance", "money"), f("booked", "Booked in the ledger", "money")], tStates, ({ s, date }) => [T(s.teamId), date, s.balance, s.ledger]);
  set("budgets", "Season budgets", "money", ["team"], [f("season", "Season", "code"), f("opening", "Opening balance", "money"), f("income", "Income", "money"), f("spending", "Spending", "money")], budgets, (b) => [T(b.teamId), b.season, b.openingBalance, b.income, b.spending]);
  set("objectives", "Board objectives", "money", ["team"], [f("season", "Season", "code"), f("target", "Championship place asked for"), f("outcome", "Outcome", "text")], objectives, (o) => [T(o.teamId), o.season, o.targetPosition, o.outcome && humanize(o.outcome)]);
  set("designstats", "Design values", "factory", ["design", "team"], [f("stat", "Property", "text"), f("value", "Stored value", "num"), f("unit", "In its unit", "num")], dStats, ({ s }) => [at("design", s.designId), T(teamOfDesign.get(s.designId) ?? null), humanize(s.stat), s.value, s.unitValue]);
  set("fitted", "Fitted parts", "factory", ["design", "team"], [f("car", "Car"), f("part", "Part", "text"), f("condition", "Condition", "share"), f("fault", "Fault", "text")], parts, (p) => [at("design", p.designId), T(p.teamId), p.car, humanize(p.partType), p.condition, p.fault]);
  set("expertise", "Design expertise", "factory", ["team"], [f("part", "Part", "text"), f("stat", "Property", "text"), f("value", "Now", "num"), f("start", "Start of the season", "num")], expertise, (e) => [T(e.teamId), humanize(e.partType), humanize(e.stat), e.value, e.seasonStart]);
  set("facilities", "Facilities", "factory", ["team"], [f("facility", "Facility", "text"), f("level", "Level"), f("condition", "Condition", "share")], facilityRows, (x) => [T(x.teamId), humanize(x.facility), x.level, x.condition]);
  set("upgrades", "Facility upgrades", "factory", ["team"], [f("date", "Finished", "date"), f("facility", "Facility", "text"), f("level", "Level")], facilityDates, (x) => [T(x.teamId), x.completedDate, humanize(x.facility), x.level]);
  set("crew", "Pit crew ratings", "factory", ["team"], [f("rating", "Rating", "text"), f("value", "Value", "num"), f("start", "Start of the month", "num")], crew, (c) => [T(c.teamId), humanize(c.attribute), c.value, c.monthStart]);

  const Y = (y: number) => at("past", y);
  set("finals", "Final tables before the career", "before", ["driver", "former", "team", "past"], [f("table", "Championship", "text"), f("position", "Final place"), f("points", "Points", "points"), f("engine", "Engine", "text")], pastTables, (x) => [D(x.driverId), x.championship === "driver" ? former(x) : -1, T(x.teamId), Y(x.season), x.championship === "driver" ? "Drivers" : "Constructors", x.position, x.points, x.engine]);
  set("pastresults", "Results before the career", "before", ["driver", "former", "team", "past", "circuit"], [f("race", "Race", "text"), f("held", "Date", "date"), f("position", "Finished"), f("grid", "Grid"), f("points", "Points", "points"), f("retired", "Retired", "bool")], pastResults, ({ race, r }) => [D(r.driverId), former(r), T(r.teamId), Y(race.season), at("circuit", race.circuitId), race.name, race.raceDate, r.position, r.grid, r.points, r.retired]);
  set("pasttotals", "Constructor totals before the career", "before", ["team"], [f("entered", "Seasons entered"), f("starts", "Races"), f("wins", "Wins"), f("podiums", "Podiums"), f("poles", "Poles"), f("fastest", "Fastest laps"), f("points", "Points", "points"), f("drivertitles", "Drivers' titles"), f("teamtitles", "Constructors' titles"), f("first", "First race", "code"), f("firstwin", "First win", "code"), f("lastwin", "Last win counted", "code")], pastTotals, (x) => [T(x.teamId), x.seasonsEntered, x.starts, x.wins, x.podiums, x.poles, x.fastestLaps, x.points, x.driverTitles, x.constructorTitles, x.firstRaceYear, x.firstWinYear, x.lastWinYear]);

  const { playerTeamId, ...own } = career;
  return { career: { ...own, playerTeam: playerTeamId == null ? null : T(playerTeamId) }, nodes, sets };
}
