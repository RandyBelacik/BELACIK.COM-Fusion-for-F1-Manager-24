import { describe, expect, it } from "vitest";
import { codesIn, differences, duelOf, figuresOf, lineOf, MOST_CARDS, proudest, resultText, sameCard, seasonLines, totalsOf, verdict } from "@/lib/share/beside";
import type { ShareCard } from "@/lib/share/code";
import { chosen, figuresOf as saidOf } from "@/lib/share/figures";

const made = (name: string, points: number[], more: Partial<ShareCard> = {}): ShareCard => ({
  career: "Career", name, kind: "team", color: null, demo: false, asOf: null, records: 1, seasons: [{ year: 2024, place: 3, done: false, rounds: 24, races: points.length }],
  races: points.map((p) => ({ places: [p === 25 ? 1 : p ? 5 : 0], points: p })), ...more,
});
const cell = (cards: ShareCard[], n: number, id: string) => figuresOf(cards, n).find((r) => r.id === id)!.cells;

describe("two shared careers", () => {
  it("adds the points up race by race", () => {
    expect(totalsOf(made("A", [0, 0.1, 0.2, 25]))).toEqual([0, 0.1, 0.3, 25.3]);
  });
  it("says who was ahead after each race both have run", () => {
    const d = duelOf(made("A", [0, 10, 0, 0, 0, 25]), made("B", [0, 4, 6, 1, 0, 0, 99]));
    expect(d.gap).toEqual([0, 6, 0, -1, -1, 24]);
    // The tie after the third race is nobody's lead, and the lead that follows it is another one's.
    expect(d.changes).toEqual([4, 6]);
    expect([d.led, d.level]).toEqual([[2, 2], 2]);
    expect(duelOf(made("A", [1, 0, 0]), made("B", [0, 1, 1]), 2).gap).toEqual([1, 0]);
    expect(duelOf(made("A", [1, 0, 1]), made("B", [0, 1, 0])).changes).toEqual([]);
  });
  it("marks the better value only where the two can be compared", () => {
    const [a, b] = [made("A", [0, 25, 0]), made("B", [4, 0, 0, 4])];
    expect(cell([a, b], 3, "points").map((c) => c.best)).toEqual([true, false]);
    expect(cell([a, b], 3, "firstPoints")).toMatchObject([{ text: "2", best: false }, { text: "1", best: true }]);
    // One has won and the other has not, over the same number of races.
    expect(cell([a, b], 3, "firstWin")).toMatchObject([{ text: "2", best: true }, { text: "not yet", best: false }]);
    // Of careers that are not equally long a total says nothing, and a win may still come.
    expect(cell([a, b], 4, "points").some((c) => c.best)).toBe(false);
    expect(cell([a, b], 4, "firstWin").some((c) => c.best)).toBe(false);
    expect(cell([a, b], 4, "perRace").map((c) => c.best)).toEqual([true, false]);
    const driver = { ...b, kind: "driver" as const };
    expect(figuresOf([a, driver], 3).flatMap((r) => r.cells).some((c) => c.best)).toBe(false);
    expect(differences([a, driver], 3)).toHaveLength(1);
    expect(differences([a, b], 3)).toEqual([]);
    expect(differences([a, { ...b, demo: true }], 4)).toHaveLength(2);
  });
  it("counts no titles before a season is over", () => {
    expect(cell([made("A", [25])], 1, "titles")[0].text).toBe("—");
    const won = made("A", [25, 0], { seasons: [{ year: 2024, place: 1, done: true, rounds: 1, races: 1 }, { year: 2025, place: 4, done: false, rounds: 2, races: 1 }] });
    expect(cell([won], 2, "titles")[0].text).toBe("1");
    expect(cell([won], 2, "bestSeason")[0]).toMatchObject({ text: "P1", note: "2024" });
    expect(seasonLines(won)).toEqual([{ year: 2024, place: 1, done: true, races: 1, points: 25, wins: 1 }, { year: 2025, place: 4, done: false, races: 1, points: 0, wins: 0 }]);
  });
  it("opens a card with the figures its picture carries, whichever race it stands at", () => {
    const card = made("A", [0, 4, 25, 0]);
    expect(proudest(card, 4)).toEqual(chosen(saidOf(card), []));
    expect(proudest(card, 4).map((f) => `${f.value} ${f.label}`)).toEqual(["1 win", "1 podium", "29 points", "7.3 points per race"]);
    // The same four, so that nothing jumps while the races run.
    expect(proudest(card, 1).map((f) => `${f.value} ${f.label}`)).toEqual(["0 wins", "0 podiums", "0 points", "0.0 points per race"]);
    // A figure in the table is the one on the picture.
    for (const [id, row] of [["streak", "streak"], ["firstWin", "firstWin"], ["perRace", "perRace"], ["wins", "wins"]] as const) expect(cell([card], 4, row)[0].text).toBe(saidOf(card).find((f) => f.id === id)!.value);
  });
  it("tells the result in five lines", () => {
    const text = resultText([made("A", [0, 25]), made("B", [4, 0, 6])], 2);
    expect(text.split("\n")).toEqual(["A against B, after 2 races each", "Points: 25 : 4", "Wins: 1 : 0", "Podiums: 1 : 0", "A is 21 points ahead. BELACIK.COM Fusion"]);
    expect(resultText([made("A", [0, 25]), made("B", [4, 0, 6])], 3).split("\n")).toHaveLength(5);
    expect(verdict([made("A", [4]), made("B", [4])], 1)).toBe("Level on 4 points");
    // Where there is little room, a long name is cut and the figure stays.
    expect(verdict([made("W".repeat(60), [4]), made("B", [3])], 1, 24)).toBe(`${"W".repeat(23)}\u2026 is 1 point ahead`);
    // A name written from the right does not turn the figures around.
    expect(verdict([made("\u05d0\u05d1", [4]), made("B", [3])], 1)).toBe("\u2068\u05d0\u05d1\u2069 is 1 point ahead");
  });
  it("finds several cards in one link and knows a card again", () => {
    expect(codesIn("look https://x.y/share#abc.d-f_1 nice")).toEqual(["abc", "d-f_1"]);
    expect(codesIn("abc")).toEqual(["abc"]);
    expect(codesIn(" ")).toEqual([]);
    expect(codesIn("#a.b.c.d.e.f")).toHaveLength(MOST_CARDS);
    expect(sameCard(made("A", [1]), made("A", [1]))).toBe(true);
    expect(sameCard(made("A", [1]), made("A", [2]))).toBe(false);
    // The line above the name is free, so the same save is known by its day and its records.
    expect(sameCard(made("A", [1]), made("A", [1], { career: "Mine" }))).toBe(true);
    expect(sameCard(made("A", [1]), made("A", [1], { career: "Mine", records: 2 }))).toBe(false);
    expect([lineOf(made("A", [1])), lineOf(made("A", [1], { career: "A" })), lineOf(made("A", [1], { career: "" }))]).toEqual(["Career", "", ""]);
  });
});
