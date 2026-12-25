/** Posters: what each design is made of, that every one of them can be drawn in every size, and the lines that open them. */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { drawPoster, SHEETS } from "@/components/core/poster-draw";
import { GROUNDS, LIGHTS } from "@/components/core/poster-kit";
import { results, standings } from "@/lib/core/facts";
import { createCore, nodeKey } from "@/lib/core/model";
import { CAREER, climbOf, crowdOf, DESIGNS, designOf, designsFor, fightOf, posterOf, posterText, readsOf, rivalsOf, subOf, type DesignId, type PosterData } from "@/lib/core/poster";
import { buildScreen, readScreen, sayScreen } from "@/lib/core/screens";
import type { CoreGraph } from "@/lib/core/types";

const core = createCore(JSON.parse(readFileSync("public/demo/core.json", "utf8")) as CoreGraph);
const main = results(core).filter((r) => r.session === "race");
const season = main[0].seasonId;
const race = main[0].raceId;
const [champion] = standings(core, season);
const team = standings(core, season, "team")[0].key;
const KINDS = { driver: champion.key, team, race, season, career: CAREER };
const posters = Object.values(KINDS).map((i) => posterOf(core, i)!);
const more = (p: PosterData, d: DesignId) => ({ crowd: d === "pulse" ? crowdOf(core, p) : undefined, fight: d === "duel" ? fightOf(core, p) : undefined, climb: d === "climb" ? climbOf(core, p) : undefined });

describe("what a poster is made of", () => {
  it("is there for a driver, a constructor, a race, a season and the career, each design with a word on how it is read", () => {
    expect(posters.map((p) => p?.kind)).toEqual(Object.keys(KINDS));
    for (const p of posters) {
      expect(p.figures.length, p.kind).toBeGreaterThan(3);
      // What usually stands on it is the beginning of what can stand on it.
      for (const f of p.figures) expect(p.pool, p.kind).toContainEqual(f);
      expect(new Set(p.pool.map(([k]) => k)).size, p.kind).toBe(p.pool.length);
      expect(p.word.length).toBeLessThanOrEqual(p.title.length);
      expect(posterText(p) + JSON.stringify(p.pool)).not.toMatch(/undefined|NaN|null/);
      for (const d of designsFor(p.kind)) expect(readsOf(p, d.id).length, `${p.kind} ${d.id}`).toBeGreaterThan(30);
    }
  });
  it("takes the design that was asked for only where it can be drawn", () => {
    expect(designOf("race", "duel")).toBe("circuits");
    expect(designOf("race", "wheel")).toBe("wheel");
    expect(designOf("driver", "nothing")).toBe("city");
    expect(designOf("career", null)).toBe("wheel");
  });
  it("holds everybody of a race in the order of the flag, the winner first and nobody lapped on the circuit", () => {
    const p = posterOf(core, race)!;
    const own = main.filter((r) => r.raceId === race && r.status !== "dns");
    expect(p.race!.cars).toHaveLength(own.length);
    expect(p.race!.cars[0]).toMatchObject({ place: 1, back: 0, node: own.find((r) => r.finishPosition === 1)!.driverId });
    const places = p.race!.cars.flatMap((x) => x.place ?? []);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    for (const [i, x] of p.race!.cars.entries()) { const r = own.find((q) => q.driverId === x.node)!; if (i && r.lapsCompleted !== own.find((q) => q.finishPosition === 1)!.lapsCompleted) expect(x.back).toBeNull(); if (x.back != null) expect(x.back).toBeGreaterThanOrEqual(0); }
  });
  it("climbs to the points of the table, sprints included", () => {
    const p = posterOf(core, season)!;
    const { lines, rounds } = climbOf(core, p);
    expect(rounds).toBe(p.slots.length);
    for (const r of standings(core, season)) expect(lines.find((l) => l.name === core.nodes[r.key].n)!.points.at(-1)).toBeCloseTo(r.points, 5);
    const own = climbOf(core, posterOf(core, champion.key)!);
    const year = core.nodes[season].a![0];
    expect(own.lines.find((l) => l.name === year)!.points.at(-1)).toBeCloseTo(champion.points, 5);
    expect(own.lines.filter((l) => l.rank === 1 && !l.quiet)).toHaveLength(1);
    for (const l of [...lines, ...own.lines]) l.points.forEach((v, i) => expect(v).toBeGreaterThanOrEqual(i ? l.points[i - 1] - 10 : -10));
  });
  it("sets the first against the second of a season, and anybody against a rival that can be chosen", () => {
    const f = fightOf(core, posterOf(core, season)!)!;
    expect(f.run.sides).toEqual(standings(core, season).slice(0, 2).map((r) => r.key));
    expect(f.lead).toHaveLength(f.run.steps.length);
    const p = posterOf(core, champion.key)!;
    const rivals = rivalsOf(core, p);
    expect(rivals).not.toContain(champion.key);
    expect(new Set(rivals).size).toBe(rivals.length);
    // Whoever drove the other car stands first.
    const cars = new Map(main.filter((r) => r.driverId === champion.key).map((r) => [r.raceId, r.teamId]));
    expect(main.some((r) => r.driverId === rivals[0] && cars.get(r.raceId) === r.teamId)).toBe(true);
    const other = rivals.at(-1)!;
    expect(fightOf(core, p, other)!.run.sides).toEqual([champion.key, other]);
    expect(fightOf(core, p, champion.key)!.run.sides[1]).toBe(rivals[0]);
    expect(subOf(p, "duel", fightOf(core, p, other))).toContain(core.nodes[other].n);
    expect(subOf(p, "city", null)).toBe(p.sub);
  });
  it("lights the one it is about among all others", () => {
    const crowd = crowdOf(core, posterOf(core, champion.key)!);
    expect(crowd.filter((l) => l.rank === 1).map((l) => l.node)).toEqual([champion.key]);
    for (const l of crowd) expect(l.q).toHaveLength(posterOf(core, champion.key)!.slots.length);
  });
});

