/**
 * Session details, contracts, money and parts for the fictional demo career, so that every page can be tried without
 * a save. Everything here is invented and deterministic; it uses its own random stream, so the results in
 * dev-fixture.ts do not depend on it. As in a real save, session details exist for the current season only.
 */
import { PIT_STOP_STAGES, STAFF_ROLES, type CanonicalDatasetInput } from "../canonical";

type Dataset = CanonicalDatasetInput;
type Race = Dataset["seasons"][number]["races"][number];
type Extras = NonNullable<Dataset["extras"]>;

const AS_OF = "2025-07-28";
const EARLIER = ["2025-03-01", "2025-05-26"];
const LEDGER_FROM = "2025-01-01";
const PLAYER_TEAM = "T04";
/** Circuit → lap length against an 80 s lap, race laps, length in km, layout. */
const TRACK: Record<string, [number, number, number, "balanced" | "downforce" | "power"]> = {
  C01: [1.12, 57, 5.412, "power"], C02: [0.95, 58, 5.278, "balanced"], C03: [1.16, 56, 5.451, "balanced"], C04: [0.9, 66, 4.657, "downforce"],
  C05: [0.88, 78, 3.337, "downforce"], C06: [0.8, 71, 4.318, "balanced"], C07: [1.08, 52, 5.891, "power"], C08: [1.33, 44, 7.004, "power"],
  C09: [1.0, 53, 5.793, "power"], C10: [1.11, 53, 5.807, "balanced"], C11: [1.18, 56, 5.513, "balanced"], C12: [1.04, 58, 5.281, "balanced"],
};
const DRIVER_ATTRIBUTES = ["cornering", "braking", "control", "smoothness", "adaptability", "overtaking", "defence", "acceleration", "accuracy"];
/** Attributes a driver gains (or loses) between two states. */
const GROWTH = [4, 1, -2, 3, 0, 2, -1];
const FACILITIES = ["Car Part Test Centre", "CFD Simulator", "Design Centre", "Factory", "Hospitality Area", "Race Simulator", "Suspension Simulator", "Team Hub", "Weather Centre", "Wind Tunnel"];
const PARTS: Record<string, string[]> = {
  front_wing: ["low_speed_downforce", "med_speed_downforce", "high_speed_downforce", "air_flow_front", "durability"],
  rear_wing: ["low_speed_downforce", "med_speed_downforce", "high_speed_downforce", "drag_reduction", "drs_delta", "durability"],
  side_pods: ["air_flow_front", "air_flow_middle", "engine_cooling", "drag_reduction", "durability"],
  floor: ["low_speed_downforce", "med_speed_downforce", "high_speed_downforce", "drag_reduction", "durability"],
  suspension: ["low_speed_downforce", "med_speed_downforce", "air_flow_front", "drag_reduction", "durability"],
  body: ["air_flow_middle", "engine_cooling", "drag_reduction", "durability"],
};
const STAFF_FIRST = ["Anouk", "Bram", "Clara", "Dario", "Edda", "Farid", "Greta", "Henrik", "Ines", "Joris", "Katja", "Leif", "Mira", "Nils", "Orla", "Pavel", "Quinn", "Rosa", "Sven", "Tilda"];
const STAFF_LAST = ["Almqvist", "Bertrand", "Castellan", "Dreyer", "Eastwick", "Fontane", "Grauer", "Holloway", "Ivarsson", "Jurado", "Kowalik", "Lachmann", "Marchetti", "Nyberg", "Ostrander", "Pellegrin", "Rasch", "Sorokin", "Thornbury", "Vesely"];

function stream(seed: number) {
  let a = seed;
  const next = () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  /** Bell-shaped around zero, about −1 to 1. */
  const spread = () => (next() + next() + next()) / 1.5 - 1;
  return { next, int, spread };
}
const step = (value: number, unit: number) => Math.round(value / unit) * unit;

