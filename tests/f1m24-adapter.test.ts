import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { f1m24Adapter } from "@/ingestion/adapters/f1m24";
import { extractF1m24 } from "@/ingestion/adapters/f1m24/adapter";
import { gameDayToIso, resolveLocKey, splitCamel } from "@/ingestion/adapters/f1m24/mapping";
import { SchemaMismatchError } from "@/ingestion/adapters/types";
import { validateDataset } from "@/ingestion/import-service";
import { inflateWeb } from "@/ingestion/platform/inflate-web";
import { loadSqlJs, openSqliteNode } from "@/ingestion/platform/sqlite-node";
import { buildSyntheticDb, wrapAsGvas } from "./helpers/synthetic-save";

describe("F1 Manager 24 adapter (synthetic save)", () => {
  it("maps the verified schema to a valid canonical dataset", async () => {
    const file = wrapAsGvas(await buildSyntheticDb({ withSprint: true }));
    expect(f1m24Adapter.detect(file.subarray(0, 64), "x.sav")).toBe(true);
    const ds = validateDataset(await f1m24Adapter.extract(file, "Career1.sav", { careerName: "My Career" }));

    expect(ds.source).toMatchObject({ slug: "f1m24-my-career", game: "f1m24", kind: "game_save" });
    expect(ds.drivers.map((d) => d.ref).sort()).toEqual(["1", "2", "3", "4"]); // F2 driver 99 skipped
    expect(ds.teams.map((t) => t.ref).sort()).toEqual(["1", "2"]);
    expect(ds.drivers.find((d) => d.ref === "1")).toMatchObject({
      firstName: "Alpha",
      lastName: "One",
      abbreviation: "ALP",
      racingNumber: 11,
      dateOfBirth: "1999-01-01",
      nationality: "United Testland",
    });
    expect(ds.drivers.find((d) => d.ref === "2")).toMatchObject({ firstName: "Beta", lastName: "Two Words", abbreviation: null });
    expect(ds.drivers.find((d) => d.ref === "4")?.racingNumber).toBeNull();
    expect(ds.teams.find((t) => t.ref === "1")).toMatchObject({ name: "Team A", color: "#E8002D", nationality: "United Testland" });
    expect(ds.teams.find((t) => t.ref === "2")?.name).toBe("Custom Squad");

    // Pre-career 2023 history is skipped.
    expect(ds.seasons.map((s) => s.year)).toEqual([2024]);
    const [season] = ds.seasons;
    expect(season.status).toBe("in_progress");
    expect(season.races.map((r) => [r.ref, r.round, r.completed, r.raceDate])).toEqual([
      ["500", 1, true, "2024-03-02"],
      ["501", 2, true, "2024-03-29"],
      ["502", 3, false, "2024-04-18"],
    ]);
    expect(season.races[0]).toMatchObject({ name: "Bahrain Grand Prix", country: "United Testland" });
    expect(season.races[1].name).toBe("Some New Track Grand Prix");
    const r1 = season.races[0].results;
    expect(r1).toHaveLength(4);
    expect(r1.find((r) => r.driverRef === "4")).toMatchObject({ status: "dnf", finishPosition: null, gridPosition: 4 });
    expect(r1.filter((r) => r.fastestLap).map((r) => r.driverRef)).toEqual(["2"]);
    // Qualifying keeps the latest stage reached: driver 1 was P3 in Q1 but P2 in Q2.
    expect(season.races[0].qualifying.find((q) => q.driverRef === "1")).toMatchObject({ position: 2, bestLapMs: 91000 });
    // Sprint-shootout and F2 rows are not qualifying results.
    expect(season.races[1].qualifying.find((q) => q.driverRef === "4")?.position).toBe(4);
    const sprint = season.races[1].results.filter((r) => r.session === "sprint");
    expect(sprint.map((r) => r.driverRef).sort()).toEqual(["1", "2", "3", "4"]);
    expect(season.races[1].hasSprint).toBe(true);
    // The race of 2023 is history: kept apart, and in no season of the career.
    expect(ds.seasons.map((s) => s.year)).toEqual([2024]);
    expect(ds.warnings.some((w) => /1 race\(s\) from before the career/.test(w))).toBe(true);
    expect(ds.extras?.before?.races).toMatchObject([{ season: 2023, name: "Bahrain Grand Prix", results: [{ driverRef: "1", teamRef: "1", position: 1, points: 25 }, { driverRef: "2", position: 2, points: 18 }] }]);
    expect(ds.extras?.before?.finals).toMatchObject([{ season: 2023, table: "driver", ref: "1", position: 1, points: 999 }]);
    expect(ds.report?.checks).toContainEqual(expect.objectContaining({ label: "2024 driver points", passed: true }));
  });

  it("knows circuits of a mod by their name and says what it took them for", async () => {
    const ds = validateDataset(await f1m24Adapter.extract(await buildSyntheticDb({ tracks: ["Portimao", "Laguna_Seca"] }), "a.sav", {}));
    // The country of the circuit it replaced is not the country of the race.
    expect(ds.circuits).toMatchObject([{ ref: "10", name: "Algarve International Circuit", country: "Portugal" }, { ref: "20", name: "Laguna Seca", country: "Exampleland" }]);
    expect(ds.seasons[0].races.map((r) => [r.name, r.country])).toEqual([["Portuguese Grand Prix", "Portugal"], ["Laguna Seca Grand Prix", "Exampleland"], ["Portuguese Grand Prix", "Portugal"]]);
    expect(ds.warnings.filter((w) => w.includes("not a circuit of the game"))).toEqual([expect.stringContaining("taken for Algarve International Circuit"), expect.stringContaining("nobody knows its outline")]);
  });

  it("reads the chosen sponsor target and leaves an ambiguous choice out", async () => {
    const ds = validateDataset(await f1m24Adapter.extract(wrapAsGvas(await buildSyntheticDb()), "x.sav", {}));
    const of = (ref: string) => ds.seasons[0].races[0].results.find((r) => r.driverRef === ref)!.target ?? null;
    expect(of("1")).toEqual({ position: 2, level: "medium", met: true });
    expect(of("2")).toBeNull();
    expect(of("3")).toBeNull();
    expect(of("4")).toEqual({ position: 5, level: "easy", met: false });
  });

  it("reads the board's confidence and the pit crews, and skips values it cannot place", async () => {
    const ds = validateDataset(await f1m24Adapter.extract(wrapAsGvas(await buildSyntheticDb()), "x.sav", {}));
    expect(ds.seasons.map((s) => [s.year, s.boardConfidence])).toEqual([[2024, 64]]);
    expect(ds.extras!.pitCrews).toEqual([
      { teamRef: "1", attribute: "fatigue", value: 248.5, monthStart: 250 },
      { teamRef: "1", attribute: "wheel_gun", value: 81.25, monthStart: 80 },
      { teamRef: "2", attribute: "wheel_gun", value: 70, monthStart: null },
    ]);
  });

  it("names the career after the player's team when no name is given", async () => {
    const ds = validateDataset(await f1m24Adapter.extract(await buildSyntheticDb(), "a.sav", {}));
    expect(ds.source.name).toBe("F1 Manager 24 · Custom Squad");
  });

  it("reports when derived points disagree with the game's championship table", async () => {
    const ds = validateDataset(await f1m24Adapter.extract(await buildSyntheticDb({ wrongStandings: true }), "a.sav", {}));
    expect(ds.report?.checks).toContainEqual(expect.objectContaining({ label: "2024 driver points", passed: false, detail: expect.stringMatching(/1 of 4 drivers/) }));
  });

  it("produces the same dataset with the browser inflater", async () => {
    const file = wrapAsGvas(await buildSyntheticDb({ withSprint: true }));
    const server = await f1m24Adapter.extract(file, "a.sav", {});
    const browser = await extractF1m24(file, "a.sav", {}, { inflate: inflateWeb, openSqlite: openSqliteNode });
    expect(browser).toEqual(server);
  });

  it("fails with a schema mismatch listing what was found, instead of guessing", async () => {
    const SQL = await loadSqlJs();
    const db = new SQL.Database();
    db.run("CREATE TABLE Something (a INTEGER)");
    const bytes = db.export();
    db.close();
    const err: unknown = await f1m24Adapter.extract(bytes, "x.sav", {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SchemaMismatchError);
    expect((err as SchemaMismatchError).details[0]).toMatch(/missing Staff_BasicData/);
  });

  it("decodes names, dates and identifiers the way the game stores them", () => {
    expect(resolveLocKey("[StaffName_Forename_Male_Lewis]")).toEqual({ text: "Lewis", heuristic: true });
    expect(resolveLocKey("[STRING_LITERAL:Value=|Randy|]")).toEqual({ text: "Randy", heuristic: false });
    expect(resolveLocKey("Plain")).toEqual({ text: "Plain", heuristic: false });
    expect(gameDayToIso(45353)).toBe("2024-03-02");
    expect(gameDayToIso(0)).toBeNull();
    expect(splitCamel("UnitedArabEmirates")).toBe("United Arab Emirates");
  });
});

// Optional check against a real save that is never committed (saves are personal data):
// F1M24_SAMPLE_SAV=/path/to/file.sav npm test
const sample = process.env.F1M24_SAMPLE_SAV;
describe.skipIf(!sample || !existsSync(sample))("F1 Manager 24 adapter (real save from F1M24_SAMPLE_SAV)", () => {
  it("imports and its points match the game's own championship table", async () => {
    const ds = validateDataset(await f1m24Adapter.extract(new Uint8Array(readFileSync(sample!)), "sample.sav", {}));
    expect(ds.seasons.length).toBeGreaterThan(0);
    expect(ds.report!.checks.length).toBeGreaterThan(1);
    // An external editor can leave an older state with another date than the header says. The report names it; the mapping is not at fault.
    const about = ds.report!.editedByTool ? ds.report!.checks.filter((c) => c.label !== "Dates in the file header") : ds.report!.checks;
    expect(about.filter((c) => !c.passed)).toEqual([]);
    expect(ds.source.careerGuid).toMatch(/^[0-9A-F]{32}$/);
    expect(ds.states[0].primary).toBe(true);
  });
});
