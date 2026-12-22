/**
 * Analysis data on the real database path: coverage counts and parameters built from loaded facts,
 * both limited to the visitor's workspace.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { buildDevFixture } from "@/ingestion/adapters/dev-fixture";
import { importDataset } from "@/ingestion/import-service";
import { createWorkspace, type Workspace } from "@/ingestion/workspaces";
import { buildChannels, driverStandings } from "@/lib/analytics";

vi.mock("server-only", () => ({}));
let current: Workspace | undefined;
vi.mock("@/lib/workspace", () => ({ getCurrentWorkspace: async () => current }));

const { listSeasons, loadFacts } = await import("@/services/data");
const { seasonCoverage } = await import("@/services/extended");

let a: Workspace;
let b: Workspace;

beforeAll(async () => {
  delete process.env.DATABASE_URL;
  process.env.PGLITE_DIR = "memory://";
  const db = await getDb();
  await runMigrations(db);
  a = await createWorkspace(db);
  b = await createWorkspace(db);
  expect((await importDataset(db, a.id, buildDevFixture(), "fixture")).status).toBe("succeeded");
});
afterAll(() => closeDb());

describe("analysis data", () => {
  it("counts completed rounds holding each kind of data", async () => {
    current = a;
    for (const s of await listSeasons()) {
      const c = await seasonCoverage(s.id);
      expect(c.completed).toBe(s.completedRaces);
      expect(c.grid).toBe(s.completedRaces);
      expect(c.qualiLaps).toBeLessThanOrEqual(s.completedRaces);
      expect(c.pitStops).toBe(s.year === 2025 ? s.completedRaces : 0); // the current season only, as in a save
    }
  });

  it("loads qualifying lap times and agrees with the standings on the last round", async () => {
    current = a;
    const season = (await listSeasons()).find((s) => s.completedRaces > 0)!;
    const { results, qualifying } = await loadFacts({ seasonId: season.id });
    expect(qualifying.some((q) => q.bestLapMs != null)).toBe(true);
    const set = buildChannels(results, qualifying);
    const last = set.rounds.length - 1;
    for (const row of driverStandings(results)) {
      expect(set.channels.points_cum[row.key][last]).toBe(row.points);
      // Per-round positions share ties; the table applies countback, so it can only be equal or better.
      expect(set.channels.champ_pos[row.key][last]).toBeLessThanOrEqual(row.position);
    }
  });

  it("returns nothing for another workspace", async () => {
    current = a;
    const season = (await listSeasons())[0];
    current = b;
    expect(await seasonCoverage(season.id)).toEqual({ completed: 0, qualiLaps: 0, grid: 0, pitStops: 0, practice: 0 });
  });
});
