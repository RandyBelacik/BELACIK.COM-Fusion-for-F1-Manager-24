/**
 * Writes src/lib/reference/f1db.json: what drivers and constructors of recent years had done in real races, season by season.
 *
 *   node scripts/build-reference.mjs <folder with the csv files of f1db> <version>
 *
 * Source: F1DB, https://github.com/f1db/f1db (CC BY 4.0). A save knows a career before its first season only as a total that
 * the game rounds and shortens, so first wins and ages need a source of their own. Only whole seasons are taken.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [folder, version] = process.argv.slice(2);
/** A driver whose last start is older cannot be in a save of the game. */
const DRIVERS_SINCE = 2010;
const TEAMS_SINCE = 2020;
/**
 * Older names the game itself counts under a later one: its record of AlphaTauri begins in 2006 and has the win of 2008. The
 * others it counts by name alone, Alfa Romeo without Sauber and Aston Martin without Force India, and so does Fusion.
 */
const BEFORE = { alphatauri: ["toro-rosso"] };

/** Fields in quotes can hold commas and doubled quotes; no field of these files holds a line break. */
const read = (name) => {
  const [head, ...lines] = readFileSync(join(folder, `f1db-${name}.csv`), "utf8").trim().split(/\r?\n/).map((line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] ?? m[2] ?? "").replaceAll('""', '"')));
  return lines.map((l) => Object.fromEntries(head.map((k, i) => [k, l[i] ?? ""])));
};
const prix = new Map(read("grands-prix").map((g) => [g.id, g.fullName]));
const results = read("races-race-results");
const sprints = read("races-sprint-race-results");
const held = new Set(results.map((r) => r.raceId));
const all = read("races").sort((a, b) => a.date.localeCompare(b.date));
const open = new Set(all.filter((r) => !held.has(r.id)).map((r) => Number(r.year)));
const until = Math.max(...all.map((r) => Number(r.year)).filter((y) => !open.has(y)));
const dates = new Map(all.map((r, i) => [r.id, i]));

/** Entered, but not on the grid. */
const NO_START = new Set(["DNQ", "DNPQ", "DNP", "DNS", "EX"]);
const tables = (file, who) => new Map(read(file).map((r) => [`${r[who]} ${r.year}`, r]));
const used = new Map();
const mark = (id) => {
  const i = dates.get(id);
  if (!used.has(i)) used.set(i, used.size);
  return i;
};
function seasonsOf(rows, points, standing, byRace) {
  const years = [...new Set(rows.map((r) => Number(r.year)))].filter((y) => y <= until).sort((a, b) => a - b);
  return years.flatMap((year) => {
    const own = rows.filter((r) => Number(r.year) === year && !NO_START.has(r.positionText)).sort((a, b) => dates.get(a.raceId) - dates.get(b.raceId));
    if (!own.length) return [];
    const races = (l) => [...new Set(l.map((r) => r.raceId))];
    const won = own.filter((r) => r.positionNumber === "1");
    const podium = own.filter((r) => r.positionNumber && Number(r.positionNumber) <= 3);
    const pole = own.filter((r) => r.polePosition === "true");
    const scored = [...own, ...points.filter((r) => Number(r.year) === year)].filter((r) => Number(r.points) > 0).sort((a, b) => dates.get(a.raceId) - dates.get(b.raceId));
    const table = standing.get(year);
    const ends = (l) => (l.length ? [mark(l[0].raceId), mark(l.at(-1).raceId)] : [-1, -1]);
    return [[
      year, byRace ? races(own).length : own.length, byRace ? races(won).length : won.length, podium.length, pole.length, own.filter((r) => r.fastestLap === "true").length,
      table?.points === "" || !table ? null : Number(table.points), Number(table?.positionNumber) || null, table?.championshipWon === "true" ? 1 : 0,
      ...ends(own), ...ends(won), ...ends(podium), ...ends(pole), ...ends(scored),
    ]];
  });
}
/**
 * One letter for each race of a season: A is first, B second and so on, small without points, x not classified, a dot when
 * nobody started. Of a constructor the better car.
 */
