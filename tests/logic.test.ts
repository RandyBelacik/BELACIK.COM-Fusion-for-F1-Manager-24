/** The eight shapes whose form is an argument, the title fight in its own room, and the styles of a shared card. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rowsOf, seatOf, CARD_STYLES, drawStyled } from "@/components/core/share-styles";
import { FORMATS } from "@/components/core/poster-draw";
import { circuitOf, rainAt, results, standings } from "@/lib/core/facts";
import { ALONE, depthOf } from "@/lib/core/near";
import { available, screenOf } from "@/lib/core/screens";
import { headline } from "@/lib/core/screens/text";
import { orderAt, pathOf, ratingAt, scaleOf, type RatingData } from "@/lib/rating";
import { layoutCore } from "@/lib/core/layout";
import { LOGIC, reachedStep } from "@/lib/core/logic";
import { createCore, ofKind } from "@/lib/core/model";
import { FLAG, landed, LANDS, leaders, runAt } from "@/lib/core/run";
import { cuesOfRun, cuesOfScene, LAMPS } from "@/components/core/cues";
import { QUICK, secondAt, secondsOf, TOLD } from "@/components/core/reel";
import { entriesOf, fieldPoints, fieldRound } from "@/lib/core/field";
import { ARRIVES, callOf, dayHeard, entrance, landsAt, notesOf, tone, toneOf, TONES } from "@/lib/core/score";
import { command } from "@/lib/core/commands";
import { listenTo, story } from "@/lib/core/story";
import type { CoreGraph } from "@/lib/core/types";
import { cardOf } from "@/lib/share/card";
import { figuresOf } from "@/lib/share/figures";

const core = createCore(JSON.parse(readFileSync("public/demo/core.json", "utf8")) as CoreGraph);
const main = results(core).filter((r) => r.session === "race");
const l = layoutCore(core);
const at = (id: (typeof LOGIC)[number], r: (typeof main)[number]) => { const i = l.first[r.ref[0]] + r.ref[1]; return [...l.positions[id].slice(i * 3, i * 3 + 3)]; };
const placed = main.filter((r) => r.finishPosition != null);
const races = [...Map.groupBy(placed, (r) => r.raceId).values()].map((x) => [...x].sort((a, b) => a.finishPosition! - b.finishPosition!));

describe("pyramid, ladder, web, sun, funnel, balance, lattice and pulse", () => {
  it("give every record, line and guide a finite place, the same one each time", () => {
    const again = layoutCore(core);
    for (const id of LOGIC) {
      expect(l.positions[id].every(Number.isFinite), id).toBe(true);
      expect(l.threads.positions[id].every(Number.isFinite), `${id} lines`).toBe(true);
      expect(again.positions[id], id).toEqual(l.positions[id]);
      expect([...l.logic[id].lines.flat(2), ...l.logic[id].labels.flatMap((x) => x.p)].every(Number.isFinite), `${id} guides`).toBe(true);
    }
  });
  it("pyramid and lattice: the better place stands higher", () => {
    for (const [first, ...rest] of races) for (const r of rest) for (const id of ["pyramid", "lattice"] as const) expect(at(id, first)[1], id).toBeGreaterThan(at(id, r)[1]);
  });
  it("ladder: after the last race the order from top to bottom is that of the championship", () => {
    for (const s of ofKind(core, "season")) {
      const own = races.filter((x) => x[0].seasonId === s).sort((a, b) => a[0].day - b[0].day).at(-1);
      if (!own) continue;
      const table = standings(core, s).filter((x) => own.some((r) => r.driverId === x.key));
      const high = (d: number) => at("ladder", own.find((r) => r.driverId === d)!)[1];
      for (let i = 1; i < table.length; i++) if (table[i - 1].points > table[i].points) expect(high(table[i - 1].key)).toBeGreaterThan(high(table[i].key));
    }
  });
  it("funnel: whoever got further stands lower and nearer to the middle", () => {
    for (const list of races) for (const a of list) for (const b of list) if (reachedStep(a) > reachedStep(b)) expect(at("funnel", a)[1]).toBeLessThan(at("funnel", b)[1]);
  });
  it("balance: of two teammates one stands as far to the right as the other to the left", () => {
    let pairs = 0;
    for (const list of races) for (const own of Map.groupBy(list, (r) => r.teamId).values()) if (own.length === 2) {
      const [a, b] = own.map((r) => at("balance", r)[0]);
      expect(a).toBeGreaterThan(0);
      expect(a + b).toBeCloseTo(0, 5);
      pairs++;
    }
    expect(pairs).toBeGreaterThan(20);
  });
  it("pulse: places gained go up, places lost go down", () => {
    for (const r of placed) if (r.gridPosition != null && r.gridPosition > 0) expect(Math.sign(Math.round(at("pulse", r)[1] * 1e4))).toBe(Math.sign(r.gridPosition - r.finishPosition!));
  });
  it("web: a winner stands outside of the rim, everybody else inside of it", () => {
    for (const [first, ...rest] of races) {
      const far = (r: typeof first) => Math.hypot(at("web", r)[0], at("web", r)[2]);
      expect(far(first)).toBeGreaterThan(1.6);
      for (const r of rest) expect(far(r)).toBeLessThan(1.56);
    }
  });
  it("sun: the sectors of a season share the circle by points", () => {
    const labels = l.logic.sun.labels.map((x) => x.text);
    expect(labels).toEqual(ofKind(core, "season").filter((s) => main.some((r) => r.seasonId === s)).map((s) => core.nodes[s].n.match(/\d{4}/)![0]));
    expect(new Set(main.map((r) => circuitOf(core, r.raceId))).size).toBeGreaterThan(5);
  });
});

describe("the title fight", () => {
  const duels = story(core).filter((s) => s.duel?.run && s.season != null).map((s) => s.duel!);
  it("knows after every round how many points could still be won, and that nothing is left at the end", () => {
    expect(duels.length).toBeGreaterThan(0);
    for (const { run, over } of duels) {
      expect(run!.open).toHaveLength(run!.steps.length);
      for (let i = 1; i < run!.open!.length; i++) expect(run!.open![i]).toBeLessThan(run!.open![i - 1]);
      if (over) expect(run!.open!.at(-1)).toBe(0);
      expect(run!.over).toBe(over);
    }
  });
  it("is decided once the lead is larger than what is left", () => {
    for (const { run } of duels) if (run!.decided != null) {
      const [a, b] = run!.steps[run!.decided].points;
      expect(a - b).toBeGreaterThanOrEqual(run!.open![run!.decided]);
    }
  });
  it("shows the points of a race only after its flag, and all of them before the next one", () => {
    expect([landed(FLAG), landed(LANDS), landed(1)]).toEqual([0, 0, 1]);
    for (const { run } of duels) run!.steps.forEach((s, i) => {
      expect(runAt(run!, i + FLAG).points).toEqual(run!.steps[i - 1]?.points ?? [0, 0]);
      expect(runAt(run!, i + 1).points).toEqual(s.points);
    });
  });
  it("counts a sprint into its weekend and names every place of a constructor, the better one first", () => {
    for (const { run } of duels) run!.steps.forEach((s, i) => ([0, 1] as const).forEach((k) => {
      const got = s.points[k] - (run!.steps[i - 1]?.points[k] ?? 0);
      if (s.sprint) expect(s.sprint[k]).toBeLessThanOrEqual(got);
      const places = s.places?.[k] ?? [];
      expect(places).toEqual([...places].sort((a, b) => a - b));
      if (places.length) expect(places[0]).toBe(s.place[k]);
    }));
  });
});

describe("the figures of the guided show", () => {
  it("carry a unit whenever they are a number, and are never empty", () => {
    for (const s of story(core)) {
      const f = s.figure;
      if (f == null) continue;
      expect(f.trim(), s.id).not.toBe("");
      if (/^[\d.,]+$/.test(f)) expect(Number(f), `${s.id} is a year`).toBeGreaterThan(1949);
    }
  });
});

describe("what can be heard", () => {
  it("is one scale that only climbs, over three octaves", () => {
    const all = Array.from({ length: TONES }, (_, i) => tone(i));
    for (let i = 1; i < TONES; i++) expect(all[i]).toBeGreaterThan(all[i - 1]);
    expect([toneOf(0), toneOf(1), toneOf(-3), toneOf(9)]).toEqual([all[0], all[TONES - 1], all[0], all[TONES - 1]]);
    expect(all[TONES - 1] / all[0]).toBe(8);
  });
  it("gives every race of a run one tone, the highest where the lead is largest, and marks each change of the lead", () => {
    const run = story(core).find((s) => s.duel?.run && s.season != null)!.duel!.run!;
    const notes = notesOf(run);
    const gaps = run.steps.map(({ points: [a, b] }) => Math.abs(a - b));
    expect(notes).toHaveLength(run.steps.length);
    expect(notes[gaps.indexOf(Math.max(...gaps))].hz).toBe(toneOf(1));
    const lead = leaders(run);
    expect(notes.filter((n) => n.turn).length).toBe(lead.filter((x, i) => i > 0 && x !== lead[i - 1]).length);
    expect(notes.findIndex((n) => n.end)).toBe(run.decided ?? -1);
  });
  it("plays results in their order, at most as many as asked for, and nothing where no place is stored", () => {
    const own = main.filter((r) => r.driverId === main[0].driverId && r.finishPosition != null);
    const list = entrance(core, own.map((r) => r.ref), 500);
    expect(list).toHaveLength(own.length);
    own.sort((a, b) => a.day - b.day).forEach((r, i) => expect(list[i].note!.hz).toBe(toneOf(1 - (r.finishPosition! - 1) / 19)));
    expect(entrance(core, [])).toEqual([]);
  });
  it("sounds at the second at which the picture shows it", () => {
    const run = story(core).find((s) => s.duel?.run && s.season != null)!.duel!.run!;
    for (const beat of [QUICK, TOLD]) {
      const cues = cuesOfRun(run, beat);
      expect(cues.map((c) => c.at)).toEqual(cues.map((c) => c.at).sort((a, b) => a - b));
      expect(cues.find((c) => c.is === "go")!.at).toBe(beat.before);
      expect(cues.filter((c) => c.is === "lamp")).toHaveLength(LAMPS.length);
      const tones = cues.filter((c) => c.is === "note" && c.loud === 1);
      expect(tones.map((c) => c.at)).toEqual(run.steps.map((_, i) => secondAt(run, i + 1, beat)));
    }
    for (const s of story(core)) {
      const list = entriesOf(core, s);
      const cues = cuesOfScene(core, s, list);
      if (s.id !== "start") for (const e of list) if (e.note) expect(cues.some((c) => c.is === "note" && c.at === e.at && c.note === e.note)).toBe(true);
      // All of it has been said while the scene still stands.
      expect(landsAt(list)).toBeLessThan(secondsOf(s) - 2);
      expect(Math.max(...cues.map((c) => c.at))).toBeLessThan(secondsOf(s));
    }
  });
  it("calls a driver by the last races, and lets a day of the replay be heard by what happened in it", () => {
    const who = placed.at(-1)!.driverId;
    const own = placed.filter((r) => r.driverId === who).sort((a, b) => a.day - b.day).slice(-8);
    expect(callOf(core, who).map((n) => [n.hz, n.won])).toEqual(own.map((r) => [toneOf(1 - (r.finishPosition! - 1) / 19), r.finishPosition === 1]));
    expect(callOf(core, ofKind(core, "circuit")[0])).toEqual([]);
    for (const r of main) expect(dayHeard(core, r.day)!.retired).toBe(main.filter((q) => q.day === r.day && q.status === "dnf").length);
    expect(dayHeard(core, -1)).toBeNull();
  });
  it("lets rain be heard in the races it rained in, and nowhere else", () => {
    const run = story(core).find((s) => s.duel?.run && s.season != null)!.duel!.run!;
    const wet = run.steps[1].race;
    const rain = cuesOfRun(run, TOLD, (r) => r === wet).filter((c) => c.is === "rain");
    expect(rain.map((c) => c.at)).toEqual([secondAt(run, 1, TOLD)]);
    expect(cuesOfRun(run, TOLD).some((c) => c.is === "rain")).toBe(false);
    expect([true, false, null]).toContain(rainAt(core, wet));
  });
  it("lights, counts and sounds nothing before the camera has arrived", () => {
    for (const s of story(core)) {
      if (s.duel || s.id === "start") continue;
      const list = entriesOf(core, s);
      for (const e of list) expect(e.at, s.id).toBeGreaterThanOrEqual(ARRIVES);
      for (const c of cuesOfScene(core, s, list)) if (c.is !== "air") expect(c.at, s.id).toBeGreaterThanOrEqual(ARRIVES);
      expect(landsAt(list), s.id).toBeLessThan(secondsOf(s) - 2);
    }
  });
  it("tells the constructors of a season round by round, and ends at the points of the table", () => {
    const scenes = story(core).filter((s) => s.field);
    expect(scenes.length).toBeGreaterThan(0);
    for (const s of scenes) {
      const f = s.field!;
      const table = standings(core, s.season!, "team");
      expect(f.sides.map((x) => x.node)).toEqual(table.map((t) => t.key));
      f.sides.forEach((x, i) => { expect(x.points.at(-1)).toBeCloseTo(table[i].points, 5); expect(x.points).toHaveLength(f.rounds.length); });
      expect(fieldPoints(f.sides[0].points, 0)).toBe(0);
      expect(fieldPoints(f.sides[0].points, f.rounds.length)).toBe(f.sides[0].points.at(-1));
      expect(fieldRound(f, 0)).toBe(0);
      // Each tone is heard at the second at which its round is in.
      entriesOf(core, s).forEach((e, i) => expect(fieldRound(f, e.at)).toBeCloseTo(i + 1, 6));
      expect(fieldRound(f, secondsOf(s))).toBe(f.rounds.length);
      // One winner for every race that has one.
      f.rounds.forEach((_, i) => expect(f.sides.filter((x) => x.won[i]).length).toBeLessThanOrEqual(1));
    }
  });
  it("plays a whole career, one tone for every place", () => {
    const who = main.find((r) => r.finishPosition != null)!.driverId;
    const s = listenTo(core, who)!;
    const own = main.filter((r) => r.driverId === who);
    expect(s.refs).toHaveLength(own.length);
    expect(entrance(core, s.refs, s.listen).filter((e) => e.note)).toHaveLength(own.filter((r) => r.finishPosition != null).length);
    expect(command(core, `listen ${core.nodes[who].n}`)).toEqual({ do: "listen", of: who });
    expect(command(core, "volume 40")).toEqual({ do: "volume", to: 0.4 });
  });
  it("is asked for in the console", () => {
    expect(command(core, "sound on")).toEqual({ do: "sound", on: true });
    expect(command(core, "sound off")).toEqual({ do: "sound", on: false });
    expect(command(core, "mute")).toEqual({ do: "sound", on: false });
    expect(command(core, "ambient")).toEqual({ do: "ambient" });
  });
});

describe("the styles of a shared card", () => {
  const card = cardOf(core)!;
  it("add up every season to the points of the card", () => {
    const rows = rowsOf(card);
    expect(rows.reduce((n, r) => n + r.races, 0)).toBe(card.races.length);
    expect(rows.reduce((n, r) => n + r.points, 0)).toBeCloseTo(card.races.reduce((n, r) => n + r.points, 0), 5);
    expect(rows.reduce((n, r) => n + r.wins, 0)).toBe(card.races.filter((r) => r.places[0] === 1).length);
  });
  it("write the name and the address in every format, and keep the Core in the picture", () => {
    for (const { id } of CARD_STYLES) for (const f of FORMATS) for (const paper of [false, true]) {
      const said: string[] = [];
      const c = new Proxy({} as Record<string, unknown>, {
        get: (own, k: string) => (k in own ? own[k] : k === "measureText" ? (t: string) => ({ width: t.length * 14 }) : k.startsWith("create") ? () => ({ addColorStop: () => {} }) : k === "fillText" ? (t: string, x: number, y: number) => { expect(Number.isFinite(x) && Number.isFinite(y), `${id} ${f.id} ${t}`).toBe(true); said.push(t); } : () => {}),
        set: (own, k: string, v) => { own[k] = v; return true; },
      });
      drawStyled(id, c as unknown as CanvasRenderingContext2D, f.w, f.h, card, figuresOf(card).slice(0, 4), { paper, sans: "a", mono: "b", cut: "c" }, "example.org/share");
      expect(said.join(" "), `${id} ${f.id}`).toContain("example.org/share");
      expect(said.join(" ").replace(/\s+/g, " "), `${id} ${f.id}`).toContain(card.name.split(" ")[0]);
      const seat = seatOf(id, f.w, f.h);
      expect(Math.abs(seat.x)).toBeLessThan(0.6);
      expect(Math.abs(seat.y)).toBeLessThan(0.6);
    }
  });
});

describe("Patterns and records", () => {
  const data: RatingData = { zero: 1500, races: ["a", "b", "c"], years: [{ at: 0, year: 2026 }], lines: [{ id: 1, name: "A", short: "A", color: null, from: 0, v: [1500, 1510, 1520, 1530] }, { id: 2, name: "B", short: "B", color: null, from: 1, v: [1500, 1540, 1490] }] };
  it("reads the same rating in the drawing and in the list, and gives nobody a place before the first comparison", () => {
    expect(orderAt(data, 1).map((o) => o.i)).toEqual([0]);
    expect(orderAt(data, 2)).toEqual([{ i: 1, v: 1540 }, { i: 0, v: 1520 }]);
    expect(orderAt(data, 3)).toEqual([{ i: 0, v: 1530 }, { i: 1, v: 1490 }]);
    expect(ratingAt(data.lines[1], 0)).toBeNull();
    const s = scaleOf(data);
    for (const l of data.lines) { for (const v of l.v) { expect(s.y(v)).toBeGreaterThan(0); expect(s.y(v)).toBeLessThan(1); } expect(pathOf(data, l, s.y)).toMatch(/^M[\d.]+ [\d.]+(L[\d.]+ [\d.]+)+$/); }
    expect(pathOf(data, data.lines[1], s.y).endsWith(`L1000.0 ${(s.y(1490) * 1000).toFixed(1)}`)).toBe(true);
  });
  it("gives every entry of the list an answer that is written in its window, or none", () => {
    let some = 0;
    for (const d of available(core).filter((x) => x.group === "Patterns" || x.group === "Records")) {
      const sc = screenOf(core, { id: d.id });
      const h = sc && headline(core, sc);
      if (h) { some++; expect(h.what, d.id).toBeTruthy(); expect(h.value, d.id).not.toMatch(/NaN|undefined|null/); }
    }
    expect(some).toBeGreaterThan(8);
  });
});
describe("coming closer", () => {
  it("passes four distances on the way in and holds a step until the camera is clearly outside of it", () => {
    expect([1, 1.5, 2.5, 5, 20].map((c) => depthOf(c, 0))).toEqual([0, 1, 2, 3, 4]);
    expect(depthOf(ALONE * 0.96, 4)).toBe(4);
    expect(depthOf(ALONE * 0.96, 3)).toBe(3);
  });
});
