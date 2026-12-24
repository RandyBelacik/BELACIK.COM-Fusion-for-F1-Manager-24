/**
 * Reads one career for the Core: every entity becomes a node, every stored row a record (lib/core/build.ts). Scoped like every other read: the career has to belong to the visitor's workspace.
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
  pastRaces,
  pastResults,
  pastStandings,
  pastTeamTotals,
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
import { buildGraph, field as f } from "@/lib/core/build";
import { withRealHistory } from "@/lib/core/real";
import { loadReference } from "@/lib/reference/load";
import { coverage } from "@/ingestion/registry/coverage";
import { columnEntry, loadRegistry } from "@/ingestion/registry";
import { lineageOf } from "@/ingestion/registry/lineage";
import { DOMAINS, SCOPE_LABEL, STATUS_LABEL } from "@/ingestion/registry/types";
import type { Archive, Cell, CoreGraph, CoreNode } from "@/lib/core/types";
import { newestProfile, scoped } from "./data";
import { asNamed, chosenTracks, circuitNamed } from "./tracks";

/** The career, if it belongs to the visitor's workspace. */
async function ownCareer(sourceId: number) {
  const { db, workspaceId } = await scoped();
  const [own] = await db.select().from(dataSources).where(and(eq(dataSources.id, sourceId), eq(dataSources.workspaceId, workspaceId)));
  return own ?? null;
}

/** One career as a graph. `real` adds the real races before it (F1DB), as the visitor has chosen. */
export async function careerGraph(sourceId: number, real = false): Promise<CoreGraph | null> {
  const { db } = await scoped();
  const own = await ownCareer(sourceId);
  if (!own) return null;

  const inCareer = eq(seasons.sourceId, sourceId);
  const [snap, seasonRows, raceStored, circuitStored, driverRows, teamRows, staffRows, designRows] = await Promise.all([
    db.select().from(sourceSnapshots).where(eq(sourceSnapshots.sourceId, sourceId)),
    db.select().from(seasons).where(inCareer).orderBy(asc(seasons.year)),
    db.select({ r: races }).from(races).innerJoin(seasons, eq(seasons.id, races.seasonId)).where(inCareer).orderBy(asc(seasons.year), asc(races.round)),
    db.select().from(circuits).where(eq(circuits.sourceId, sourceId)).orderBy(asc(circuits.name)),
    db.select().from(drivers).where(eq(drivers.sourceId, sourceId)).orderBy(asc(drivers.id)),
    db.select().from(teams).where(eq(teams.sourceId, sourceId)).orderBy(asc(teams.id)),
    db.select().from(staffMembers).where(eq(staffMembers.sourceId, sourceId)).orderBy(asc(staffMembers.id)),
    db.select().from(partDesigns).where(eq(partDesigns.sourceId, sourceId)).orderBy(asc(partDesigns.id)),
  ]);

  const named = await chosenTracks();
  const raceRows = raceStored.map(({ r }) => ({ r: asNamed(r, named) }));
  const circuitRows = circuitStored.map((c) => circuitNamed(c, named));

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

  const [pastTables, pastRows, pastTotals] = await Promise.all([
    db.select().from(pastStandings).where(eq(pastStandings.sourceId, sourceId)).orderBy(asc(pastStandings.season), asc(pastStandings.championship), asc(pastStandings.position)),
    db.select({ race: pastRaces, r: pastResults }).from(pastResults).innerJoin(pastRaces, eq(pastRaces.id, pastResults.raceId)).where(eq(pastRaces.sourceId, sourceId)).orderBy(asc(pastRaces.raceDate), asc(pastRaces.id), asc(pastResults.position)),
    db.select().from(pastTeamTotals).where(eq(pastTeamTotals.sourceId, sourceId)),
  ]);

  const graph = buildGraph(
    { id: own.id, name: own.name.replace(/^F1 Manager 24 · /, ""), demo: own.kind === "dev_fixture", asOf: snap[0]?.asOfDate ?? null, playerTeamId: snap[0]?.playerTeamId ?? null },
    { seasonRows, raceRows, circuitRows, driverRows, teamRows, staffRows, designRows, results, quali, stages, practice, stops, stopStages, awards, units, contractRows, dAttrs, sAttrs, careerRows, txns, facilityRows, facilityDates, dStats, parts, budgets, objectives, expertise, crew, dStates, tStates, pastTables, pastResults: pastRows, pastTotals },
  );
  return real ? withRealHistory(graph, await loadReference()) : graph;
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
