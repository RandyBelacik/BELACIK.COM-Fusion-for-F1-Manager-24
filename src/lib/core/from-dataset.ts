import type { CanonicalDatasetInput } from "@/ingestion/canonical";
import { buildGraph, type GraphRows } from "./build";
import type { CoreGraph } from "./types";

/**
 * The Core of one save file, built from what the import worker read, before anything reaches the server. References of
 * the save take the place of database ids. It shows this file; the stored career may hold more, from earlier imports.
 */
export function graphOfDataset(ds: CanonicalDatasetInput): CoreGraph {
  const ids = <T,>(list: T[], ref: (x: T) => string) => new Map(list.map((x, i) => [ref(x), i + 1]));
  const x = ds.extras;
  const designs = x?.partDesigns ?? [];
  const staff = x?.staff ?? [];
  const races = ds.seasons.flatMap((s, i) => s.races.map((r) => ({ s, season: i + 1, r })));
  const D = ids(ds.drivers, (d) => d.ref);
  const T = ids(ds.teams, (t) => t.ref);
  const C = ids(ds.circuits, (c) => c.ref);
  const S = ids(staff, (s) => s.ref);
  const P = ids(designs, (d) => d.ref);
  // Every reference was checked by the adapter; one that leads nowhere becomes a record without that link.
  const at = (m: Map<string, number>, ref: string | null | undefined) => (ref == null ? -1 : (m.get(ref) ?? -1));
  const maybe = (m: Map<string, number>, ref: string | null | undefined) => (ref == null ? null : (m.get(ref) ?? null));
  const n = <V,>(v: V | null | undefined): V | null => v ?? null;
  const own = <T extends { driverRef: string; teamRef: string }>(v: T) => ({ driverId: at(D, v.driverRef), teamId: at(T, v.teamRef) });
  const team = <T extends { teamRef: string }>(v: T) => ({ teamId: at(T, v.teamRef) });
  const each = <A, B>(pick: (r: (typeof races)[number]["r"]) => A[] | undefined, make: (a: A, raceId: number) => B): B[] => races.flatMap(({ r }, i) => (pick(r) ?? []).map((a) => make(a, i + 1)));
  const attributes = <A extends { key: string; value: number; max?: number | null }>(list: A[] | undefined) => (list ?? []).map((a) => ({ attribute: a.key, value: Math.round(a.value), max: n(a.max) }));
  const states = ds.states ?? [];

  const rows: GraphRows = {
    seasonRows: ds.seasons.map((s, i) => ({ id: i + 1, year: s.year, status: s.status, boardConfidence: n(s.boardConfidence), rules: s.rules ? { ...s.rules, spendingCap: n(s.rules.spendingCap), engineLimit: n(s.rules.engineLimit), ersLimit: n(s.rules.ersLimit), gearboxLimit: n(s.rules.gearboxLimit) } : null })),
    raceRows: races.map(({ season, r }, i) => ({
      r: {
        id: i + 1, seasonId: season, circuitId: maybe(C, r.circuitRef), round: r.round, name: r.name, country: n(r.country), raceDate: n(r.raceDate), hasSprint: r.hasSprint, completed: r.completed,
        practiceTempC: n(r.conditions?.practiceTempC), qualifyingTempC: n(r.conditions?.qualifyingTempC), raceTempC: n(r.conditions?.raceTempC),
        practiceRain: n(r.conditions?.practiceRain), qualifyingRain: n(r.conditions?.qualifyingRain), raceRain: n(r.conditions?.raceRain),
        safetyCars: n(r.conditions?.safetyCars), virtualSafetyCars: n(r.conditions?.virtualSafetyCars),
      },
    })),
    circuitRows: ds.circuits.map((c, i) => ({ id: i + 1, name: c.name, country: n(c.country), raceLaps: n(c.raceLaps), lengthKm: n(c.lengthKm), layout: n(c.layout), lapRecordMs: n(c.lapRecordMs), lapRecordYear: n(c.lapRecordYear), firstRaceYear: n(c.firstRaceYear) })),
    driverRows: ds.drivers.map((d, i) => ({ id: i + 1, firstName: d.firstName, lastName: d.lastName, abbreviation: n(d.abbreviation), nationality: n(d.nationality), dateOfBirth: n(d.dateOfBirth), racingNumber: n(d.racingNumber) })),
    teamRows: ds.teams.map((t, i) => ({ id: i + 1, name: t.name, nationality: n(t.nationality), color: n(t.color) })),
    staffRows: staff.map((s, i) => ({ id: i + 1, role: s.role, firstName: s.firstName, lastName: s.lastName, nationality: n(s.nationality), dateOfBirth: n(s.dateOfBirth) })),
    designRows: designs.map((d, i) => ({ id: i + 1, ...team(d), partType: d.partType, designNumber: d.designNumber, createdDate: n(d.createdDate), completedDate: n(d.completedDate), designCost: n(d.designCost), buildCost: n(d.buildCost), fitted: d.fitted, progress: n(d.progress), season: x?.asOfDate ? Number(x.asOfDate.slice(0, 4)) : null })),
    results: each((r) => r.results, (r, raceId) => ({
      raceId, ...own(r), session: r.session, gridPosition: n(r.gridPosition), finishPosition: n(r.finishPosition), status: r.status, points: r.points, lapsCompleted: n(r.lapsCompleted), fastestLap: r.fastestLap ?? false,
      totalTimeMs: n(r.totalTimeMs), bestLapMs: n(r.bestLapMs), overtakesWon: n(r.overtakesWon), overtakesLost: n(r.overtakesLost), defencesWon: n(r.defencesWon), defencesLost: n(r.defencesLost), performance: n(r.performance),
      targetPosition: n(r.target?.position), targetLevel: n(r.target?.level), targetMet: n(r.target?.met),
    })),
    quali: each((r) => r.qualifying, (q, raceId) => ({ raceId, ...own(q), position: q.position, bestLapMs: n(q.bestLapMs) })),
    stages: each((r) => r.stages, (q, raceId) => ({ raceId, ...own(q), shootout: q.shootout, stage: q.stage, position: q.position, lapMs: n(q.lapMs), laps: n(q.laps) })),
    practice: each((r) => r.practice, (p, raceId) => ({ raceId, ...own(p), session: p.session, bestLapMs: n(p.bestLapMs), laps: n(p.laps), timeOnTrackS: n(p.timeOnTrackS), tyreCode: n(p.tyreCode) })),
    stops: each((r) => r.pitStops, (s, raceId) => ({ raceId, ...own(s), stop: s.stop, lap: n(s.lap), durationMs: s.durationMs, incidentDelayMs: s.incidentDelayMs })),
    stopStages: each((r) => r.pitStops, (s, raceId) => (s.stages ?? []).map((g) => ({ s: { stage: g.stage, durationMs: g.durationMs }, ...own(s), raceId, stop: s.stop }))).flat(),
    awards: each((r) => r.pitStopAwards, (a, raceId) => ({ raceId, ...team(a), driverId: maybe(D, a.driverRef), position: a.position, timeMs: n(a.timeMs), points: a.points })),
    units: each((r) => r.powertrain, (p, raceId) => ({ raceId, ...team(p), car: p.car, engines: p.engines, ers: p.ers, gearboxes: p.gearboxes })),
    contractRows: (x?.contracts ?? []).map((c) => ({ ...team(c), driverId: maybe(D, c.driverRef), staffId: maybe(S, c.staffRef), positionInTeam: c.positionInTeam, startDate: n(c.startDate), endSeason: n(c.endSeason), salary: n(c.salary), startingBonus: n(c.startingBonus), raceBonus: n(c.raceBonus), raceBonusTargetPosition: n(c.raceBonusTargetPosition) })),
    dAttrs: (x?.driverProfiles ?? []).flatMap((p) => attributes(p.attributes).map((a) => ({ driverId: at(D, p.driverRef), ...a }))),
    sAttrs: staff.flatMap((s, i) => attributes(s.attributes).map((a) => ({ staffId: i + 1, ...a }))),
    careerRows: (x?.careerRecords ?? []).map((r) => ({
      driverId: at(D, r.driverRef), teamId: maybe(T, r.teamRef), scope: r.scope, series: r.series, season: n(r.season), starts: r.starts, finishes: n(r.finishes), wins: r.wins, podiums: r.podiums, poles: n(r.poles), points: r.points,
      pointsFinishes: n(r.pointsFinishes), fastestLaps: n(r.fastestLaps), sprintWins: n(r.sprintWins), championships: n(r.championships), bestChampionshipPosition: n(r.bestChampionshipPosition), bestFinish: n(r.bestFinish), firstRaceYear: n(r.firstRaceYear), firstWinYear: n(r.firstWinYear),
    })),
    txns: (x?.transactions ?? []).map((t) => ({ ...team(t), txnDate: t.date, amount: t.amount, category: t.category, affectsCostCap: n(t.affectsCostCap) })),
    facilityRows: (x?.facilities ?? []).map((f) => ({ ...team(f), facility: f.facility, level: f.level, condition: n(f.condition) })),
    facilityDates: (x?.facilityHistory ?? []).map((f) => ({ ...team(f), facility: f.facility, level: f.level, completedDate: f.completedDate })),
    dStats: designs.flatMap((d, i) => (d.stats ?? []).map((s) => ({ s: { designId: i + 1, stat: s.stat, value: s.value, unitValue: n(s.unitValue) } }))),
    parts: (x?.carParts ?? []).map((p) => ({ ...team(p), car: p.car, partType: p.partType, designId: maybe(P, p.designRef), condition: n(p.condition), fault: n(p.fault) })),
    budgets: (x?.budgets ?? []).map((b) => ({ ...team(b), season: b.season, openingBalance: b.openingBalance, income: b.income, spending: b.spending })),
    objectives: (x?.objectives ?? []).map((o) => ({ ...team(o), season: o.season, targetPosition: o.targetPosition, outcome: n(o.outcome) })),
    expertise: (x?.expertise ?? []).map((e) => ({ ...team(e), partType: e.partType, stat: e.stat, value: e.value, seasonStart: e.seasonStart })),
    crew: (x?.pitCrews ?? []).map((p) => ({ ...team(p), attribute: p.attribute, value: p.value, monthStart: n(p.monthStart) })),
    pastTables: (x?.before?.finals ?? []).map((f) => ({ season: f.season, championship: f.table, name: f.name, driverId: maybe(D, f.driverRef), teamId: maybe(T, f.teamRef), position: f.position, points: f.points, engine: n(f.engine) })),
    pastResults: (x?.before?.races ?? []).flatMap((r) => (r.results ?? []).map((y) => ({ race: { season: r.season, name: r.name, raceDate: n(r.raceDate), circuitId: maybe(C, r.circuitRef) }, r: { name: y.name, driverId: maybe(D, y.driverRef), teamId: maybe(T, y.teamRef), position: y.position, grid: n(y.grid), points: n(y.points), retired: y.retired } }))),
    pastTotals: (x?.before?.teams ?? []).map((t) => ({ ...team(t), seasonsEntered: n(t.seasonsEntered), starts: n(t.starts), wins: n(t.wins), podiums: n(t.podiums), poles: n(t.poles), fastestLaps: n(t.fastestLaps), points: n(t.points), driverTitles: n(t.driverTitles), constructorTitles: n(t.constructorTitles), firstRaceYear: n(t.firstRaceYear), firstWinYear: n(t.firstWinYear), lastWinYear: n(t.lastWinYear) })),
    dStates: states.flatMap((s) => {
      const contract = new Map(s.contracts.map((c) => [c.driverRef, c]));
      return s.driverProfiles.flatMap((p) => {
        const c = contract.get(p.driverRef);
        return D.has(p.driverRef) ? [{ date: s.asOfDate, s: { driverId: at(D, p.driverRef), teamId: maybe(T, c?.teamRef), positionInTeam: n(c?.positionInTeam), contractEndSeason: n(c?.endSeason), salary: n(c?.salary), mentality: n(p.mentality), marketability: n(p.marketability), aggression: n(p.aggression), improvability: n(p.improvability), retirementAge: n(p.retirementAge), retired: n(p.retired), superLicence: n(p.superLicence) } }] : [];
      });
    }),
    tStates: states.flatMap((s) => {
      const finance = new Map(s.teamFinances.map((f) => [f.teamRef, f]));
      return [...new Set([...finance.keys(), ...s.facilities.map((f) => f.teamRef)])].flatMap((ref) => (T.has(ref) ? [{ date: s.asOfDate, s: { teamId: at(T, ref), balance: n(finance.get(ref)?.balance), ledger: n(finance.get(ref)?.ledger) } }] : []));
    }),
  };
  return buildGraph({ id: 0, name: ds.source.name.replace(/^F1 Manager 24 · /, ""), demo: ds.source.kind === "dev_fixture", asOf: n(x?.asOfDate), playerTeamId: maybe(T, x?.playerTeamRef) }, rows);
}
