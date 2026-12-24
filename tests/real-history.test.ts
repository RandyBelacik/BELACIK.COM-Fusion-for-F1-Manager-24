/** Real results before the career: who is matched, which seasons count, and that firsts, ages and totals follow from them. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { milestones, priorOf, reachBack, ZERO } from "@/lib/analytics";
import { matchDriver, readLetters, realHistory, withReal, type FinalRow, type Person, type RealTuple } from "@/lib/analytics/real";
import { earlier, lives, pastStarts, startsOf } from "@/lib/core/earlier";
import { results } from "@/lib/core/facts";
import { createCore, ofKind } from "@/lib/core/model";
import { withRealHistory } from "@/lib/core/real";
import { readScreen, screenOf } from "@/lib/core/screens";
import type { Block } from "@/lib/core/screens/types";
import type { CoreGraph } from "@/lib/core/types";
import { loadReference, usesReal } from "@/lib/reference/load";
import { res } from "./helpers/facts";

const ref = await loadReference();
const born = { ver: "1997-09-30", ham: "1985-01-07", alo: "1981-07-29", nor: "1999-11-13" };
const people: Person<string>[] = [
  { key: "ver", name: "Max Verstappen", last: "Verstappen", born: born.ver }, { key: "ham", name: "Lewis Hamilton", last: "Hamilton", born: born.ham },
  { key: "alo", name: "Fernando Alonso", last: "Alonso", born: born.alo }, { key: "nor", name: "Lando Norris", last: "Norris", born: born.nor },
];
const seasonsOf = (key: string, of: "drivers" | "teams" = "drivers") => ref[of][key].at(-1) as RealTuple[];
const idOf = { ver: "max-verstappen", ham: "lewis-hamilton", alo: "fernando-alonso", nor: "lando-norris" };
/** The real final tables of some seasons, as a save would hold them. */
const tables = (from: number, to: number): FinalRow<string>[] => Object.entries(idOf).flatMap(([key, id]) => seasonsOf(id).filter((s) => s[0]! >= from && s[0]! <= to).map((s) => ({ season: s[0]!, key, place: s[7], points: s[6] })));
const teams = (from: number, to: number): FinalRow<string>[] => seasonsOf("mclaren", "teams").filter((s) => s[0]! >= from && s[0]! <= to).map((s) => ({ season: s[0]!, key: "mcl", place: s[7], points: s[6] }));

describe("the reference", () => {
  it("names its source and licence, and is whole: as many letters as races, as many wins as letters A", () => {
    expect(ref.source).toMatch(/F1DB.*CC BY 4\.0/);
    for (const of of ["drivers", "teams"] as const) {
      for (const [id, entry] of Object.entries(ref[of])) {
        const [letters, seasons] = [entry.at(-2) as string[], entry.at(-1) as RealTuple[]];
        expect(letters, id).toHaveLength(seasons.length);
        seasons.forEach((s, i) => {
          expect(letters[i].length, `${id} ${s[0]}`).toBeLessThanOrEqual(ref.calendar[s[0]!].length);
          if (of === "drivers") expect([...letters[i]].filter((ch) => ch.toUpperCase() === "A").length, `${id} ${s[0]}`).toBe(s[2]);
        });
      }
    }
  });
  it("agrees with what is known: Hamilton's 105 wins and Verstappen's 71 up to 2025", () => {
    const wins = (id: string) => seasonsOf(id).filter((s) => s[0]! <= 2025).reduce((a, s) => a + s[2]!, 0);
    expect([wins(idOf.ham), wins(idOf.ver), wins(idOf.alo)]).toEqual([105, 71, 32]);
  });
  it("reads a season back race by race", () => {
    expect(readLetters("Ax.k")).toEqual([{ round: 1, place: 1, scored: true }, { round: 2, place: null, scored: false }, null, { round: 4, place: 11, scored: false }]);
  });
});