const calendar = Map.groupBy(all.filter((r) => Number(r.year) <= until), (r) => Number(r.year));
const letter = (l) => {
  if (!l.length) return ".";
  const at = Math.min(...l.map((r) => Number(r.positionNumber) || 99));
  if (at > 26) return "x";
  const sign = String.fromCharCode(64 + at);
  return l.some((r) => Number(r.points) > 0) ? sign : sign.toLowerCase();
};
const lettersOf = (own, year) => { const by = Map.groupBy(own, (r) => r.raceId); return calendar.get(year).map((r) => letter((by.get(r.id) ?? []).filter((q) => !NO_START.has(q.positionText)))).join(""); };
/** Whose engine a constructor ran in each season. */
const motors = new Map(read("engine-manufacturers").map((m) => [m.id, m.name]));
const powered = Map.groupBy(read("seasons-entrants-engines"), (r) => `${r.constructorId} ${r.year}`);
const called = new Map(read("constructors").map((t) => [t.id, t.name]));
const build = (list, key, file, since, byRace, head, also = []) => {
  const standing = tables(file, key);
  const rows = Map.groupBy(results, (r) => r[key]);
  const extra = Map.groupBy(sprints, (r) => r[key]);
  return Object.fromEntries(list.flatMap((d) => {
    const own = rows.get(d.id) ?? [];
    if (!also.includes(d.id) && !own.some((r) => Number(r.year) >= since && !NO_START.has(r.positionText))) return [];
    const seasons = seasonsOf(own, extra.get(d.id) ?? [], { get: (y) => standing.get(`${d.id} ${y}`) }, byRace);
    // For whom a driver started in each of these seasons, in the order of the races; for a constructor, its engines.
    const teams = byRace ? [seasons.map(([y]) => [...new Set((powered.get(`${d.id} ${y}`) ?? []).map((r) => motors.get(r.engineManufacturerId)))].join(", "))] : [seasons.map(([y]) => [...new Set(own.filter((r) => Number(r.year) === y && !NO_START.has(r.positionText)).map((r) => called.get(r.constructorId)))].join(", "))];
    return seasons.length ? [[d.id, [...head(d), ...teams, seasons.map(([y]) => lettersOf(own, y)), seasons]]] : [];
  }));
};
const drivers = build(read("drivers"), "driverId", "seasons-driver-standings", DRIVERS_SINCE, false, (d) => [d.name, d.lastName, d.dateOfBirth]);
const teams = build(read("constructors"), "constructorId", "seasons-constructor-standings", TEAMS_SINCE, true, (d) => [d.name], Object.values(BEFORE).flat());

// The names of all races of the years in which somebody of the lists raced.
const raced = [...new Set([...Object.values(drivers), ...Object.values(teams)].flatMap((d) => d.at(-1).map(([y]) => y)))].sort((a, b) => a - b);

// Only the races that are named are kept, in the order they were held.
const order = [...used.keys()].sort((a, b) => a - b);
const at = new Map(order.map((k, i) => [k, i]));
const small = (o) => Object.fromEntries(Object.entries(o).map(([id, v]) => [id, v.with(-1, v.at(-1).map((s) => [...s.slice(0, 9), ...s.slice(9).map((k) => (k < 0 ? -1 : at.get(k)))]))]));
const out = { source: "F1DB, https://github.com/f1db/f1db, CC BY 4.0", version, until, races: order.map((i) => [all[i].date, prix.get(all[i].grandPrixId)]), calendar: Object.fromEntries(raced.map((y) => [y, calendar.get(y).map((r) => prix.get(r.grandPrixId).replace(/ Grand Prix$/, ""))])), before: BEFORE, drivers: small(drivers), teams: small(teams) };
const line = (o) => Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n");
writeFileSync(new URL("../src/lib/reference/f1db.json", import.meta.url), `{\n  "source": ${JSON.stringify(out.source)},\n  "version": ${JSON.stringify(version)},\n  "until": ${until},\n  "races": ${JSON.stringify(out.races)},\n  "calendar": ${JSON.stringify(out.calendar)},\n  "before": ${JSON.stringify(out.before)},\n  "drivers": {\n${line(out.drivers)}\n  },\n  "teams": {\n${line(out.teams)}\n  }\n}\n`);
console.log(`${Object.keys(drivers).length} drivers, ${Object.keys(teams).length} constructors, ${order.length} races, until ${until}`);