export function addDetails(ds: Dataset): Dataset {
  const r = stream(77_2025);
  const rank = new Map(ds.teams.map((t, i) => [t.ref, i]));
  for (const c of ds.circuits) {
    const [, raceLaps, lengthKm, layout] = TRACK[c.ref];
    Object.assign(c, { raceLaps, lengthKm, layout });
  }
  for (const season of ds.seasons) for (const race of season.races) if (race.completed) addTimes(race, r);
  const current = ds.seasons.at(-1)!;
  current.rules = {
    racePoints: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], sprintPoints: [8, 7, 6, 5, 4, 3, 2, 1], sprintAssumed: false, fastestLapPoint: false, polePoint: false, doubleLastRace: false,
    spendingCap: 135_000_000, engineLimit: 4, ersLimit: 3, gearboxLimit: 4,
  };
  const run = current.races.filter((x) => x.completed);
  for (const race of run) addSessions(race, r, rank);

  const lastRace = run.at(-1)!;
  const seats = lastRace.results.filter((x) => x.session === "race").map((x) => ({ driverRef: x.driverRef, teamRef: x.teamRef })).sort((a, b) => a.teamRef.localeCompare(b.teamRef) || a.driverRef.localeCompare(b.driverRef));
  const reserve = ds.drivers.filter((d) => !seats.some((s) => s.driverRef === d.ref));

  const profiles: NonNullable<Extras["driverProfiles"]> = ds.drivers.map((d, i) => {
    const level = 93 - i * 1.1;
    return {
      driverRef: d.ref, marketability: Math.round(90 - i * 2 + r.spread() * 12), aggression: r.int(35, 80), improvability: Math.max(0, Math.round((2003 - Number(d.dateOfBirth!.slice(0, 4))) * -9 + 60)),
      retirementAge: r.int(37, 42), retired: false, superLicence: true, mentality: r.int(35, 85),
      attributes: DRIVER_ATTRIBUTES.map((key) => ({ key, value: Math.min(99, Math.round(level + r.spread() * 9)), max: 100 })),
    };
  });
  const contracts: NonNullable<Extras["contracts"]> = [
    ...seats.map((s, i) => ({ ...s, positionInTeam: (i % 2) + 1, startDate: "2024-01-01", endSeason: 2025 + r.int(0, 3), salary: step(22e6 * 0.86 ** i + 6e5, 1e5), raceBonus: step(4e5 * 0.9 ** i, 1e4), raceBonusTargetPosition: Math.min(10, i + 1) })),
    ...reserve.map((d) => ({ driverRef: d.ref, teamRef: "T09", positionInTeam: 3, startDate: "2024-01-01", endSeason: 2025, salary: 400_000 })),
  ];
  const staff: NonNullable<Extras["staff"]> = [];
  ds.teams.forEach((t, ti) => {
    for (const [k, role] of [...STAFF_ROLES, "race_engineer" as const].entries()) {
      const n = staff.length;
      const keys = role === "race_engineer" ? ["feedback", "composure", "friendliness"] : role === "technical_chief" ? ["front_wing_and_nose", "rear_wing", "side_pods", "floor_and_diffuser", "suspension", "chassis"] : role === "head_of_aerodynamics" ? ["low_speed_downforce", "medium_speed_downforce", "high_speed_downforce", "drag", "drs", "cooling"] : ["leadership", "training", "aptitude", "processes"];
      staff.push({ ref: `S${n + 1}`, role, firstName: STAFF_FIRST[(n * 7) % 20], lastName: STAFF_LAST[(n * 3 + Math.floor(n / 20)) % 20], dateOfBirth: `${r.int(1962, 1992)}-0${r.int(1, 9)}-1${r.int(0, 9)}`, attributes: keys.map((key) => ({ key, value: Math.round(84 - ti * 1.6 + r.spread() * 8), max: 100 })) });
      contracts.push({ teamRef: t.ref, staffRef: `S${n + 1}`, positionInTeam: k === 4 ? 2 : 1, startDate: "2024-01-01", endSeason: 2025 + r.int(0, 3), salary: step(role === "race_engineer" ? 6e5 : 3.2e6 - ti * 1.5e5, 1e4) });
    }
  });

  // Facilities with their history; the level on an earlier date follows from it.
  const facilities: NonNullable<Extras["facilities"]> = [];
  const facilityHistory: NonNullable<Extras["facilityHistory"]> = [];
  for (const [ti, t] of ds.teams.entries())
    for (const facility of FACILITIES) {
      const level = Math.max(1, Math.min(5, Math.round(4.4 - ti * 0.28 + r.spread() * 1.3)));
      facilities.push({ teamRef: t.ref, facility, level, condition: Math.round((0.3 + r.next() * 0.7) * 100) / 100 });
      if (level > 1 && r.next() < 0.45) facilityHistory.push({ teamRef: t.ref, facility, level, completedDate: r.next() < 0.5 ? `2024-${String(r.int(3, 12)).padStart(2, "0")}-1${r.int(0, 9)}` : `2025-0${r.int(3, 7)}-0${r.int(2, 9)}` });
    }

  const partDesigns: NonNullable<Extras["partDesigns"]> = [];
  const carParts: NonNullable<Extras["carParts"]> = [];
  const expertise: NonNullable<Extras["expertise"]> = [];
  for (const [ti, t] of ds.teams.entries())
    for (const [partType, stats] of Object.entries(PARTS)) {
      const base = stats.map(() => 610 - ti * 9 + r.spread() * 45);
      const designs = r.int(2, 4);
      for (let n = 1; n <= designs; n++) {
        const underway = n === designs && r.next() < 0.5;
        const created = n === 1 ? "2025-01-10" : `2025-0${Math.min(7, 1 + n)}-${10 + ((ti * 3 + n) % 18)}`;
        partDesigns.push({
          ref: `${t.ref}-${partType}-${n}`, teamRef: t.ref, partType, designNumber: n, createdDate: created,
          completedDate: underway ? null : n === 1 ? "2025-02-14" : `2025-0${Math.min(7, 2 + n)}-${10 + ((ti * 5 + n) % 17)}`,
          designCost: step(1.6e6 + r.next() * 2e6, 1e5), buildCost: step(2.4e5 + r.next() * 3e5, 1e4), fitted: 0, progress: underway ? Math.round(r.next() * 90) / 100 : 1,
          stats: underway ? [] : stats.map((stat, si) => ({ stat, value: stat === "durability" ? r.int(3, 9) * 100 : Math.round(base[si] + (n - 1) * (14 + r.next() * 16)) })),
        });
      }
      const done = partDesigns.filter((d) => d.teamRef === t.ref && d.partType === partType && d.completedDate && d.completedDate <= AS_OF);
      const newest = done.at(-1)!;
      newest.fitted = 2;
      for (const car of [1, 2]) carParts.push({ teamRef: t.ref, car, partType, designRef: newest.ref, condition: Math.round((0.35 + r.next() * 0.65) * 100) / 100 });
      for (const [si, stat] of stats.entries()) if (stat !== "durability") expertise.push({ teamRef: t.ref, partType, stat, seasonStart: Math.round(base[si]), value: Math.round(base[si] + done.length * 22 + r.next() * 20) });
    }

  // The ledger of the current year. Balances of every dated state are the opening balance plus this ledger.
  const opening = new Map(ds.teams.map((t, ti) => [t.ref, step(38e6 - ti * 2.4e6, 1e5)]));
  const transactions: NonNullable<Extras["transactions"]> = [];
  const book = (teamRef: string, date: string, amount: number, category: string) => date <= AS_OF && transactions.push({ teamRef, date, amount: Math.round(amount), category });
  for (const [ti, t] of ds.teams.entries()) {
    book(t.ref, "2025-01-15", 34e6 - ti * 2.1e6, "sponsorship_initial");
    for (let m = 1; m <= 7; m++) {
      const day = `2025-0${m}-28`;
      const wages = contracts.filter((c) => c.teamRef === t.ref).reduce((a, c) => a + (c.salary ?? 0), 0) / 12;
      book(t.ref, day, -wages, "staff_wages");
      book(t.ref, day, -facilities.filter((f) => f.teamRef === t.ref).reduce((a, f) => a + f.level * 38_000, 0), "building_upkeep");
      book(t.ref, day, 5.6e6 - ti * 1.5e5, "board_payments");
      book(t.ref, day, 5.9e6 - ti * 3.4e5, "prize");
      book(t.ref, day, -(4e6 / 1.9), "engine_purchase");
      book(t.ref, day, -50_000, "pit_crew_wages");
    }
    for (const d of partDesigns.filter((d) => d.teamRef === t.ref)) {
      book(t.ref, d.createdDate!, -d.designCost!, "part_design");
      if (d.completedDate) book(t.ref, d.completedDate, -d.buildCost! * 2, "part_manufacture");
    }
    for (const f of facilityHistory.filter((f) => f.teamRef === t.ref && f.completedDate >= LEDGER_FROM)) book(t.ref, `2025-0${Math.max(1, Number(f.completedDate.slice(6, 7)) - 2)}-05`, -f.level * 1.4e6, "building_upgrade");
    for (const race of run) {
      const own = race.results.filter((x) => x.teamRef === t.ref && x.session === "race");
      if (own.some((x) => x.finishPosition != null && x.finishPosition <= 10 - Math.floor(ti / 2))) book(t.ref, race.raceDate!, 7e5 - ti * 3e4, "sponsorship_race_bonus");
      if (own.some((x) => x.status === "dnf")) book(t.ref, race.raceDate!, -1.2e6, "race_weekend_emergency_part");
    }
  }
  transactions.sort((a, b) => a.date.localeCompare(b.date) || a.teamRef.localeCompare(b.teamRef));
  const ledger = (teamRef: string, date: string) => transactions.filter((x) => x.teamRef === teamRef && x.date <= date).reduce((a, x) => a + x.amount, 0);
  const financesOn = (date: string) => ds.teams.map((t) => ({ teamRef: t.ref, ledger: ledger(t.ref, date), balance: opening.get(t.ref)! + ledger(t.ref, date) }));

  const used = (teamRef: string, categories: string[]) => -transactions.filter((x) => x.teamRef === teamRef && categories.includes(x.category)).reduce((a, x) => a + x.amount, 0);
  const budgets: NonNullable<Extras["budgets"]> = ds.teams.map((t, ti) => {
    const own = transactions.filter((x) => x.teamRef === t.ref);
    const plan: [string, number, string[]][] = [["staff_wages", 46e6 - ti * 3.4e6, ["staff_wages", "pit_crew_wages"]], ["car_development", 52e6, ["part_design", "part_manufacture"]], ["facility_upkeep", 9e6, ["building_upkeep"]], ["facility_development", 24e6, ["building_upgrade"]], ["engine_purchase", 15e6, ["engine_purchase"]], ["incidents", 4e6, ["race_weekend_emergency_part"]]];
    return {
      teamRef: t.ref, season: 2025, openingBalance: opening.get(t.ref)!, income: own.reduce((a, x) => a + Math.max(0, x.amount), 0), spending: -own.reduce((a, x) => a + Math.min(0, x.amount), 0),
      categories: Object.fromEntries(plan.map(([k, allotted, from]) => [k, [Math.max(2e6, step(allotted, 1e5)), used(t.ref, from)] as [number, number]])),
    };
  });

  const earlierContracts = contracts.filter((c) => c.driverRef);
  const statesOf = [...EARLIER, AS_OF].map((asOfDate, i, all) => {
    const age = all.length - 1 - i;
    return {
      asOfDate, season: 2025, completedRounds: run.filter((x) => x.raceDate! <= asOfDate).length, primary: age === 0, playerTeamRef: PLAYER_TEAM, ledgerFrom: LEDGER_FROM, teamFinances: financesOn(asOfDate),
      driverProfiles: profiles.map((p, k) => ({ ...p, mentality: Math.max(5, Math.min(95, p.mentality! - age * ((k % 5) * 3 - 5))), attributes: p.attributes!.map((a, j) => ({ ...a, value: Math.min(99, a.value - (((k + j) % 9) < Math.abs(GROWTH[k % 7]) * age ? Math.sign(GROWTH[k % 7]) : 0)) })) })),
      contracts: earlierContracts.map((c, k) => (age && k % 6 === 0 ? { ...c, endSeason: 2025, salary: step(c.salary! * 0.8, 1e5) } : c)).filter((c) => age < 1 || c.driverRef !== "D21"),
      facilities: facilities.map((f) => {
        const later = facilityHistory.find((h) => h.teamRef === f.teamRef && h.facility === f.facility && h.completedDate > asOfDate);
        return { ...f, level: later ? f.level - 1 : f.level, condition: Math.min(1, Math.round((f.condition! + age * 0.08) * 100) / 100) };
      }),
    };
  });

  // Better crews rate higher, as their stops are drawn from the same order; a stream of its own keeps everything else as it was.
  const c = stream(31_2025);
  const pitCrews = ds.teams.flatMap((t, ti) =>
    ["front_and_rear_jacks", "wing_adjustment_and_replacement", "car_release", "speed", "fatigue", "car_setup", "wheel_gun", "wheel_off", "wheel_on"].map((attribute) => {
      const value = attribute === "fatigue" ? 220 + c.int(0, 120) : Math.min(98, Math.round((86 - ti * 2.4 + c.spread() * 9) * 10) / 10);
      return { teamRef: t.ref, attribute, value, monthStart: Math.round((value - c.next() * 2) * 10) / 10 };
    }),
  );
  ds.seasons.forEach((s, i) => (s.boardConfidence = [71, 78, 84][i + 3 - ds.seasons.length] ?? 60));

  const h = stream(77_2023);
  const past = pastOf(ds, h);

  ds.states = statesOf;
  ds.extras = {
    asOfDate: AS_OF, playerTeamRef: PLAYER_TEAM, driverProfiles: profiles, staff, contracts, facilities, facilityHistory, partDesigns, carParts, expertise, pitCrews, transactions, budgets, before: past,
    teamFinances: financesOn(AS_OF).map(({ teamRef, balance }) => ({ teamRef, balance })),
    objectives: ds.teams.map((t, ti) => ({ teamRef: t.ref, season: 2025, targetPosition: Math.max(1, ti), outcome: "ongoing" as const })),
    careerRecords: ds.drivers.filter((d) => d.dateOfBirth! < "2001-01-01").map((d, i) => ({ driverRef: d.ref, scope: "before_game" as const, series: 1, starts: 88 - i * 5, wins: Math.max(0, 9 - i * 2), podiums: Math.max(0, 24 - i * 3), poles: Math.max(0, 7 - i * 2), points: Math.max(0, 640 - i * 52), firstRaceYear: 2019 + (i % 4) })),
  };
  return ds;
}

