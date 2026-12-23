/**
 * Reads one career for the Core: every entity as a node, every stored row as a record. Values are passed on as they are
 * stored; nothing is calculated here. Scoped like every other read: the career has to belong to the visitor's workspace.
 */
import "server-only";
import { and, asc, eq } from "drizzle-orm";
import {
  careerSnapshots,
  carParts,
  circuits,
  contracts,
  dataSources,
  driverAttributes,
  driverCareerRecords,
  drivers,
  driverSnapshotStates,
  facilityHistory,
  financeTransactions,
  partDesigns,
  partDesignStats,
  pitCrewAttributes,
  pitStopAwards,
  pitStops,
  pitStopStages,
  powertrainUsage,
  practiceResults,
  qualifyingResults,
  qualifyingStages,
  raceResults,
  races,
  seasons,
  sourceSnapshots,
  staffAttributes,
  staffMembers,
  teamBudgets,
  teamExpertise,
  teamFacilities,
  teamObjectives,
  teams,
  teamSnapshotStates,
} from "@/db/schema";
import { ROLE_LABEL, seatLabel, SERIES_LABEL } from "@/components/extended/labels";
import { coverage } from "@/ingestion/registry/coverage";
import { columnEntry, loadRegistry } from "@/ingestion/registry";
import { lineageOf } from "@/ingestion/registry/lineage";
import { DOMAINS, SCOPE_LABEL, STATUS_LABEL } from "@/ingestion/registry/types";
import type { Archive, Cell, CoreGraph, CoreNode, Family, Field, Format, NodeKind, RecordSet } from "@/lib/core/types";
import { driverName, humanize } from "@/lib/format";
import { newestProfile, scoped } from "./data";

const f = (k: string, label: string, format: Format = "int"): Field => ({ k, label, f: format });

/** The career, if it belongs to the visitor's workspace. */
async function ownCareer(sourceId: number) {
  const { db, workspaceId } = await scoped();
  const [own] = await db.select().from(dataSources).where(and(eq(dataSources.id, sourceId), eq(dataSources.workspaceId, workspaceId)));
  return own ?? null;
}

