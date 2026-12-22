import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "sql.js";
import { loadSqlJs } from "@/ingestion/platform/sqlite-node";
import { idsNamed, searchIds, withNames } from "@/components/explorer/name-match";
import { diffTable, ExplorerError, MAX_TEXT, RawExplorer } from "@/ingestion/raw/explorer";
import { diffProfiles, profileDatabase, profileTable } from "@/ingestion/raw/profile";

let a: Database;
let b: Database;
const seed = (db: Database) =>
  db.run(`
    CREATE TABLE Teams (TeamID INTEGER PRIMARY KEY, Name TEXT);
    CREATE TABLE Drivers (DriverID INTEGER PRIMARY KEY, TeamID INTEGER REFERENCES Teams(TeamID), Name TEXT, Pace REAL);
    CREATE TABLE "Odd ""name" (Note TEXT);
    CREATE TABLE Link (A INTEGER, B INTEGER, PRIMARY KEY (A, B)) WITHOUT ROWID;
    INSERT INTO Teams VALUES (1,'Red'),(2,'Blue'),(3,'100%_done');
    INSERT INTO Drivers VALUES (10,1,'Ana',88.5),(11,1,'Ben',NULL),(12,2,'Cy',80);
    INSERT INTO "Odd ""name" VALUES ('x'),(NULL);
    INSERT INTO Link VALUES (1,2),(1,3);`);

beforeAll(async () => {
  const SQL = await loadSqlJs();
  a = new SQL.Database();
  b = new SQL.Database();
  seed(a);
  seed(b);
  b.run(`UPDATE Drivers SET Pace = 89.5 WHERE DriverID = 10; INSERT INTO Drivers VALUES (13,3,'Di',70); DELETE FROM Drivers WHERE DriverID = 12`);
});
afterAll(() => {
  a.close();
  b.close();
});

describe("raw profile", () => {
  it("counts rows, nulls and distinct values, and gives a range only for numbers", () => {
    const p = profileTable(a, "Drivers");
    expect(p.rows).toBe(3);
    expect(p.columns.find((c) => c.name === "Pace")).toMatchObject({ nonNull: 2, distinct: 2, min: 80, max: 88.5, type: "REAL" });
    expect(p.columns.find((c) => c.name === "Name")).toMatchObject({ min: null, max: null, distinct: 3 });
    expect(p.columns.find((c) => c.name === "DriverID")?.pk).toBe(1);
  });
  it("never contains text from the save", () => {
    const json = JSON.stringify(profileDatabase(a));
    for (const text of ["Ana", "Red", "done"]) expect(json).not.toContain(text);
  });
  it("detects changed tables between two states, including edits that keep the row count", () => {
    const d = diffProfiles(profileDatabase(a), profileDatabase(b));
    expect(d.changed.map((t) => t.name)).toEqual(["Drivers"]);
    expect(diffProfiles(profileDatabase(a), profileDatabase(a)).changed).toEqual([]);
  });
});