const lapBase = (race: Race) => 80_000 * TRACK[race.circuitRef!][0];

/** Race times and laps for every season; the save keeps those for past seasons too. */
function addTimes(race: Race, r: ReturnType<typeof stream>) {
  const scale = TRACK[race.circuitRef!][0];
  for (const q of race.qualifying) if (q.bestLapMs) q.bestLapMs = Math.round(q.bestLapMs * scale);
  for (const session of ["race", "sprint"] as const) {
    const rows = race.results.filter((x) => x.session === session);
    const laps = session === "race" ? TRACK[race.circuitRef!][1] : Math.ceil(TRACK[race.circuitRef!][1] / 3);
    const pace = lapBase(race) * 1.045;
    let gap = 0;
    for (const x of rows) {
      const out = x.finishPosition == null;
      if (x.finishPosition != null && x.finishPosition > 1) gap += 600 + r.next() * (session === "race" ? 6500 : 2200);
      const down = !out && gap > pace ? 1 : 0;
      const done = out ? Math.min(x.lapsCompleted ?? 0, laps - 1) : laps - down;
      x.lapsCompleted = done;
      x.totalTimeMs = done ? Math.round(done * pace + (down ? gap - pace * 0.4 : gap)) : null;
      x.bestLapMs = done ? Math.round(lapBase(race) * 1.016 + (x.finishPosition ?? 15) * 70 + r.next() * 700) : null;
      const tries = r.int(10, 34);
      x.overtakesWon = out ? r.int(0, 6) : r.int(4, Math.floor(tries / 2) + 3);
      x.overtakesLost = tries;
      x.defencesWon = r.int(6, 24);
      x.defencesLost = r.int(4, 16);
    }
    if (session === "race") {
      // The sponsor of the demo asks for about the place a car starts from.
      for (const [i, x] of rows.entries()) {
        const position = Math.min(rows.length, Math.max(1, (x.gridPosition ?? rows.length) + ((race.round + i) % 4) - 1));
        x.target = { position, level: "medium", met: x.finishPosition != null && x.finishPosition <= position };
      }
    }
    const timed = rows.filter((x) => x.bestLapMs);
    const best = timed.find((x) => x.fastestLap);
    if (best) best.bestLapMs = Math.min(...timed.map((x) => x.bestLapMs!)) - 40;
  }
}

