/**
 * DEMO CAREER (development fixture). Generates a deterministic, entirely fictional championship, so visitors can try
 * every page without a save, and tests and public screenshots never need a real one.
 *
 * Every driver and team name here is invented. The data source is stored with kind 'dev_fixture'
 * and the UI marks it as fictional wherever it appears.
 * Venue names are real-world Grand Prix locations used only as calendar labels.
 */
import type { CanonicalDatasetInput } from "../canonical";
import { addDetails } from "./dev-fixture-details";

export const FIXTURE_SOURCE_SLUG = "dev-fixture";

const TEAMS = [
  { ref: "T01", name: "Halcyon Racing", nationality: "United Kingdom", color: "#3685FF", pace: 0.95 },
  { ref: "T02", name: "Vantor GP", nationality: "Italy", color: "#EF626C", pace: 0.92 },
  { ref: "T03", name: "Kestrel Motorsport", nationality: "Germany", color: "#42C8D5", pace: 0.9 },
  { ref: "T04", name: "Nordlicht Racing", nationality: "Austria", color: "#E8B45C", pace: 0.86 },
  { ref: "T05", name: "Aurex Racing", nationality: "France", color: "#9B7BFF", pace: 0.82 },
  { ref: "T06", name: "Meridian GP", nationality: "United States", color: "#36C98F", pace: 0.8 },
  { ref: "T07", name: "Solvane Racing", nationality: "Switzerland", color: "#F08A4B", pace: 0.77 },
  { ref: "T08", name: "Corsa Ardente", nationality: "Italy", color: "#D9D9D9", pace: 0.75 },
  { ref: "T09", name: "Brightwater Motorsport", nationality: "United Kingdom", color: "#5EA3A3", pace: 0.72 },
  { ref: "T10", name: "Takumi Racing", nationality: "Japan", color: "#C25B9A", pace: 0.7 },
];

const DRIVERS: { ref: string; first: string; last: string; abbr: string; nat: string; dob: string; num: number; skill: number }[] = [
  { ref: "D01", first: "Elias", last: "Marrow", abbr: "MAR", nat: "United Kingdom", dob: "1998-03-14", num: 7, skill: 0.95 },
  { ref: "D02", first: "Teo", last: "Valcourt", abbr: "VAL", nat: "France", dob: "2001-07-02", num: 21, skill: 0.9 },
  { ref: "D03", first: "Mattia", last: "Brenna", abbr: "BRE", nat: "Italy", dob: "1996-11-19", num: 11, skill: 0.92 },
  { ref: "D04", first: "Jonas", last: "Ekdahl", abbr: "EKD", nat: "Sweden", dob: "2000-01-27", num: 33, skill: 0.88 },
  { ref: "D05", first: "Rafael", last: "Quiroga", abbr: "QUI", nat: "Argentina", dob: "1999-05-09", num: 5, skill: 0.91 },
  { ref: "D06", first: "Lukas", last: "Hartmann", abbr: "HAR", nat: "Germany", dob: "1997-09-30", num: 18, skill: 0.86 },
  { ref: "D07", first: "Noah", last: "Kerrigan", abbr: "KER", nat: "Ireland", dob: "2002-02-11", num: 27, skill: 0.84 },
  { ref: "D08", first: "Felix", last: "Aumann", abbr: "AUM", nat: "Austria", dob: "1995-06-21", num: 9, skill: 0.87 },
  { ref: "D09", first: "Hugo", last: "Lindqvist", abbr: "LIN", nat: "Finland", dob: "2003-04-03", num: 40, skill: 0.83 },
  { ref: "D10", first: "Adrien", last: "Moreau", abbr: "MOR", nat: "France", dob: "1998-12-12", num: 14, skill: 0.85 },
  { ref: "D11", first: "Caleb", last: "Whitford", abbr: "WHI", nat: "United States", dob: "2000-08-18", num: 2, skill: 0.8 },
  { ref: "D12", first: "Diego", last: "Salcedo", abbr: "SAL", nat: "Mexico", dob: "1997-10-07", num: 30, skill: 0.82 },
  { ref: "D13", first: "Yannick", last: "Brändli", abbr: "BRA", nat: "Switzerland", dob: "2001-03-25", num: 77, skill: 0.79 },
  { ref: "D14", first: "Oskar", last: "Nowak", abbr: "NOW", nat: "Poland", dob: "1999-01-15", num: 61, skill: 0.81 },
  { ref: "D15", first: "Luca", last: "Ferrandi", abbr: "FER", nat: "Italy", dob: "2002-06-28", num: 16, skill: 0.78 },
  { ref: "D16", first: "Marek", last: "Hudák", abbr: "HUD", nat: "Slovakia", dob: "2000-09-04", num: 24, skill: 0.83 },
  { ref: "D17", first: "Samuel", last: "Okafor", abbr: "OKA", nat: "Nigeria", dob: "2003-11-11", num: 12, skill: 0.77 },
  { ref: "D18", first: "Ethan", last: "Calloway", abbr: "CAL", nat: "Australia", dob: "1996-04-17", num: 3, skill: 0.8 },
  { ref: "D19", first: "Kaito", last: "Mori", abbr: "MRI", nat: "Japan", dob: "2001-12-01", num: 22, skill: 0.79 },
  { ref: "D20", first: "Bruno", last: "Teixeira", abbr: "TEI", nat: "Brazil", dob: "1998-02-08", num: 19, skill: 0.76 },
  // Reserve who replaces D17 at T09 from round 7 of 2025 (exercises historical team affiliation).
  { ref: "D21", first: "Ivo", last: "Petrović", abbr: "PET", nat: "Croatia", dob: "2004-05-22", num: 50, skill: 0.75 },
];