describe("raw explorer", () => {
  it("pages, sorts with nulls last, filters and searches literally", () => {
    const x = new RawExplorer(a);
    expect(x.rows({ table: "Drivers", sort: { column: "Pace", dir: "desc" }, limit: 2 })).toMatchObject({ total: 3, rows: [[10, 1, "Ana", 88.5], [12, 2, "Cy", 80]] });
    expect(x.rows({ table: "Drivers", sort: { column: "Pace", dir: "asc" } }).rows.at(-1)?.[3]).toBeNull();
    expect(x.rows({ table: "Drivers", filters: [{ column: "Pace", op: "null" }] }).rows).toHaveLength(1);
    expect(x.rows({ table: "Teams", search: "%_" }).rows).toEqual([[3, "100%_done"]]);
    expect(x.rows({ table: "Link" })).toMatchObject({ total: 2, ids: [null, null] });
    expect(x.rows({ table: 'Odd "name' }).total).toBe(2);
  });
  it("finds records by the readable name of an id and opens one record", () => {
    const x = new RawExplorer(a);
    const labels = { TeamID: { "1": "Scudería Red", "2": "Blue", "3": "Blue Two" } };
    expect(idsNamed(labels, "TeamID", "scuderia")).toEqual([1]);
    expect(idsNamed(labels, "TeamID", "blue", true)).toEqual([2]);
    expect(idsNamed(labels, "TeamID", "2")).toEqual([]);
    expect(x.rows({ table: "Drivers", search: "scuderia", searchIds: searchIds(labels, "scuderia") }).rows.map((r) => r[0])).toEqual([10, 11]);
    expect(x.rows({ table: "Drivers", filters: withNames(labels, [{ column: "TeamID", op: "eq", value: "Blue" }]) }).rows.map((r) => r[0])).toEqual([12]);
    expect(x.rows({ table: "Drivers", filters: withNames(labels, [{ column: "TeamID", op: "ne", value: "Blue" }]) }).total).toBe(2);
    // Two words narrow the result: each has to fit the row, in any column.
    expect(x.rows({ table: "Drivers", search: "scuderia ben", searchIds: searchIds(labels, "scuderia ben") }).rows.map((r) => r[0])).toEqual([11]);
    expect(x.rows({ table: "Drivers", search: "scuderia nobody", searchIds: searchIds(labels, "scuderia nobody") }).total).toBe(0);
    expect(x.rows({ table: "Drivers", rowid: 11, search: "Ana" })).toMatchObject({ total: 1, rows: [[11, 1, "Ben", null]] });
  });
  it("rejects names that are not in the schema instead of putting them into SQL", () => {
    const x = new RawExplorer(a);
    expect(() => x.rows({ table: "Teams; DROP TABLE Teams" })).toThrow(ExplorerError);
    expect(() => x.rows({ table: "Teams", sort: { column: "1; --", dir: "asc" } })).toThrow(ExplorerError);
  });
  it("follows declared foreign keys in both directions", () => {
    const x = new RawExplorer(a);
    expect(x.tables().find((t) => t.name === "Drivers")?.foreignKeys).toEqual([{ from: "TeamID", table: "Teams", to: "TeamID" }]);
    expect(x.referencedBy("Teams", "TeamID", 1)).toEqual([{ table: "Drivers", column: "TeamID", value: 1, rows: 2 }]);
    expect(x.referencedBy("Teams", "TeamID", null)).toEqual([]);
  });
  it("summarises a column with its most frequent values", () => {
    expect(new RawExplorer(a).stats("Drivers", "TeamID")).toMatchObject({ nulls: 0, distinct: 2, min: 1, max: 2, top: [{ value: 1, count: 2 }, { value: 2, count: 1 }] });
  });
  it("runs read-only SQL only", () => {
    const x = new RawExplorer(a);
    expect(x.query("select count(*) as n from Drivers;").rows).toEqual([[3]]);
    expect(() => x.query("delete from Drivers")).toThrow(ExplorerError);
    expect(() => x.query("with t as (select 1) insert into Teams select 9, 'x'")).toThrow();
    expect(x.query("select DriverID from Drivers", 2)).toMatchObject({ truncated: true });
  });
  it("shortens very long text", async () => {
    const SQL = await loadSqlJs();
    const db = new SQL.Database();
    db.run("CREATE TABLE T (V TEXT)");
    db.run("INSERT INTO T VALUES (?)", ["z".repeat(MAX_TEXT + 50)]);
    expect(String(new RawExplorer(db).rows({ table: "T" }).rows[0][0]).length).toBeLessThan(MAX_TEXT + 60);
    db.close();
  });
  it("compares two states row by row on the primary key", () => {
    const d = diffTable(new RawExplorer(a), new RawExplorer(b), "Drivers");
    expect(d).toMatchObject({ key: ["DriverID"], added: 1, removed: 1, changed: 1, columns: [{ name: "Pace", changed: 1 }] });
    expect(d.sample).toEqual([{ key: [10], column: "Pace", before: 88.5, after: 89.5 }]);
    expect(d.addedRows.columns).toContain("DriverID");
    expect(d.addedRows.rows).toHaveLength(1);
    expect(diffTable(new RawExplorer(a), new RawExplorer(b), 'Odd "name').unkeyed).toBe(true);
  });
});