/** Qualifying stages, practice, pit stops, weather and power units of the current season. */
function addSessions(race: Race, r: ReturnType<typeof stream>, rank: Map<string, number>) {
  const scale = TRACK[race.circuitRef!][0];
  const order = race.qualifying;
  const stages: NonNullable<Race["stages"]> = [];
  for (const shootout of race.hasSprint ? [false, true] : [false])
    for (const stage of [1, 2, 3]) {
      const field = order.slice(0, [20, 15, 10][stage - 1]);
      const through = [15, 10, 0][stage - 1];
      const rows = field.map((q, i) => {
        // Drivers who go through set a lap safely ahead of the cut; the others set their final lap here.
        const lap = i >= through ? q.bestLapMs! : (stage === 1 ? 80_900 + i * 70 : 80_350 + i * 95) * scale + r.next() * 80;
        return { q, lap: Math.round(lap + (shootout ? 260 : 0)) };
      });
      rows.sort((a, b) => a.lap - b.lap).forEach(({ q, lap }, i) => stages.push({ shootout, stage, driverRef: q.driverRef, teamRef: q.teamRef, position: i + 1, lapMs: lap, laps: r.int(3, 7) }));
    }
  race.stages = stages;
  race.practice = (race.hasSprint ? [1] : [1, 2, 3]).flatMap((session) => order.map((q) => ({ session, driverRef: q.driverRef, teamRef: q.teamRef, bestLapMs: Math.round(q.bestLapMs! + (1900 - session * 420 + r.next() * 900) * scale), laps: r.int(14, 31), tyreCode: session === 3 ? 2 : r.int(1, 2) })));

  const laps = TRACK[race.circuitRef!][1];
  race.pitStops = race.results
    .filter((x) => x.session === "race")
    .flatMap((x) => {
      const crew = 0.96 + ((rank.get(x.teamRef)! * 7) % 10) * 0.018;
      return [0.3, 0.64].map((f) => Math.round(laps * f) + r.int(-3, 3)).filter((lap) => lap < (x.lapsCompleted ?? 0)).map((lap, i) => {
        const wing = r.next() < 0.025;
        const incidentDelayMs = r.next() < 0.06 ? r.int(12, 70) * 100 : 0;
        const list = PIT_STOP_STAGES.filter((s) => !s.startsWith("wing")).map((stage) => ({ stage, durationMs: Math.round((stage.endsWith("wheels") ? 305 : stage.endsWith("_car") && stage !== "raise_car" ? 246 : 362) * crew * (1 + r.spread() * 0.12)) }));
        if (wing) list.push({ stage: "wing_replacement", durationMs: 7500 });
        list[3].durationMs += incidentDelayMs;
        return { driverRef: x.driverRef, teamRef: x.teamRef, stop: i + 1, lap, incidentDelayMs, stages: list, durationMs: list.reduce((a, s) => a + s.durationMs, 0) };
      });
    });
  const fastest = new Map<string, { driverRef: string; timeMs: number }>();
  for (const p of race.pitStops) if (p.durationMs < (fastest.get(p.teamRef)?.timeMs ?? Infinity)) fastest.set(p.teamRef, { driverRef: p.driverRef, timeMs: p.durationMs });
  race.pitStopAwards = [...fastest].sort((a, b) => a[1].timeMs - b[1].timeMs).map(([teamRef, v], i) => ({ teamRef, ...v, position: i + 1, points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1][i] ?? 0 }));
  const air = r.int(17, 29);
  race.conditions = { practiceTempC: air - 2, qualifyingTempC: air - 1, raceTempC: air, practiceRain: r.next() < 0.15, qualifyingRain: r.next() < 0.15, raceRain: r.next() < 0.2, safetyCars: r.int(0, 2), virtualSafetyCars: r.int(0, 1) };
  race.powertrain = [...rank.keys()].flatMap((teamRef, ti) => [1, 2].map((car) => ({ teamRef, car, engines: 1 + Math.floor((race.round + (ti % 3)) / 4), ers: 1 + Math.floor((race.round + (ti % 2)) / 5), gearboxes: 1 + Math.floor((race.round + car) / 5) })));
}

