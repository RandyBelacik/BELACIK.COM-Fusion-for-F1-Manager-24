/**
 * Builds SYNTHETIC test files. They are not real saves: they reproduce the container properties the
 * unpacker relies on (GVAS magic, zlib stream, SQLite database) and a small subset of the table
 * layout verified on a real F1 Manager 24 save (see src/ingestion/adapters/f1m24/mapping.ts),
 * including the traps found there: F2/F3 rows, sprint-shootout qualifying, pre-career history,
 * unpadded dates, literal and localisation-key names.
 */
import { deflateSync } from "node:zlib";
import { loadSqlJs } from "@/ingestion/platform/sqlite-node";

export async function buildSyntheticDb(opts: { withSprint?: boolean; wrongStandings?: boolean; /** Name of the track 10 and of the track 20, as a mod may write them. */ tracks?: [string, string] } = {}): Promise<Uint8Array> {
  const SQL = await loadSqlJs();
  const db = new SQL.Database();
  db.run(`
    CREATE TABLE Countries (CountryID INTEGER PRIMARY KEY, Name TEXT, EnumName TEXT);
    CREATE TABLE Staff_BasicData (StaffID INTEGER PRIMARY KEY, FirstName TEXT, LastName TEXT, CountryID INTEGER, DOB_ISO TEXT);
    CREATE TABLE Staff_DriverData (StaffID INTEGER PRIMARY KEY, DriverCode TEXT, LastKnownDriverNumber INTEGER);
    CREATE TABLE Teams (Formula INTEGER, TeamID INTEGER PRIMARY KEY, TeamName TEXT, TeamNameLocKey TEXT, CountryID INTEGER);
    CREATE TABLE Teams_Colours (ColourID INTEGER PRIMARY KEY, TeamID INTEGER, Colour INTEGER);
    CREATE TABLE Player (FirstName TEXT, LastName TEXT, TeamID INTEGER, FirstGameDay INTEGER);
    CREATE TABLE Races (RaceID INTEGER PRIMARY KEY, SeasonID INTEGER, Day INTEGER, TrackID INTEGER, State INTEGER, WeekendType INTEGER);
    CREATE TABLE Races_Tracks (TrackID INTEGER PRIMARY KEY, Name TEXT, CountryID INTEGER);
    CREATE TABLE Races_Results (Season INTEGER, RaceID INTEGER, FinishingPos INTEGER, DriverID INTEGER, TeamID INTEGER, Laps INTEGER, FastestLap REAL, Points INTEGER, DNF INTEGER, StartingPos INTEGER);
    CREATE TABLE Races_QualifyingResults (SeasonID INTEGER, RaceID INTEGER, QualifyingStage INTEGER, SprintShootout INTEGER, FinishingPos INTEGER, DriverID INTEGER, TeamID INTEGER, FastestLap REAL, RaceFormula INTEGER);
    CREATE TABLE Races_DriverStandings (SeasonID INTEGER, DriverID INTEGER, Points INTEGER, Position INTEGER, RaceFormula INTEGER);
    ${opts.withSprint ? "CREATE TABLE Races_SprintResults (SeasonID INTEGER, RaceID INTEGER, FinishingPos INTEGER, DriverID INTEGER, TeamID INTEGER, DNF INTEGER, LapCount INTEGER, RaceFormula INTEGER, ChampionshipPoints INTEGER);" : ""}
  `);
  db.run(`INSERT INTO Countries VALUES (1,'[Nationality_Testland]','UnitedTestland'),(2,'[Nationality_Exampleland]','Exampleland')`);
  db.run(`INSERT INTO Staff_BasicData VALUES
    (1,'[StaffName_Forename_Male_Alpha]','[StaffName_Surname_One]',1,'1999-1-1'),
    (2,'[STRING_LITERAL:Value=|Beta|]','[STRING_LITERAL:Value=|Two Words|]',2,'2000-02-02'),
    (3,'Gamma','Three',1,NULL),
    (4,'Delta','Four',2,NULL),
    (99,'Reserve','Unused',1,NULL)`);
  db.run(`INSERT INTO Staff_DriverData VALUES (1,'[STRING_LITERAL:Value=|ALP|]',11),(2,'[STRING_LITERAL:Value=|1ST|]',22),(3,NULL,33),(4,NULL,0),(99,NULL,99)`);
  db.run(`INSERT INTO Teams VALUES (1,1,'Team A','[TeamName_F1_TeamA]',1),(1,2,'CustomTeam','[STRING_LITERAL:Value=|Custom Squad|]',2),(2,3,'F2 Team','[TeamName_F2_Team]',NULL)`);
  db.run(`INSERT INTO Teams_Colours VALUES (5,1,4293394477),(6,1,4278190080),(7,2,4278255360)`);
  db.run(`INSERT INTO Player VALUES ('Test','Principal',2,45340)`);
  db.run(`INSERT INTO Races_Tracks VALUES (10,?,1),(20,?,2)`, opts.tracks ?? ["Bahrain", "SomeNewTrack"]);
  // 400 = pre-career history; in 2024 the day order differs from the RaceID order; 502 not yet run.
  db.run(`INSERT INTO Races VALUES (400,2023,45000,10,2,0),(501,2024,45380,20,2,1),(500,2024,45353,10,2,0),(502,2024,45400,10,0,0)`);
  db.run(`INSERT INTO Races_Results VALUES
    (2023,400,1,1,1,57,90.5,25,0,1),(2023,400,2,2,1,57,91.0,18,0,2),
    (2024,500,1,1,1,57,91.2,25,0,2),(2024,500,2,2,1,57,90.9,18,0,1),(2024,500,3,3,2,57,92.0,15,0,3),(2024,500,4,4,2,12,95.0,0,1,4),
    (2024,500,5,99,3,57,0,0,0,5),
    (2024,501,1,3,2,50,80.0,25,0,1),(2024,501,2,2,1,50,80.5,18,0,3),(2024,501,3,1,1,50,81.0,15,0,2),(2024,501,4,4,2,50,0,12,0,4)`);
  db.run(`INSERT INTO Races_QualifyingResults VALUES
    (2024,500,1,0,3,1,1,92.1,1),(2024,500,1,0,1,2,1,91.5,1),(2024,500,1,0,2,3,2,91.9,1),(2024,500,1,0,4,4,2,93.8,1),
    (2024,500,2,0,2,1,1,91.0,1),(2024,500,2,0,1,2,1,90.8,1),(2024,500,2,0,3,3,2,0,1),
    (2024,500,1,0,1,99,3,85.0,2),
    (2024,501,1,1,1,4,2,79.0,1),
    (2024,501,1,0,1,3,2,79.5,1),(2024,501,1,0,2,1,1,79.6,1),(2024,501,1,0,3,2,1,79.7,1),(2024,501,1,0,4,4,2,79.8,1)`);
  const extra = opts.withSprint ? [8, 7, 6, 0] : [0, 0, 0, 0];
  const standings = [25 + 15 + extra[0], 18 + 18 + extra[1], 15 + 25 + extra[2], 12 + extra[3]];
  if (opts.wrongStandings) standings[0] += 1;
  db.run(`INSERT INTO Races_DriverStandings VALUES (2024,1,${standings[0]},1,1),(2024,2,${standings[1]},3,1),(2024,3,${standings[2]},2,1),(2024,4,${standings[3]},4,1),(2024,99,30,1,2),(2023,1,999,1,1)`);
  if (opts.withSprint) {
    db.run(`INSERT INTO Races_SprintResults VALUES (2024,501,1,1,1,0,19,1,8),(2024,501,2,2,1,0,19,1,7),(2024,501,3,3,2,0,19,1,6),(2024,501,4,4,2,1,3,1,0),(2024,501,1,99,3,0,20,2,10)`);
  }
  // Driver 1: medium target met, driver 2: two chosen (ambiguous), driver 3: none chosen.
  db.run(`CREATE TABLE Sponsorship_RaceBonuses (DriverID INTEGER, RaceID INTEGER, Difficulty INTEGER, Position INTEGER, Selected INTEGER, Achieved INTEGER);
    INSERT INTO Sponsorship_RaceBonuses VALUES (1,500,0,1,0,0),(1,500,1,2,1,1),(1,500,2,4,0,0),(2,500,0,1,1,0),(2,500,1,3,1,1),(3,500,1,3,0,0),(4,500,2,5,1,0)`);
  // Confidence of a season before the career, of the career's season, and one out of range; attributes with an unknown code and team.
  db.run(`CREATE TABLE Board_Confidence (Season INTEGER, Confidence INTEGER);
    INSERT INTO Board_Confidence VALUES (2023,50),(2024,64),(2025,900);
    CREATE TABLE Staff_Enum_PerformanceStatTypes (Value INTEGER, Name TEXT);
    INSERT INTO Staff_Enum_PerformanceStatTypes VALUES (38,'Fatigue'),(40,'WheelGun');
    CREATE TABLE Staff_PitCrew_PerformanceStats (TeamID INTEGER, StatID INTEGER, Val REAL, MonthStartVal REAL);
    INSERT INTO Staff_PitCrew_PerformanceStats VALUES (1,38,248.5,250),(1,40,81.25,80),(2,40,70,NULL),(2,99,10,10),(777,40,50,50)`);
  const bytes = db.export();
  db.close();
  return bytes;
}

/** Wraps bytes as: "GVAS" + filler header + zlib(stream) + trailer. */
export function wrapAsGvas(payload: Uint8Array): Buffer {
  const header = Buffer.concat([Buffer.from("GVAS", "latin1"), Buffer.alloc(64, 0x11), Buffer.from([0x78, 0x00, 0x78, 0x9c, 0xff, 0xff])]);
  return Buffer.concat([header, deflateSync(Buffer.concat([Buffer.alloc(12, 0), payload])), Buffer.from("TRAILER")]);
}