/** A canvas that draws nothing and remembers every number that is not one. */
const wrong: string[] = [];
const sheet = (w: number, h: number) => {
  const el = { width: w, height: h, getContext: () => ctx } as unknown as HTMLCanvasElement;
  const kept: Record<string, unknown> = { canvas: el };
  const ctx = new Proxy(kept, {
    get: (o, k: string) => {
      if (k in o) return o[k];
      return (...a: unknown[]) => {
        if (a.some((x) => typeof x === "number" && !Number.isFinite(x))) wrong.push(`${k}(${a.join(", ")})`);
        if (k === "measureText") return { width: String(a[0]).length * 40, actualBoundingBoxLeft: 0, actualBoundingBoxRight: String(a[0]).length * 40, actualBoundingBoxAscent: 70 };
        if (/^create.*Gradient$/.test(k)) return { addColorStop: (t: number, c: string) => { if (!(t >= 0 && t <= 1) || !/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c)) wrong.push(`addColorStop(${t}, ${c})`); } };
        if (k === "createImageData") return { data: new Uint8ClampedArray((a[0] as number) * (a[1] as number) * 4) };
        return k === "createPattern" ? {} : undefined;
      };
    },
    has: () => true,
  }) as unknown as CanvasRenderingContext2D;
  return el;
};
describe("drawing", () => {
  beforeAll(() => {
    vi.stubGlobal("document", { createElement: () => sheet(1, 1) });
    vi.stubGlobal("Path2D", class { moveTo() {} lineTo() {} closePath() {} });
    return () => vi.unstubAllGlobals();
  });
  const fonts = { sans: "a", mono: "b", cut: "c" };
  const looks = GROUNDS.flatMap((g, i) => [{ ground: g.id, light: LIGHTS[i].id }]);

  // One test for each kind, so that a slow machine has the whole time for every one of them.
  it.each(posters.map((p) => [p.kind, p] as const))("works in every size, on every ground, while it grows, and names a race for places on it: %s", (_, p) => {
    for (const { id } of designsFor(p.kind)) for (const [n, f] of SHEETS.entries()) {
      const where = `${p.kind} ${id} ${f.id}`;
      const look = looks[n % looks.length];
      const hit = [0, 0.4, 1].map((grow) => drawPoster(sheet(f.w, f.h).getContext("2d")!, f.w, f.h, p, { design: id, ...look, words: (["large", "small", "none"] as const)[n % 3], sub: p.sub, figures: p.figures, more: more(p, id) }, fonts, { grow, at: n % 2 ? 1 : -1 })).at(-1)!;
      expect(wrong.splice(0), where).toEqual([]);
      const found = new Set<number>();
      for (let x = 5; x < f.w; x += 11) for (let y = 5; y < f.h; y += 11) found.add(hit(x, y));
      // Asked once for all places: an expectation of its own for each of them took most of the time of this test.
      expect([...found].filter((i) => !(i >= -1 && i < p.slots.length)), where).toEqual([]);
      // Only the points of a driver over several seasons have no race of their own at a place.
      if (!(id === "climb" && (p.kind === "driver" || p.kind === "team"))) expect(found.size, where).toBeGreaterThan(Math.min(4, p.slots.length / 2));
    }
  }, 60_000);
  it("works as a small picture alone, and with nothing more than one race", () => {
    const only = main[0].day;
    for (const i of Object.values(KINDS)) {
      const p = posterOf(core, i, only);
      if (!p) continue;
      for (const { id } of designsFor(p.kind)) drawPoster(sheet(720, 720).getContext("2d")!, 720, 720, p, { design: id, ground: "night", light: "own", words: "none", sub: "", figures: [], more: { crowd: crowdOf(core, p), fight: fightOf(core, p, undefined, only), climb: climbOf(core, p, only) } }, fonts, { seal: "bare" });
      expect(wrong.splice(0), p.kind).toEqual([]);
    }
  });
});