export async function careerGraph(sourceId: number): Promise<CoreGraph | null> {
  const { db } = await scoped();
  const own = await ownCareer(sourceId);
  if (!own) return null;

  const inCareer = eq(seasons.sourceId, sourceId);
  const [snap, seasonRows, raceRows, circuitRows, driverRows, teamRows, staffRows, designRows] = await Promise.all([
    db.select().from(sourceSnapshots).where(eq(sourceSnapshots.sourceId, sourceId)),
    db.select().from(seasons).where(inCareer).orderBy(asc(seasons.year)),
    db.select({ r: races }).from(races).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(inCareer).orderBy(asc(seasons.year), asc(races.round)),
    db.select().from(circuits).where(eq(circuits.sourceId, sourceId)).orderBy(asc(circuits.name)),
    db.select().from(drivers).where(eq(drivers.sourceId, sourceId)).orderBy(asc(drivers.id)),
    db.select().from(teams).where(eq(teams.sourceId, sourceId)).orderBy(asc(teams.id)),
    db.select().from(staffMembers).where(eq(staffMembers.sourceId, sourceId)).orderBy(asc(staffMembers.id)),
    db.select().from(partDesigns).where(eq(partDesigns.sourceId, sourceId)).orderBy(asc(partDesigns.id)),
  ]);

  const nodes: CoreNode[] = [];
  const index = new Map<string, number>();
  const add = (n: CoreNode) => {
    index.set(`${n.k}:${n.id}`, nodes.length);
    nodes.push(n);
  };
  const at = (k: NodeKind, id: number | null) => (id == null ? -1 : (index.get(`${k}:${id}`) ?? -1));
  const up = (...i: number[]) => i.filter((x) => x >= 0);

  for (const s of seasonRows)
    add({ k: "season", id: s.id, n: `${s.year} season`, a: [String(s.year)], href: `/seasons/${s.id}`, facts: [["Status", humanize(s.status), "text"], ["Board confidence", s.boardConfidence, "int"]] });
  for (const c of circuitRows)
    add({ k: "circuit", id: c.id, n: c.name, a: c.country ? [c.country] : [], d: c.country, facts: [["Type", c.layout && humanize(c.layout), "text"], ["Race laps", c.raceLaps, "int"], ["Length in km", c.lengthKm, "num"], ["Lap record", c.lapRecordMs, "lap"], ["Record set in", c.lapRecordYear, "code"]] });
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

  const sets: RecordSet[] = [];
  const set = <T,>(id: string, label: string, family: Family, links: NodeKind[], fields: Field[], rows: T[], row: (r: T) => Cell[]) => {
    if (rows.length) sets.push({ id, label, family, links, fields, rows: rows.map(row) });
  };
  const D = (id: number | null) => at("driver", id);
  const T = (id: number | null) => at("team", id);
  const R = (id: number | null) => at("race", id);

  // A race table has no source of its own: it belongs to the career through its race and season.
  const viaRace = <T extends { raceId: number }>(q: Promise<{ x: T }[]>) => q.then((rows) => rows.map((r) => r.x));
  const [results, quali, stages, practice, stops, stopStages, awards, units] = await Promise.all([
    viaRace(db.select({ x: raceResults }).from(raceResults).innerJoin(races, eq(races.id, raceResults.raceId)).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(inCareer).orderBy(asc(raceResults.id))),
    viaRace(db.select({ x: qualifyingResults }).from(qualifyingResults).innerJoin(races, eq(races.id, qualifyingResults.raceId)).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(inCareer).orderBy(asc(qualifyingResults.id))),
    viaRace(db.select({ x: qualifyingStages }).from(qualifyingStages).innerJoin(races, eq(races.id, qualifyingStages.raceId)).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(inCareer).orderBy(asc(races.id), asc(qualifyingStages.stage), asc(qualifyingStages.position))),
    db.select().from(practiceResults).where(eq(practiceResults.sourceId, sourceId)).orderBy(asc(practiceResults.id)),
    db.select().from(pitStops).where(eq(pitStops.sourceId, sourceId)).orderBy(asc(pitStops.id)),
    db.select({ s: pitStopStages, driverId: pitStops.driverId, teamId: pitStops.teamId, raceId: pitStops.raceId, stop: pitStops.stop }).from(pitStopStages).innerJoin(pitStops, eq(pitStops.id, pitStopStages.pitStopId)).where(eq(pitStops.sourceId, sourceId)).orderBy(asc(pitStops.id)),
    db.select().from(pitStopAwards).where(eq(pitStopAwards.sourceId, sourceId)).orderBy(asc(pitStopAwards.id)),
    db.select().from(powertrainUsage).where(eq(powertrainUsage.sourceId, sourceId)),
  ]);
  const DTR: NodeKind[] = ["driver", "team", "race"];
  set("results", "Race results", "track", DTR,
    [f("session", "Session", "text"), f("position", "Finished"), f("grid", "Grid"), f("status", "Status", "text"), f("points", "Points", "points"), f("laps", "Laps"), f("fastest", "Fastest lap", "bool"), f("time", "Elapsed", "time"), f("best", "Best lap", "lap"), f("overtakes", "Overtakes"), f("overtaken", "Overtakes lost"), f("defended", "Defences won"), f("beaten", "Defences lost"), f("verdict", "Game verdict, 0 to 3"), f("target", "Sponsor target"), f("met", "Target met", "bool")],
    results, (r) => [D(r.driverId), T(r.teamId), R(r.raceId), r.session, r.finishPosition, r.gridPosition, r.status, r.points, r.lapsCompleted, r.fastestLap, r.totalTimeMs, r.bestLapMs, r.overtakesWon, r.overtakesLost, r.defencesWon, r.defencesLost, r.performance, r.targetPosition, r.targetMet]);
  set("qualifying", "Qualifying", "track", DTR, [f("position", "Position"), f("lap", "Best lap", "lap")], quali, (q) => [D(q.driverId), T(q.teamId), R(q.raceId), q.position, q.bestLapMs]);
  set("stages", "Qualifying stages", "track", DTR, [f("stage", "Stage", "text"), f("position", "Position"), f("lap", "Lap", "lap"), f("laps", "Laps driven")], stages, (q) => [D(q.driverId), T(q.teamId), R(q.raceId), `${q.shootout ? "Shootout " : "Q"}${q.stage}`, q.position, q.lapMs, q.laps]);
  set("practice", "Practice", "track", DTR, [f("session", "Session"), f("lap", "Best lap", "lap"), f("laps", "Laps"), f("seconds", "Seconds on track", "num"), f("tyre", "Tyre code", "code")], practice, (p) => [D(p.driverId), T(p.teamId), R(p.raceId), p.session, p.bestLapMs, p.laps, p.timeOnTrackS, p.tyreCode]);
  set("stops", "Pit stops", "track", DTR, [f("stop", "Stop"), f("lap", "In lap"), f("duration", "Stationary", "sec"), f("delay", "Lost to an incident", "sec")], stops, (p) => [D(p.driverId), T(p.teamId), R(p.raceId), p.stop, p.lap, p.durationMs, p.incidentDelayMs]);
  set("stopstages", "Pit stop stages", "track", DTR, [f("stop", "Stop"), f("stage", "Stage", "text"), f("duration", "Time", "sec")], stopStages, (p) => [D(p.driverId), T(p.teamId), R(p.raceId), p.stop, humanize(p.s.stage), p.s.durationMs]);
  set("awards", "Fastest-stop awards", "track", DTR, [f("position", "Place"), f("time", "Time", "sec"), f("points", "Points", "points")], awards, (a) => [D(a.driverId), T(a.teamId), R(a.raceId), a.position, a.timeMs, a.points]);
  set("units", "Power unit use", "track", ["team", "race"], [f("car", "Car"), f("engines", "Engines so far"), f("ers", "ERS so far"), f("gearboxes", "Gearboxes so far")], units, (u) => [T(u.teamId), R(u.raceId), u.car, u.engines, u.ers, u.gearboxes]);

  const [contractRows, dAttrs, sAttrs, careerRows, txns, facilityRows, facilityDates, dStats, parts, budgets, objectives, expertise, crew, dStates, tStates] = await Promise.all([
    db.select().from(contracts).where(eq(contracts.sourceId, sourceId)),
    db.select().from(driverAttributes).where(eq(driverAttributes.sourceId, sourceId)).orderBy(asc(driverAttributes.driverId), asc(driverAttributes.attribute)),
    db.select().from(staffAttributes).where(eq(staffAttributes.sourceId, sourceId)).orderBy(asc(staffAttributes.staffId), asc(staffAttributes.attribute)),
    db.select().from(driverCareerRecords).where(eq(driverCareerRecords.sourceId, sourceId)).orderBy(asc(driverCareerRecords.id)),
    db.select().from(financeTransactions).where(eq(financeTransactions.sourceId, sourceId)).orderBy(asc(financeTransactions.txnDate), asc(financeTransactions.id)),
    db.select().from(teamFacilities).where(eq(teamFacilities.sourceId, sourceId)),
    db.select().from(facilityHistory).where(eq(facilityHistory.sourceId, sourceId)),
    db.select({ s: partDesignStats }).from(partDesignStats).innerJoin(partDesigns, eq(partDesigns.id, partDesignStats.designId)).where(eq(partDesigns.sourceId, sourceId)),
    db.select().from(carParts).where(eq(carParts.sourceId, sourceId)),
    db.select().from(teamBudgets).where(eq(teamBudgets.sourceId, sourceId)),
    db.select().from(teamObjectives).where(eq(teamObjectives.sourceId, sourceId)),
    db.select().from(teamExpertise).where(eq(teamExpertise.sourceId, sourceId)),
    db.select().from(pitCrewAttributes).where(eq(pitCrewAttributes.sourceId, sourceId)),
    db.select({ s: driverSnapshotStates, date: careerSnapshots.asOfDate }).from(driverSnapshotStates).innerJoin(careerSnapshots, eq(careerSnapshots.id, driverSnapshotStates.snapshotId)).where(eq(careerSnapshots.sourceId, sourceId)),
    db.select({ s: teamSnapshotStates, date: careerSnapshots.asOfDate }).from(teamSnapshotStates).innerJoin(careerSnapshots, eq(careerSnapshots.id, teamSnapshotStates.snapshotId)).where(eq(careerSnapshots.sourceId, sourceId)),
  ]);
  const teamOfDesign = new Map(designRows.map((d) => [d.id, d.teamId]));
  const S = (id: number | null) => at("staff", id);
  set("contracts", "Contracts", "people", ["driver", "staff", "team"], [f("seat", "Seat", "text"), f("from", "Runs from", "date"), f("end", "Ends after season", "code"), f("salary", "Salary a year", "money"), f("signing", "Signing bonus", "money"), f("bonus", "Race bonus", "money"), f("bonusfor", "Bonus from position")], contractRows, (c) => [D(c.driverId), S(c.staffId), T(c.teamId), c.driverId != null ? seatLabel(c.positionInTeam) : "Staff", c.startDate, c.endSeason, c.salary, c.startingBonus, c.raceBonus, c.raceBonusTargetPosition]);
  set("ratings", "Driver ratings", "people", ["driver"], [f("rating", "Rating", "text"), f("value", "Value"), f("max", "Ceiling")], dAttrs, (a) => [D(a.driverId), humanize(a.attribute), a.value, a.max]);
  set("states", "Driver states", "people", ["driver", "team"], [f("date", "Date", "date"), f("end", "Contract ends", "code"), f("salary", "Salary a year", "money"), f("mentality", "Mentality"), f("marketability", "Marketability"), f("aggression", "Aggression"), f("improvability", "Improvability"), f("retires", "Retirement age"), f("retired", "Retired", "bool")], dStates, ({ s, date }) => [D(s.driverId), T(s.teamId), date, s.contractEndSeason, s.salary, s.mentality, s.marketability, s.aggression, s.improvability, s.retirementAge, s.retired]);
  set("careers", "Career records", "people", ["driver", "team"], [f("series", "Series", "text"), f("season", "Season", "code"), f("starts", "Starts"), f("wins", "Wins"), f("podiums", "Podiums"), f("poles", "Poles"), f("points", "Points", "points"), f("fastest", "Fastest laps"), f("titles", "Titles"), f("rank", "Best championship place"), f("first", "First race", "code")], careerRows, (c) => [D(c.driverId), T(c.teamId), SERIES_LABEL[c.series] ?? `Series ${c.series}`, c.season, c.starts, c.wins, c.podiums, c.poles, c.points, c.fastestLaps, c.championships, c.bestChampionshipPosition, c.firstRaceYear]);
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

  const playerTeam = snap[0]?.playerTeamId ?? null;
  return { career: { id: own.id, name: own.name.replace(/^F1 Manager 24 · /, ""), demo: own.kind === "dev_fixture", asOf: snap[0]?.asOfDate ?? null, playerTeam: playerTeam == null ? null : T(playerTeam) }, nodes, sets };
}

