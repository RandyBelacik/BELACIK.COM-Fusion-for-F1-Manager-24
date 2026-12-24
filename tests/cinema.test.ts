/** The seven shapes made for the eye, and how the show is lit, timed and filmed. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { QUICK, secondAt, secondsOf, sinceEnd, stepsAt, TOLD } from "@/components/core/reel";
import { HOME } from "@/components/core/gl";
import { command } from "@/lib/core/commands";
import { results } from "@/lib/core/facts";
import { FIGURES } from "@/lib/core/figures";
import { FILM, FILM_PARTS, gradeOf, lensOf, parseFilm, takesOf } from "@/lib/core/film";
import { FORMATIONS, layoutCore } from "@/lib/core/layout";
import { createCore } from "@/lib/core/model";
import { shapeStory, story } from "@/lib/core/story";
import type { CoreGraph } from "@/lib/core/types";

const core = createCore(JSON.parse(readFileSync("public/demo/core.json", "utf8")) as CoreGraph);
const main = results(core).filter((r) => r.session === "race" && r.finishPosition != null);
const l = layoutCore(core);
const set = core.sets.findIndex((s) => s.id === "results");
const at = (id: (typeof FIGURES)[number], r: (typeof main)[number]) => { const i = l.first[set] + r.ref[1]; return [...l.positions[id].slice(i * 3, i * 3 + 3)]; };
const races = [...Map.groupBy(main, (r) => r.raceId).values()].map((x) => [...x].sort((a, b) => a.finishPosition! - b.finishPosition!));

describe("galaxy, tunnel, bloom, aurora, nova, knot and fountain", () => {
  it("give every record and every line a finite place, the same one each time", () => {
    const again = layoutCore(core);
    for (const id of FIGURES) {
      expect(l.positions[id].every(Number.isFinite), id).toBe(true);
      expect(l.threads.positions[id].every(Number.isFinite), `${id} lines`).toBe(true);
      expect(again.positions[id], id).toEqual(l.positions[id]);
      expect(l.figures[id].lines.flat(2).every(Number.isFinite), `${id} guides`).toBe(true);
    }
  });
  it("mean what is written under them: the better place stands where it is said to", () => {
    for (const [first, ...rest] of races) for (const r of rest.slice(3)) {
      expect(at("aurora", first)[1]).toBeGreaterThan(at("aurora", r)[1]);
      const far = (p: number[]) => Math.hypot(...p);
      expect(far(at("nova", first))).toBeGreaterThan(far(at("nova", r)));
      const out = (p: number[]) => Math.hypot(p[0], p[2]);
      expect(out(at("fountain", first))).toBeGreaterThan(out(at("fountain", r)));
    }
  });
  it("tunnel: the later the race, the deeper", () => {
    const byDay = [...races].sort((a, b) => a[0].day - b[0].day);
    expect(at("tunnel", byDay.at(-1)![0])[2]).toBeLessThan(at("tunnel", byDay[0][0])[2]);
  });
});

describe("the show", () => {
  const scenes = story(core);
  it("leaves time to read every scene, at four words a second at most", () => {
    for (const s of [...scenes, ...shapeStory()]) {
      const words = [s.head, s.title, s.figure ?? "", s.text].join(" ").split(/\s+/).filter(Boolean).length;
      expect(secondsOf(s), s.title).toBeGreaterThanOrEqual(9.5);
      expect(secondsOf(s) * takesOf(FILM), s.title).toBeGreaterThan(words / 4 + 2);
    }
  });
  it("tells a duel from its first race to its last, and then waits", () => {
    const run = scenes.find((s) => s.duel?.run)!.duel!.run!;
    for (const beat of [TOLD, QUICK]) {
      expect(stepsAt(run, 0, beat)).toBeLessThanOrEqual(0);
      const end = secondAt(run, run.steps.length, beat);
      expect(stepsAt(run, end + 0.01, beat)).toBeGreaterThanOrEqual(run.steps.length - 0.01);
      expect(Math.abs(sinceEnd(run, end, beat))).toBeLessThan(0.05);
    }
    expect(secondsOf(scenes.find((s) => s.duel?.run)!)).toBeGreaterThan(secondAt(run, run.steps.length, TOLD) + 4);
  });
  it("shows every shape once, each with its meaning and a place for the camera", () => {
    expect(shapeStory().map((s) => s.form)).toEqual(FORMATIONS.map((f) => f.id));
    for (const f of FORMATIONS) expect(HOME[f.id].dist, f.id).toBeGreaterThan(0);
    for (const s of scenes) expect(FORMATIONS.some((f) => f.id === s.form), s.id).toBe(true);
    expect(command(core, "show shapes")).toEqual({ do: "reelshapes" });
  });
});

describe("light, lens and pace", () => {
  it("are read strictly from the browser", () => {
    for (const bad of [null, 3, "x", { light: "neon", lens: {}, pace: 1 }]) expect(parseFilm(bad, FILM)).toEqual(FILM);
    expect(parseFilm({ light: "noir", words: "none", more: 1 }, FILM)).toEqual({ ...FILM, light: "noir", words: "none" });
  });
  it("can each be chosen, and the first look changes nothing", () => {
    for (const p of FILM_PARTS) for (const x of p.list) { const f = parseFilm({ [p.id]: x.id }, FILM); expect(f[p.id]).toBe(x.id); expect(lensOf(f)).toBeGreaterThan(0); expect(takesOf(f)).toBeGreaterThan(0); }
    expect(gradeOf(FILM)).toEqual({ keep: 1, low: [1, 1, 1], high: [1, 1, 1] });
    expect(lensOf(FILM)).toBe(1);
    expect(command(core, "light noir")).toEqual({ do: "film", part: "light", id: "noir" });
    expect(command(core, "lens wide")).toEqual({ do: "film", part: "lens", id: "wide" });
    expect(command(core, "light pink")).not.toMatchObject({ do: "film" });
  });
});