describe("matching a save with the reference", () => {
  it("takes a birthday with the family name, forgives a wrong birthday with the full name, and refuses the rest", () => {
    expect(matchDriver(ref, people[0])).toBe(idOf.ver);
    expect(matchDriver(ref, { name: "Max Verstappen", last: "Verstappen", born: "1997-10-01" })).toBe(idOf.ver);
    // The father, a namesake with another birthday, an invented driver born on the same day.
    expect(matchDriver(ref, { name: "Jos Verstappen", last: "Verstappen", born: "1972-03-04" })).not.toBe(idOf.ver);
    expect(matchDriver(ref, { name: "Max Verstappen", last: "Verstappen", born: "2005-01-01" })).toBeNull();
    expect(matchDriver(ref, { name: "Elias Marrow", last: "Marrow", born: born.ver })).toBeNull();
  });
  it("counts every real season up to the career and none of it", () => {
    const h = realHistory(ref, people, tables(2020, 2025), teams(2020, 2025), 2026);
    expect(h.years.at(0)).toBe(1950);
    expect(h.years.at(-1)).toBe(2025);
    const ver = new Map(h.drivers).get("ver")!;
    expect(ver.firsts.wins).toMatchObject({ year: 2016, race: "Spanish Grand Prix" });
    expect(new Map(h.drivers).get("ham")!.firsts.wins).toMatchObject({ year: 2007, race: "Canadian Grand Prix" });
    expect(new Map(h.drivers).get("alo")!.firsts.wins).toMatchObject({ year: 2003, race: "Hungarian Grand Prix" });
    expect(new Map(h.teams).get("mcl")!.name).toBe("McLaren");
  });
  it("leaves a season out that was played and ended differently", () => {
    const played = tables(2020, 2024).map((r) => (r.season === 2024 ? { ...r, place: (r.place ?? 0) + 5, points: 7 } : r));
    const h = realHistory(ref, people, played, [], 2025);
    expect(h.years).toContain(2023);
    expect(h.years).not.toContain(2024);
    const ver = new Map(h.drivers).get("ver")!;
    expect(ver.seasons.some((s) => s[0] === 2024)).toBe(false);
    // The season in between is known from the save only, so the last win is not the real one of 2023.
    const e = withReal({ seasons: [{ season: 2024, starts: 24, wins: 3, podiums: 9, poles: 2, fastestLaps: 1, points: 200, titles: 0, place: 6 }], total: null }, ver, new Set(h.years), 2020, 2025)!;
    expect(e.firsts?.wins).toMatchObject({ year: 2016 });
    expect(e.lasts?.wins).toBeUndefined();
    expect(reachBack(ZERO, e, "all").v.wins).toBe(54 + 3);
  });
  it("says that a season between the two is unknown instead of counting it as nothing", () => {
    const h = realHistory(ref, people, tables(2020, 2023), [], 2026);
    expect(h.years.at(-1)).toBe(2023);
    const e = withReal(undefined, new Map(h.drivers).get("nor"), new Set(h.years), 2020, 2026)!;
    expect(e.gap).toEqual([2024, 2025]);
    expect(priorOf(e, "wins", true)).toMatchObject({ n: 0, exact: false });
  });
  it("takes neither of two people who would be the same one", () => {
    expect(realHistory(ref, [...people, { ...people[0], key: "copy" }], tables(2020, 2025), [], 2026).drivers.map(([k]) => k)).not.toContain("ver");
  });
  it("joins an entry of an old table with the person it names, whom the save also holds with a birthday", () => {
    const h = realHistory(ref, [...people, { key: "former", name: "Max Verstappen", last: "Verstappen", born: null }], tables(2020, 2025), [], 2026);
    expect(h.drivers.map(([k]) => k)).toEqual(["ver", "ham", "alo", "nor"]);
    expect(h.same).toEqual([["former", "ver"]]);
  });
  it("knows Carlos Sainz without the word that tells him from his father", () => {
    expect(matchDriver(ref, { name: "Carlos Sainz", last: "Sainz", born: null })).toBe("carlos-sainz-jr");
  });
  it("counts Toro Rosso under AlphaTauri, as the game does, and Sauber not under Alfa Romeo", () => {
    const table = (id: string, key: string): FinalRow<string>[] => seasonsOf(id, "teams").filter((s) => s[0]! >= 2020 && s[0]! <= 2023).map((s) => ({ season: s[0]!, key, place: s[7], points: s[6] }));
    const h = new Map(realHistory(ref, people, tables(2020, 2023), [...table("alphatauri", "at"), ...table("alfa-romeo", "ar")], 2024).teams);
    expect(h.get("at")!.name).toBe("Toro Rosso, AlphaTauri");
    expect(h.get("at")!.firsts.wins).toMatchObject({ year: 2008, race: "Italian Grand Prix" });
    expect(h.get("at")!.seasons[0][0]).toBe(2006);
    expect(h.get("ar")!.seasons.some((s) => s[0]! >= 1993 && s[0]! <= 2018)).toBe(false);
  });
  it("keeps the total of the save as a lower limit when it knows of more than was found", () => {
    const nor = new Map(realHistory(ref, people, tables(2020, 2025), [], 2026).drivers).get("nor")!;
    const of = (starts: number) => reachBack(ZERO, withReal({ seasons: [], total: { starts, wins: 0 } }, nor, new Set(Array.from({ length: 76 }, (_, i) => 1950 + i)), 2020, 2026), "all");
    expect(of(20).least.starts).toBeUndefined();
    expect(of(900)).toMatchObject({ v: { starts: 900 }, least: { starts: expect.stringContaining("own total") } });
  });
  it("is off only when that was chosen", () => {
    expect([undefined, null, "", "save", "other"].map(usesReal)).toEqual([true, true, true, false, true]);
  });
});