const CALENDAR = [
  { ref: "C01", name: "Bahrain Grand Prix", circuit: "Bahrain International Circuit", country: "Bahrain", month: 3, day: 2, sprint: false },
  { ref: "C02", name: "Australian Grand Prix", circuit: "Albert Park Circuit", country: "Australia", month: 3, day: 16, sprint: false },
  { ref: "C03", name: "Chinese Grand Prix", circuit: "Shanghai International Circuit", country: "China", month: 4, day: 6, sprint: true },
  { ref: "C04", name: "Spanish Grand Prix", circuit: "Circuit de Barcelona-Catalunya", country: "Spain", month: 5, day: 4, sprint: false },
  { ref: "C05", name: "Monaco Grand Prix", circuit: "Circuit de Monaco", country: "Monaco", month: 5, day: 25, sprint: false },
  { ref: "C06", name: "Austrian Grand Prix", circuit: "Red Bull Ring", country: "Austria", month: 6, day: 29, sprint: true },
  { ref: "C07", name: "British Grand Prix", circuit: "Silverstone Circuit", country: "United Kingdom", month: 7, day: 6, sprint: false },
  { ref: "C08", name: "Belgian Grand Prix", circuit: "Circuit de Spa-Francorchamps", country: "Belgium", month: 7, day: 27, sprint: true },
  { ref: "C09", name: "Italian Grand Prix", circuit: "Autodromo Nazionale Monza", country: "Italy", month: 9, day: 7, sprint: false },
  { ref: "C10", name: "Japanese Grand Prix", circuit: "Suzuka International Racing Course", country: "Japan", month: 9, day: 28, sprint: false },
  { ref: "C11", name: "United States Grand Prix", circuit: "Circuit of the Americas", country: "United States", month: 10, day: 19, sprint: true },
  { ref: "C12", name: "Abu Dhabi Grand Prix", circuit: "Yas Marina Circuit", country: "United Arab Emirates", month: 12, day: 7, sprint: false },
];

const RACE_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const SPRINT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1];

/** Mulberry32: tiny deterministic PRNG so fixture output is stable across runs. */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lineup(year: number, round: number): [string, string][] {
  // [teamRef, driverRef] pairs; two drivers per team.
  const base: [string, string][] = [
    ["T01", "D01"], ["T01", "D02"], ["T02", "D03"], ["T02", "D04"], ["T03", "D05"], ["T03", "D06"],
    ["T04", "D07"], ["T04", "D08"], ["T05", "D09"], ["T05", "D10"], ["T06", "D11"], ["T06", "D12"],
    ["T07", "D13"], ["T07", "D14"], ["T08", "D15"], ["T08", "D16"], ["T09", "D17"], ["T09", "D18"],
    ["T10", "D19"], ["T10", "D20"],
  ];
  if (year === 2025) {
    // Off-season transfer: D08 and D16 swap seats for 2025.
    for (const pair of base) {
      if (pair[1] === "D08") pair[1] = "D16";
      else if (pair[1] === "D16") pair[1] = "D08";
    }
    if (round >= 7) for (const pair of base) if (pair[1] === "D17") pair[1] = "D21";
  }
  return base;
}

