/**
 * Builds SYNTHETIC test files. These are not real F1 Manager 24 saves: they reproduce only the
 * container properties the unpacker relies on (GVAS magic, zlib stream, SQLite database) and the
 * hypothesised table layout in src/ingestion/adapters/f1m24/mapping.ts.
 */
import { deflateSync } from "node:zlib";
import { loadSqlJs } from "@/ingestion/sqlite";

export async function buildSyntheticDb(opts: { withSprint?: boolean; withFormula?: boolean } = {}): Promise<Uint8Array> {
  const SQL = await loadSqlJs();
  const db = new SQL.Database();
  db.run(`
    CREATE TABLE Staff_BasicData (StaffID INTEGER PRIMARY KEY, FirstName TEXT, LastName TEXT, Nationality TEXT, DOB_ISO TEXT);
    CREATE TABLE Staff_DriverData (StaffID INTEGER PRIMARY KEY, Number INTEGER);
    CREATE TABLE Teams (TeamID INTEGER PRIMARY KEY, TeamName TEXT, Nationality TEXT);
    CREATE TABLE Races (RaceID INTEGER PRIMARY KEY, SeasonID INTEGER, TrackID INTEGER, Day INTEGER);
    CREATE TABLE Races_Tracks (TrackID INTEGER PRIMARY KEY, Name TEXT, Country TEXT);
    CREATE TABLE Races_Results (Season INTEGER, RaceID INTEGER, DriverID INTEGER, TeamID INTEGER, FinishingPos INTEGER, Points REAL, DNF INTEGER, StartingPos INTEGER, Laps INTEGER ${opts.withFormula ? ", Formula INTEGER" : ""});
    CREATE TABLE Races_QualifyingResults (SeasonID INTEGER, RaceID INTEGER, DriverID INTEGER, TeamID INTEGER, FinishingPos INTEGER, QualifyingStage INTEGER);
    ${opts.withSprint ? "CREATE TABLE Races_SprintResults (SeasonID INTEGER, RaceID INTEGER, DriverID INTEGER, FinishingPos INTEGER, ChampionshipPoints REAL, DNF INTEGER);" : ""}
  `);
  db.run(`INSERT INTO Staff_BasicData VALUES
    (1,'[StaffName_Forename_Male_Alpha]','[StaffName_Surname_One]','Testland','1999-01-01'),
    (2,'Beta','Two','Exampleland','2000-02-02'),
    (3,'Gamma','Three','Testland',NULL),
    (4,'Delta','Four','Exampleland',NULL),
    (99,'Reserve','Unused','Testland',NULL)`);
  db.run(`INSERT INTO Staff_DriverData VALUES (1,11),(2,22),(3,33),(4,44),(99,99)`);
  db.run(`INSERT INTO Teams VALUES (1,'Team A','Testland'),(2,'Team B','Exampleland'),(3,'Unused team',NULL)`);
  db.run(`INSERT INTO Races_Tracks VALUES (10,'Circuit Ten','Testland'),(20,'Circuit Twenty','Exampleland')`);
  // Season 2024: two races (day ordering reversed vs RaceID), second not yet run.
  db.run(`INSERT INTO Races VALUES (501,2024,20,200),(500,2024,10,100),(502,2024,10,300)`);
  const f = opts.withFormula ? ",1" : "";
  db.run(`INSERT INTO Races_Results VALUES
    (2024,500,1,1,1,25,0,2,50${f}),(2024,500,2,1,2,18,0,1,50${f}),(2024,500,3,2,3,15,0,3,50${f}),(2024,500,4,2,0,0,1,4,12${f}),
    (2024,501,3,2,1,25,0,1,57${f}),(2024,501,2,1,2,18,0,3,57${f}),(2024,501,1,1,3,15,0,2,57${f}),(2024,501,4,2,4,12,0,4,57${f})`);
  if (opts.withFormula) db.run(`INSERT INTO Races_Results VALUES (2024,500,99,3,1,25,0,1,30,2)`);
  db.run(`INSERT INTO Races_QualifyingResults VALUES
    (2024,500,1,1,4,1),(2024,500,1,1,2,2),(2024,500,2,1,1,2),(2024,500,3,2,3,2),(2024,500,4,2,4,1),
    (2024,501,3,2,1,1),(2024,501,1,1,2,1),(2024,501,2,1,3,1),(2024,501,4,2,4,1)`);
  if (opts.withSprint) db.run(`INSERT INTO Races_SprintResults VALUES (2024,501,1,1,8,0),(2024,501,2,2,7,0),(2024,501,3,3,6,0),(2024,501,4,0,0,1)`);
  const bytes = db.export();
  db.close();
  return bytes;
}

/** Wraps bytes as: "GVAS" + filler header + zlib(stream) + trailer. */
export function wrapAsGvas(payload: Uint8Array): Buffer {
  const header = Buffer.concat([Buffer.from("GVAS", "latin1"), Buffer.alloc(64, 0x11), Buffer.from([0x78, 0x00, 0x78, 0x9c, 0xff, 0xff])]);
  return Buffer.concat([header, deflateSync(Buffer.concat([Buffer.alloc(12, 0), payload])), Buffer.from("TRAILER")]);
}
