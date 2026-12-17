import { describe, expect, it } from "vitest";
import { f1m24Adapter } from "@/ingestion/adapters/f1m24/adapter";
import { resolveLocKey } from "@/ingestion/adapters/f1m24/mapping";
import { SchemaMismatchError } from "@/ingestion/adapters/types";
import { validateDataset } from "@/ingestion/import-service";
import { loadSqlJs } from "@/ingestion/sqlite";
import { buildSyntheticDb, wrapAsGvas } from "./helpers/synthetic-save";

describe("F1 Manager 24 adapter (synthetic save)", () => {
  it("maps the hypothesised schema to a valid canonical dataset", async () => {
    const file = wrapAsGvas(await buildSyntheticDb({ withSprint: true }));
    expect(f1m24Adapter.detect(file.subarray(0, 64), "x.sav")).toBe(true);
    const ds = validateDataset(await f1m24Adapter.extract(file, "Career1.sav", { careerName: "My Career" }));

    expect(ds.source).toMatchObject({ slug: "f1m24-my-career", game: "f1m24", kind: "game_save" });
    expect(ds.drivers.map((d) => d.ref).sort()).toEqual(["1", "2", "3", "4"]); // reserve 99 not used
    expect(ds.teams.map((t) => t.ref).sort()).toEqual(["1", "2"]);
    const d1 = ds.drivers.find((d) => d.ref === "1")!;
    expect(d1).toMatchObject({ firstName: "Alpha", lastName: "One", racingNumber: 11, dateOfBirth: "1999-01-01" });

    const [season] = ds.seasons;
    expect(season.year).toBe(2024);
    expect(season.status).toBe("in_progress");
    expect(season.races.map((r) => [r.ref, r.round, r.completed])).toEqual([
      ["500", 1, true],
      ["501", 2, true],
      ["502", 3, false],
    ]);
    const r1 = season.races[0].results;
    expect(r1.find((r) => r.driverRef === "4")).toMatchObject({ status: "dnf", finishPosition: null, gridPosition: 4 });
    // Qualifying keeps the latest stage reached: driver 1 was P4 in Q1 but P2 in Q2.
    expect(season.races[0].qualifying.find((q) => q.driverRef === "1")?.position).toBe(2);
    // Sprint rows inherit the team from the main race when the table has no TeamID.
    const sprint = season.races[1].results.filter((r) => r.session === "sprint");
    expect(sprint).toHaveLength(4);
    expect(sprint.find((r) => r.driverRef === "3")?.teamRef).toBe("2");
    expect(season.races[1].hasSprint).toBe(true);
    expect(ds.warnings.some((w) => /localisation keys/.test(w))).toBe(true);
  });

  it("filters to Formula = 1 when the results table has a Formula column", async () => {
    const ds = validateDataset(await f1m24Adapter.extract(await buildSyntheticDb({ withFormula: true }), "a.sav", {}));
    expect(ds.drivers.some((d) => d.ref === "99")).toBe(false);
    expect(ds.warnings.some((w) => /Formula = 1/.test(w))).toBe(true);
  });

  it("fails with a schema mismatch listing what was found, instead of guessing", async () => {
    const SQL = await loadSqlJs();
    const db = new SQL.Database();
    db.run("CREATE TABLE Something (a INTEGER)");
    const bytes = db.export();
    db.close();
    const err = await f1m24Adapter.extract(bytes, "x.sav", {}).catch((e) => e);
    expect(err).toBeInstanceOf(SchemaMismatchError);
    expect((err as SchemaMismatchError).details[0]).toMatch(/missing Staff_BasicData/);
  });

  it("resolves localisation keys heuristically and flags it", () => {
    expect(resolveLocKey("[StaffName_Forename_Male_Lewis]")).toEqual({ text: "Lewis", heuristic: true });
    expect(resolveLocKey("Plain")).toEqual({ text: "Plain", heuristic: false });
  });
});