export function buildDevFixture(): CanonicalDatasetInput {
  const rand = prng(20240302);
  const teamPace = new Map(TEAMS.map((t) => [t.ref, t.pace]));
  const skill = new Map(DRIVERS.map((d) => [d.ref, d.skill]));
  const seasons: CanonicalDatasetInput["seasons"] = [];

  for (const [year, completedRounds] of [[2024, 12], [2025, 8]] as const) {
    const races: CanonicalDatasetInput["seasons"][number]["races"] = [];
    CALENDAR.forEach((c, i) => {
      const round = i + 1;
      const completed = round <= completedRounds;
      const entry = lineup(year, round);
      const perf = (teamRef: string, driverRef: string, noise: number) =>
        0.6 * (teamPace.get(teamRef) ?? 0.7) + 0.4 * (skill.get(driverRef) ?? 0.7) + noise * (rand() - 0.5);

      const qualifying = completed
        ? entry
            .map(([teamRef, driverRef]) => ({ teamRef, driverRef, s: perf(teamRef, driverRef, 0.12) }))
            .sort((a, b) => b.s - a.s)
            .map((q, idx) => ({ driverRef: q.driverRef, teamRef: q.teamRef, position: idx + 1, bestLapMs: Math.round(80000 + idx * 140 + rand() * 120) }))
        : [];
      const grid = new Map(qualifying.map((q) => [q.driverRef, q.position]));

      const session = (kind: "race" | "sprint") => {
        const table = kind === "race" ? RACE_POINTS : SPRINT_POINTS;
        const dnfChance = kind === "race" ? 0.07 : 0.03;
        const runners = entry.map(([teamRef, driverRef]) => ({
          teamRef,
          driverRef,
          dnf: rand() < dnfChance,
          s: perf(teamRef, driverRef, 0.18) - 0.004 * (grid.get(driverRef) ?? 10),
        }));
        const finishers = runners.filter((r) => !r.dnf).sort((a, b) => b.s - a.s);
        const fastest = kind === "race" ? finishers[Math.floor(rand() * Math.min(5, finishers.length))]?.driverRef : undefined;
        return [
          ...finishers.map((r, idx) => ({
            session: kind,
            driverRef: r.driverRef,
            teamRef: r.teamRef,
            gridPosition: grid.get(r.driverRef) ?? null,
            finishPosition: idx + 1,
            status: "finished" as const,
            points: table[idx] ?? 0,
            lapsCompleted: kind === "race" ? 57 : 19,
            fastestLap: r.driverRef === fastest,
          })),
          ...runners
            .filter((r) => r.dnf)
            .map((r) => ({
              session: kind,
              driverRef: r.driverRef,
              teamRef: r.teamRef,
              gridPosition: grid.get(r.driverRef) ?? null,
              finishPosition: null,
              status: "dnf" as const,
              points: 0,
              lapsCompleted: Math.floor(rand() * (kind === "race" ? 50 : 15)),
              fastestLap: false,
            })),
        ];
      };

      races.push({
        ref: `${year}-${c.ref}`,
        round,
        name: c.name,
        country: c.country,
        circuitRef: c.ref,
        raceDate: `${year}-${String(c.month).padStart(2, "0")}-${String(c.day).padStart(2, "0")}`,
        hasSprint: c.sprint,
        completed,
        qualifying,
        results: completed ? [...(c.sprint ? session("sprint") : []), ...session("race")] : [],
      });
    });
    seasons.push({ year, status: completedRounds === CALENDAR.length ? "completed" : "in_progress", races });
  }

  return addDetails({
    source: { slug: FIXTURE_SOURCE_SLUG, name: "Demo career (fictional)", game: "fixture", kind: "dev_fixture" },
    drivers: DRIVERS.map((d) => ({
      ref: d.ref,
      firstName: d.first,
      lastName: d.last,
      abbreviation: d.abbr,
      nationality: d.nat,
      dateOfBirth: d.dob,
      racingNumber: d.num,
    })),
    teams: TEAMS.map(({ ref, name, nationality, color }) => ({ ref, name, nationality, color })),
    circuits: CALENDAR.map((c) => ({ ref: c.ref, name: c.circuit, country: c.country })),
    seasons,
    warnings: ["Demo career: all drivers, teams and results are fictional."],
  });
}
