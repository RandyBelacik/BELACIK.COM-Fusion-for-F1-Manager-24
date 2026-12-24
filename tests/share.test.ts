import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { results, standings } from "@/lib/core/facts";
import { createCore } from "@/lib/core/model";
import { seasonsRun } from "@/lib/core/screens/base";
import type { CoreGraph } from "@/lib/core/types";
import { cardOf, codeIn, linkOf, pack, readCard, statsOf, unpack, yearsOf, type ShareCard } from "@/lib/share/card";
import { chosen, figuresOf, sentence } from "@/lib/share/figures";
import { cardIn, withCard } from "@/lib/share/png";

const core = createCore(JSON.parse(readFileSync("public/demo/core.json", "utf8")) as CoreGraph);
const team = seasonsRun(core).flatMap((s) => standings(core, s, "team").map((r) => r.key))[0];
const card = cardOf(core, team)!;
const made = (races: [number[], number][], seasons: ShareCard["seasons"]): ShareCard => ({ career: "A", name: "B", kind: "team", color: "#ff0000", demo: false, asOf: null, records: 1, seasons, races: races.map(([places, points]) => ({ places, points })) });

describe("the card of a career", () => {
  it("counts what the championship counts", () => {
    const rows = results(core).filter((r) => r.teamId === team);
    const all = statsOf(card);
    expect(all.points).toBeCloseTo(rows.reduce((n, r) => n + r.points, 0), 5);
    expect(all.races).toBe(new Set(rows.filter((r) => r.session === "race" && r.status !== "dns").map((r) => r.raceId)).size);
    expect(all.wins).toBe(rows.filter((r) => r.session === "race" && r.finishPosition === 1).length);
    expect(card.seasons.at(-1)!.place).toBe(standings(core, seasonsRun(core).at(-1)!, "team").findIndex((x) => x.key === team) + 1);
  });
  it("is about the own constructor, else about the leader, or about whoever is asked for", () => {
    const leader = standings(core, seasonsRun(core).at(-1)!, "team")[0].key;
    expect(cardOf(core)!.name).toBe(core.nodes[core.career.playerTeam ?? leader].n);
    const driver = results(core).find((r) => r.finishPosition === 1)!.driverId;
    expect(cardOf(core, driver)).toMatchObject({ kind: "driver", name: core.nodes[driver].n });
    expect(cardOf(createCore({ career: core.career, nodes: [], sets: [] }))).toBeNull();
  });
  it("sets a short career against the same number of races of a long one", () => {
    const c = made([[[0, 0], 0], [[4, 9], 14], [[1, 3], 40], [[0, 12], 0], [[2, 5], 28]], [{ year: 2024, place: 1, done: true, rounds: 3, races: 3 }, { year: 2025, place: 1, done: false, rounds: 3, races: 2 }]);
    expect(statsOf(c)).toMatchObject({ races: 5, wins: 1, podiums: 3, points: 82, best: 1, bestTimes: 1, firstWin: 3, firstPodium: 3, firstPoints: 2, streak: 2, titles: 1 });
    // Two races in, the first season is not over yet, so nothing of its table counts.
    expect(statsOf(c, 2)).toMatchObject({ races: 2, wins: 0, points: 14, best: 4, firstWin: null, titles: 0, bestSeason: null });
    expect(yearsOf(c)).toBe("2024 to 2025");
  });
});

