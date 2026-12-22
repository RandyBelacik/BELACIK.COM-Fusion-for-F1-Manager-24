/**
 * Extended save data: the metric functions in src/lib/analytics/extended.ts and the persistence of
 * the canonical `extras` (replace semantics, exclusive arc on contracts, reference checks).
 */
import { count, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb, type Db } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { contracts, financeTransactions, pitCrewAttributes, pitStops, pitStopStages, sourceSnapshots } from "@/db/schema";
import { buildDevFixture } from "@/ingestion/adapters/dev-fixture";
import type { CanonicalDatasetInput } from "@/ingestion/canonical";
import { importDataset } from "@/ingestion/import-service";
import { createWorkspace, type Workspace } from "@/ingestion/workspaces";
import { attributeAverage, balanceSteps, financeByCategory, latestDesigns, median, pitStopSummary } from "@/lib/analytics";

describe("extended metrics", () => {
  it("median handles odd, even and empty lists", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it("rates a crew by its clean stops and counts incidents and wing changes apart", () => {
    const s = (teamId: number, durationMs: number, incidentDelayMs = 0, wingChange = false) => ({ teamId, driverId: 1, raceId: 1, durationMs, incidentDelayMs, wingChange });
    const [b, a] = pitStopSummary([s(1, 2400), s(1, 2600), s(1, 5500, 3000), s(1, 10_000, 0, true), s(2, 2300), s(2, 2500)]);
    expect(a).toMatchObject({ teamId: 1, stops: 4, clean: 2, fastestMs: 2400, medianCleanMs: 2500, incidents: 1, wingChanges: 1, lostPerStopMs: 750 });
    // The stored duration already contains the delay, so nothing is added to it.
    expect(a.meanMs).toBeCloseTo((2400 + 2600 + 5500 + 10_000) / 4);
    expect(b).toMatchObject({ teamId: 2, medianCleanMs: 2400 });
  });

  it("splits signed transactions into income and expense per category", () => {
    const out = financeByCategory([
      { amount: 100, category: "prize" },
      { amount: -40, category: "wages" },
      { amount: -10, category: "wages" },
      { amount: 7, category: "engine_purchase" }, // cost-cap credit, never reaches the balance
    ]);
    expect(out).toEqual([
      { category: "prize", income: 100, expense: 0, count: 1, net: 100 },
      { category: "wages", income: 0, expense: 50, count: 2, net: -50 },
    ]);
  });

  it("compares stored balances with the ledger instead of reconstructing them", () => {
    const p = (date: string, balance: number, ledger: number | null, ledgerFrom: string | null) => ({ date, balance, ledger, ledgerFrom });
    const steps = balanceSteps([p("2025-02-01", 80, 5, "2025-01-01"), p("2024-05-01", 100, 40, "2024-01-01"), p("2024-06-01", 130, 60, "2024-01-01")]);
    expect(steps.map((x) => [x.change, x.booked, x.unexplained])).toEqual([[30, 20, 10], [-50, null, null]]);
    expect(balanceSteps([p("2024-05-01", 100, 40, "2024-01-01")])).toEqual([]);
  });

  it("averages attributes on a 0–100 scale and returns null without data", () => {
    expect(attributeAverage([{ value: 80, max: 100 }, { value: 5, max: 10 }])).toBe(65);
    expect(attributeAverage([])).toBeNull();
  });

  it("finds the latest design per team and part", () => {
    const d = (id: number, teamId: number, partType: string, designNumber: number) => ({ id, teamId, partType, designNumber, completedDate: null, fitted: 0 });
    const { latest, counts } = latestDesigns([d(1, 1, "floor", 1), d(2, 1, "floor", 3), d(3, 1, "floor", 2), d(4, 2, "floor", 1)]);
    expect(latest.get("1|floor")?.id).toBe(2);
    expect(counts.get("1|floor")).toBe(3);
    expect(counts.get("2|floor")).toBe(1);
  });
});

describe("extended data persistence", () => {
  let db: Db;
  let ws: Workspace;
  beforeAll(async () => {
    delete process.env.DATABASE_URL;
    process.env.PGLITE_DIR = "memory://";
    db = await getDb();
    await runMigrations(db);
    ws = await createWorkspace(db);
  });
  afterAll(() => closeDb());

  function withExtras(variant: number): CanonicalDatasetInput {
    const ds: CanonicalDatasetInput = structuredClone(buildDevFixture());
    ds.source = { ...ds.source, slug: "extras-test", name: "Extras test", kind: "dataset" };
    // Only the few details below, without those of the demo career.
    ds.states = [];
    for (const r of ds.seasons.flatMap((s) => s.races)) Object.assign(r, { pitStops: [], pitStopAwards: [], practice: [], stages: [], powertrain: [] });
    const [d1, d2] = ds.drivers;
    const [t1] = ds.teams;
    const race = ds.seasons.at(-1)!.races.find((r) => r.completed)!;
    race.pitStops = [
      { driverRef: d1.ref, teamRef: t1.ref, stop: 1, lap: 20, durationMs: 2400, incidentDelayMs: 0, stages: [{ stage: "raise_car", durationMs: 400 }, { stage: "fit_tyres", durationMs: 2000 }] },
    ];
    race.pitStopAwards = [{ teamRef: t1.ref, driverRef: d1.ref, position: 1, timeMs: 2400, points: 25 }];
    ds.extras = {
      asOfDate: "2024-05-20",
      playerTeamRef: t1.ref,
      staff: [{ ref: "s1", role: "race_engineer", firstName: "A", lastName: "Engineer", attributes: [{ key: "feedback", value: 80, max: 100 }] }],
      contracts: [
        { teamRef: t1.ref, driverRef: d1.ref, positionInTeam: 1, salary: 1_000_000, endSeason: 2025 },
        { teamRef: t1.ref, staffRef: "s1", positionInTeam: 1, salary: 500_000 },
      ],
      teamFinances: [{ teamRef: t1.ref, balance: 10_000_000 }],
      pitCrews: [{ teamRef: t1.ref, attribute: "wheel_gun", value: 70 + variant, monthStart: 69 }],
      transactions: Array.from({ length: variant }, (_, i) => ({ teamRef: t1.ref, date: "2024-01-0" + (i + 1), amount: -1000 * (i + 1), category: "staff_wages" })),
      driverProfiles: [{ driverRef: d2.ref, marketability: 50, attributes: [{ key: "braking", value: 70, max: 100 }] }],
    };
    return ds;
  }

  it("stores extras and replaces them on re-import instead of accumulating", async () => {
    const first = await importDataset(db, ws.id, withExtras(3), "extras v1");
    expect(first.status).toBe("succeeded");
    if (first.status !== "succeeded") return;
    expect(first.summary.entities.contracts.inserted).toBe(2);
    expect(first.summary.entities.pitStopStages.inserted).toBe(2);
    expect((await db.select({ n: count() }).from(financeTransactions))[0].n).toBe(3);
    const [snap] = await db.select().from(sourceSnapshots);
    expect(snap.asOfDate).toBe("2024-05-20");

    const second = await importDataset(db, ws.id, withExtras(2), "extras v2");
    expect(second.status).toBe("succeeded");
    expect((await db.select({ n: count() }).from(financeTransactions))[0].n).toBe(2);
    expect((await db.select({ n: count() }).from(contracts))[0].n).toBe(2);
    expect((await db.select({ v: pitCrewAttributes.value }).from(pitCrewAttributes)).map((r) => r.v)).toEqual([72]);
    expect((await db.select({ n: count() }).from(pitStops))[0].n).toBe(1);
    expect((await db.select({ n: count() }).from(pitStopStages))[0].n).toBe(2);
  });

  it("rejects a contract that names both a driver and a staff member, at both layers", async () => {
    const ds = withExtras(1);
    ds.extras!.contracts![0] = { ...ds.extras!.contracts![0], staffRef: "s1" };
    const out = await importDataset(db, ws.id, ds, "bad contract");
    expect(out.status).toBe("failed");
    const [c] = await db.select().from(contracts).limit(1);
    await expect(db.update(contracts).set({ staffId: c.staffId ?? 1, driverId: c.driverId ?? 1 }).where(eq(contracts.id, c.id))).rejects.toThrow();
  });

  it("keeps one per-season career record per team for a driver who changed teams mid-season", async () => {
    const ds = withExtras(1);
    const [d1] = ds.drivers;
    const [t1, t2] = ds.teams;
    const rec = { driverRef: d1.ref, scope: "season" as const, series: 1, season: 2020, starts: 1, wins: 0, podiums: 0, points: 2 };
    ds.extras!.careerRecords = [
      { ...rec, teamRef: t1.ref },
      { ...rec, teamRef: t2.ref, starts: 16, points: 0 },
    ];
    const out = await importDataset(db, ws.id, ds, "team change");
    expect(out.status).toBe("succeeded");
    if (out.status === "succeeded") expect(out.summary.entities.careerRecords.inserted).toBe(2);
    ds.extras!.careerRecords.push({ ...rec, teamRef: t1.ref });
    const dup = await importDataset(db, ws.id, ds, "true duplicate");
    expect(dup.status).toBe("failed");
  });

  it("rejects extras that reference unknown teams or drivers", async () => {
    const ds = withExtras(1);
    ds.extras!.teamFinances = [{ teamRef: "no-such-team", balance: 1 }];
    const out = await importDataset(db, ws.id, ds, "bad ref");
    expect(out.status).toBe("failed");
  });
});

describe("pit stop consistency", () => {
  it("needs four clean stops for a spread", async () => {
    const { iqr } = await import("@/lib/analytics");
    expect(iqr([1, 2, 3])).toBeNull();
    expect(iqr([2000, 2200, 2400, 2600, 2800])).toBe(400);
    const s = (ms: number, delay = 0) => ({ teamId: 1, driverId: 1, raceId: 1, durationMs: ms, incidentDelayMs: delay });
    const [t] = pitStopSummary([s(2000), s(2200), s(2400), s(2600), s(7800, 5000)]);
    expect(t.incidentRate).toMatchObject({ rate: 0.2 });
    expect(t.iqrCleanMs).toBeCloseTo(300, 10);
  });
});