describe("the lines that open a poster", () => {
  it("name whom it is about, a season or a race, and the design", () => {
    const who = core.nodes[champion.key].n;
    const year = core.nodes[season].a![0];
    for (const line of ["poster", `poster ${who}`, `poster ${who} city`, `poster ${year} letters`, `poster ${core.nodes[race].n}`, `poster ${core.nodes[race].n} wheel`, "poster entire career climb"]) {
      const spec = readScreen(core, line);
      expect(spec?.id, line).toBe("poster");
      const again = readScreen(core, sayScreen(core, spec!))!;
      const block = [spec!, again].map((s) => buildScreen(core, s)!.views[0].blocks[0]);
      expect(block[1], line).toEqual(block[0]);
      const b = block[0] as { node: number; design?: string };
      expect(b.design, line).toBe(DESIGNS.find((d) => line.endsWith(` ${d.id}`))?.id);
      expect(b.node, line).toBe(line.includes(who) ? champion.key : line.includes(core.nodes[race].n) ? race : line.includes(year) ? season : CAREER);
    }
  });
  it("offers every driver, constructor and race under a heading of its own", () => {
    const s = buildScreen(core, { id: "poster", keys: [nodeKey(core.nodes[race])] })!;
    const groups = new Set(s.controls![0].options.map(([, , g]) => g));
    expect([...groups]).toEqual(expect.arrayContaining(["Drivers", "Constructors"]));
    expect(s.controls![0].options.some(([v]) => v === nodeKey(core.nodes[race]))).toBe(true);
    expect(s.controls![0].value).toBe(nodeKey(core.nodes[race]));
    // Only a design that a race has is taken.
    expect((buildScreen(core, { id: "poster", keys: [nodeKey(core.nodes[race])], opt: { design: "duel" } })!.views[0].blocks[0] as { design?: string }).design).toBeUndefined();
  });
});