describe("the link", () => {
  it("brings the card back as it was", async () => {
    const code = await pack(card);
    expect(code).toMatch(/^[\w-]+$/);
    expect(await unpack(code)).toEqual(card);
    expect(await unpack(codeIn(`look at this ${linkOf("https://x.y", code)} nice`))).toEqual(card);
  });
  it("of ten seasons still fits in a chat message", async () => {
    // Made so that nothing repeats: a real career packs better.
    let n = 7;
    const next = (m: number) => (n = (n * 48271) % 2147483647) % m;
    const long = made(Array.from({ length: 240 }, () => [[next(20), next(20)], next(44)]), Array.from({ length: 10 }, (_, i) => ({ year: 2024 + i, place: 1 + next(10), done: true, rounds: 24, races: 24 })));
    expect(linkOf("https://belacikcom-fusion-for-f1-manager-24-taupe.vercel.app", await pack(long)).length).toBeLessThan(1900);
  });
  it("refuses what is not a card", async () => {
    const code = await pack(card);
    const zip = async (text: string) => Buffer.from(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()).toString("base64url");
    for (const bad of ["", "x", "<script>", code.slice(0, -9), code + "A".repeat(30_000), await zip("null"), await zip("[1]"), await zip("[".repeat(5000)), await zip(`"${"a".repeat(5_000_000)}"`)]) expect(await unpack(bad)).toBeNull();
    const ok = [1, "Career", "Team", 0, "#aabbcc", 0, 0, 9, [[2024, 3, 1, 2, 2]], [1, 0], [-1, 4], [25, 1.5]];
    expect(readCard(ok)).not.toBeNull();
    const but = (i: number, v: unknown) => readCard(ok.map((x, k) => (k === i ? v : x)));
    for (const [i, v] of [[0, 2], [1, 5], [2, " "], [3, 2], [6, "yesterday"], [7, -1], [8, []], [8, [[2024, 3, 1, 2, 1]]], [8, [[2024, 3, 1, 2, 1], [2023, 3, 1, 2, 1]]], [9, [1]], [9, [1, "2"]], [10, [-2, 4]], [11, [25, 1e9]], [11, [NaN, 0]]] as const) expect(but(i, v), `${i} ${v}`).toBeNull();
    // Colours and names go into styles and pictures, so only what they may be gets through.
    expect(but(4, "red;background:url(//x)")!.color).toBeNull();
    expect(but(2, "A\u202eB\n\u0000C".padEnd(500, "z"))!.name).toMatch(/^AB C?z*|^ABCz*/);
    expect(but(2, "z".repeat(500))!.name).toHaveLength(60);
  });
});

describe("the picture", () => {
  const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
  it("carries the card, and stays a picture", async () => {
    const code = await pack(card);
    const with_ = withCard(png, code);
    expect(cardIn(with_)).toBe(code);
    expect(cardIn(png)).toBeNull();
    expect(cardIn(new Uint8Array(20))).toBeNull();
    // The rest of the file is untouched.
    expect([...with_.slice(0, 33), ...with_.slice(33 + (with_.length - png.length))]).toEqual([...png]);
  });
});

describe("what is written on the card", () => {
  const seasons: ShareCard["seasons"] = [{ year: 2024, place: 3, done: true, rounds: 2, races: 2 }];
  it("shows the proudest figures first and nothing that has not happened", () => {
    const ids = (c: ShareCard) => figuresOf(c).map((f) => f.id);
    expect(ids(made([[[1], 25], [[3], 15]], seasons))).toEqual(["wins", "podiums", "points", "season", "perRace", "streak", "firstWin", "races"]);
    // No points yet: no win, no podium, no run, and a best finish that is what it is.
    expect(ids(made([[[0], 0], [[14], 0]], seasons))).toEqual(["points", "best", "season", "perRace", "races"]);
  });
  it("keeps the choice where it exists, at most four, and never shows an empty card", () => {
    const all = figuresOf(made([[[1], 25], [[3], 15]], seasons));
    expect(chosen(all, ["races", "wins"]).map((f) => f.id)).toEqual(["wins", "races"]);
    expect(chosen(all, ["titles"])).toHaveLength(4);
    expect(chosen(all, all.map((f) => f.id))).toHaveLength(4);
  });
  it("says it in a sentence for a chat", () => {
    const c = made([[[2], 18], [[2], 18]], seasons);
    expect(sentence(c, chosen(figuresOf(c), ["points", "best"]))).toBe("B in F1 Manager 24, 2024: 36 points, best finish, 2 times P2.");
  });
});