/** Every table and column of the career's newest save. Without a stored profile: of the saves examined for the registry. */
export async function careerArchive(sourceId: number): Promise<Archive | null> {
  if (!(await ownCareer(sourceId))) return null;
  const [stored, registry] = await Promise.all([newestProfile(sourceId), loadRegistry()]);
  const { tables, empty } = coverage(registry, stored?.profile ?? null);
  const all = [...tables, ...empty].sort((a, b) => a.domain.localeCompare(b.domain) || a.table.localeCompare(b.table));
  const columns = new Map((stored?.profile ?? []).map(([t, , , cols]) => [t, cols.map((c) => c[0])]));
  const nodes: CoreNode[] = all.map((t) => ({
    k: "table", id: t.table, n: t.table, d: t.domain === "other" ? "Not described yet" : DOMAINS[t.domain], href: "/data/explorer",
    facts: [["Contents", t.summary, "text"], ["Rows in this save", t.rows, "int"], ["Keeps", t.scope && SCOPE_LABEL[t.scope], "text"], ["Fields", t.fields, "int"], ["Read by Fusion", t.stages.extracted, "int"], ["Left out because", t.reason, "text"]],
  }));
  const rows = all.flatMap((t, i) =>
    (columns.get(t.table) ?? Object.keys(registry[t.table]?.columns ?? {})).map((name): Cell[] => {
      const e = columnEntry(registry[t.table], name);
      return [i, name, e.type, STATUS_LABEL[e.status], !!lineageOf(t.table, name), e.unit, e.meaning];
    }),
  );
  return {
    own: !!stored,
    nodes,
    set: { id: "fields", label: "Fields of the save", family: "archive", links: ["table"], fields: [f("field", "Field", "text"), f("type", "Type", "text"), f("status", "Status", "text"), f("read", "Read by Fusion", "bool"), f("unit", "Unit", "text"), f("meaning", "Meaning", "text")], rows },
  };
}