describe("milestones with a life before the career", () => {
  it("give no first win to somebody who had won, and count on from what they had", () => {
    const own = [1, 2].map((round) => res({ driverId: 1, round, pos: 1, points: 25 }));
    expect(milestones(own, new Set()).list.filter((m) => m.kind === "wins").map((m) => m.n)).toEqual([1]);
    const { list, now } = milestones(own, new Set(), false, { wins: 98 });
    expect(list.filter((m) => m.kind === "wins")).toEqual([{ kind: "wins", n: 100, raceId: 2 }]);
    expect(now.wins).toBe(100);
  });
});

describe("in the Core", () => {
  // The fictional career with one of its winners given a real name and birthday.
  const graph = JSON.parse(readFileSync("public/demo/core.json", "utf8")) as CoreGraph;
  const plain = createCore(graph);
  const won = results(plain).find((r) => r.session === "race" && r.finishPosition === 1)!.driverId;
  const named: CoreGraph = { ...graph, nodes: graph.nodes.map((n, i) => (i === won ? { ...n, n: "Max Verstappen", a: ["Verstappen", "VER"], facts: [["Born", born.ver, "date"], ...(n.facts ?? []).filter(([l]) => l !== "Born")] } : n)) };
  const core = createCore(withRealHistory(named, ref));

  it("a first win is the first of a life, and every result of the career stays as it was", () => {
    expect(core.real?.drivers.map(([k]) => k)).toEqual([won]);
    const of = (c: typeof core, whole?: boolean) => lives(c, "wins", Infinity, whole).find((l) => l.d === won)!;
    expect(of(core).first).toMatchObject({ year: 2016, race: "Spanish Grand Prix" });
    expect(of(core, false).first!.r).toBeDefined();
    // Ten real wins up to 2020; from 2021 on the save holds other tables, so its own figures stand.
    expect(of(core).n - of(core, false).n).toBeGreaterThanOrEqual(10);
    expect(results(core)).toEqual(results(plain));
  });
  it("the youngest winner is as old as on the day, not as in the save", () => {
    const ages = screenOf(core, readScreen(core, "ages")!)!;
    const row = ages.views.flatMap((v) => v.blocks).filter((b): b is Extract<Block, { is: "table" }> => b.is === "table").flatMap((b) => b.rows).find((r) => r.v[0] === "Youngest winner")!;
    expect(row.node).toBe(won);
    expect(JSON.stringify(row)).toContain("Spanish Grand Prix");
    expect(row.v[2]).toMatch(/^18 years/);
  });
  it("runs go from the real races into the career, and stop at a season nobody knows", () => {
    const past = pastStarts(core, won);
    const own = results(core).filter((r) => r.driverId === won && r.session === "race");
    expect(past.find(Boolean)).toMatchObject({ year: 2015 });
    // Seasons which the save holds with other results are not the real ones: a gap, so no run goes over them.
    const years = new Set(core.real!.years);
    expect(past.filter((s) => s === null)).toHaveLength(Array.from({ length: Number(core.nodes[ofKind(core, "season")[0]].a![0]) - 2015 }, (_, i) => 2015 + i).filter((y) => !years.has(y)).length);
    expect(startsOf(core, won, own, true)).toHaveLength(past.length + own.length);
    expect(startsOf(core, won, own, false)).toHaveLength(own.length);
  });
  it("nobody else gets a past", () => {
    const other = ofKind(core, "driver").find((d) => d !== won)!;
    expect(earlier(core).get(other)).toEqual(earlier(plain).get(other));
  });
});