/** People who raced before the career only, as in a real save. As invented as the rest. */
const FORMER = [["F01", "Anselm Roth"], ["F02", "Piers Lockhart"], ["F03", "Davide Montesi"], ["F04", "Ruben Aaltonen"]];
const PLACE_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

/** Three seasons before the career, with the gaps a real save has: one race with two places, one without points. */
function pastOf(ds: Dataset, r: ReturnType<typeof stream>): NonNullable<Extras["before"]> {
  const people = [...FORMER.map(([ref, name]) => ({ ref, name, driverRef: null as string | null })), ...ds.drivers.slice(0, 16).map((d) => ({ ref: d.ref, name: `${d.firstName} ${d.lastName}`, driverRef: d.ref as string | null }))];
  const engines = ["Ferrum", "Nordwerk", "Kaido"];
  const out: NonNullable<Extras["before"]> = { finals: [], races: [], teams: [] };
  for (const [si, season] of [2021, 2022, 2023].entries()) {
    const seats = people.map((p, i) => ({ ...p, teamRef: ds.teams[(i + si) % ds.teams.length].ref, form: 1 - i * 0.03 + r.spread() * 0.12 }));
    const points = new Map<string, number>();
    ds.circuits.forEach((c, ci) => {
      const order = [...seats].map((s) => ({ s, v: s.form + r.spread() * 0.22 })).sort((a, b) => b.v - a.v).map((x) => x.s);
      const grid = [...order].map((s, i) => ({ s, v: i + r.spread() * 4 })).sort((a, b) => a.v - b.v).map((x) => x.s.ref);
      order.forEach((s, i) => {
        for (const k of [`d${s.ref}`, `t${s.teamRef}`]) points.set(k, (points.get(k) ?? 0) + (PLACE_POINTS[i] ?? 0));
      });
      const gap = season === 2021 && ci === 3 ? "short" : season === 2022 && ci === 5 ? "pointless" : null;
      const event = ds.seasons[0].races[ci];
      out.races!.push({
        season, ref: `H${season}-${c.ref}`, name: event.name, circuitRef: c.ref, raceDate: event.raceDate ? `${season}${event.raceDate.slice(4)}` : null,
        results: order.slice(0, gap === "short" ? 2 : 20).map((s, i) => ({ ref: s.ref, name: s.name, driverRef: s.driverRef, teamRef: s.teamRef, position: i + 1, grid: grid.indexOf(s.ref) + 1, points: gap ? null : (PLACE_POINTS[i] ?? 0), retired: i > 16 && r.next() < 0.7 })),
      });
    });
    const table = (kind: "d" | "t") => [...points].filter(([k]) => k[0] === kind).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    table("d").forEach(([k, v], i) => {
      const p = people.find((x) => x.ref === k.slice(1))!;
      // The game drops people who have left it.
      if (season === 2021 && p.ref === "F04") return;
      out.finals!.push({ season, table: "driver", ref: p.ref, name: p.name, driverRef: p.driverRef, position: i + 1, points: v });
    });
    table("t").forEach(([k, v], i) => {
      const t = ds.teams.find((x) => x.ref === k.slice(1))!;
      out.finals!.push({ season, table: "constructor", ref: t.ref, name: t.name, teamRef: t.ref, position: i + 1, points: v, engine: engines[ds.teams.indexOf(t) % 3] });
    });
  }
  out.teams = ds.teams.map((t, i) => {
    const seasonsEntered = 34 - i * 3;
    const wins = Math.max(0, 62 - i * 9);
    return { teamRef: t.ref, seasonsEntered, starts: seasonsEntered * 18, wins, podiums: wins * 3 + 6, poles: Math.round(wins * 0.9), fastestLaps: Math.round(wins * 0.8), points: 3800 - i * 360, driverTitles: Math.max(0, 5 - i), constructorTitles: Math.max(0, 6 - i), firstRaceYear: 2024 - seasonsEntered, firstWinYear: wins ? 2028 - seasonsEntered : null, lastWinYear: wins ? 2022 : null };
  });
  return out;
}
