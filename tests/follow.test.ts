/** Following somebody, what is new about them, the round numbers ahead and the same days of the year. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildDevFixture } from "@/ingestion/adapters/dev-fixture";
import { graphOfDataset } from "@/lib/core/from-dataset";
import { command } from "@/lib/core/commands";
import { results, standings } from "@/lib/core/facts";
import { createCore, isoDay, ofKind, type Core } from "@/lib/core/model";
import { marksAhead, newsOf } from "@/lib/core/news";
import { readScreen, screenOf } from "@/lib/core/screens";
import { follows, followedLinks, MAX_FOLLOWED, parseFollowed, whoOf, withFollowed, type Followed } from "@/lib/follow";

const max: Followed = { k: "driver", id: "5", n: "Max Verstappen" };
describe("following", () => {
  it("keeps a strict list that finds a name again under a new number", () => {
    expect(withFollowed([], max, true)).toEqual([max]);
    expect(follows([max], { ...max, id: "99" })).toBe(true);
    expect(follows([max], { ...max, k: "team" })).toBe(false);
    expect(withFollowed([max], { ...max, id: "99" }, false)).toEqual([]);
    const full = Array.from({ length: MAX_FOLLOWED }, (_, i): Followed => ({ k: "driver", id: String(i + 100), n: `D${i}` }));
    expect(withFollowed(full, max, true)).toBe(full);
  });
  it("lets nothing out of storage reach a rule of style", () => {
    expect(parseFollowed([max, { k: "driver", id: '5"]{}', n: "x" }, { k: "race", id: "1", n: "x" }, null, 4], [])).toEqual([max]);
    expect(parseFollowed("no", [])).toEqual([]);
    // The page of driver 5 is not the one of driver 50.
    expect(followedLinks([max])).toEqual(['[href="/drivers/5"]', '[href^="/drivers/5?"]']);
  });
});

describe("news of a career", () => {
  let core: Core;
  beforeAll(() => { core = createCore(graphOfDataset(buildDevFixture())); });
  afterAll(() => undefined);
  it("states place, points and the last races as the records do", () => {
    for (const k of ["driver", "team"] as const) for (const i of ofKind(core, k)) {
      const own = results(core).filter((r) => (k === "team" ? r.teamId : r.driverId) === i);
      const n = newsOf(core, i);
      if (!own.length) { expect(n).toBeNull(); continue; }
      const row = standings(core, own.at(-1)!.seasonId, k).find((r) => r.key === i)!;
      expect([n!.place, n!.points]).toEqual([row.position, row.points]);
      expect(n!.last.length).toBe(Math.min(5, new Set(own.filter((r) => r.session === "race").map((r) => r.raceId)).size));
      expect(n!.gained).toBeLessThanOrEqual(n!.points);
    }
  });
  it("knows what is missing to the next round number", () => {
    const all = ofKind(core, "driver").flatMap((i) => marksAhead(core, i));
    expect(all.length).toBeGreaterThan(0);
    for (const m of all) { expect(m.missing).toBeGreaterThan(0); expect(m.now + m.missing).toBeCloseTo(m.mark); expect(m.now).toBeGreaterThan(0); }
  });
  it("shows only races of the same days, and of the month that is chosen", () => {
    const month = Number(isoDay(results(core)[0].day).slice(5, 7));
    const s = screenOf(core, { id: "dates", opt: { month: String(month) } })!;
    expect(s.nodes!.length).toBeGreaterThan(0);
    for (const n of s.nodes!) expect(Number(isoDay(results(core).find((r) => r.raceId === n)!.day).slice(5, 7))).toBe(month);
    expect(readScreen(core, "within reach constructors")).toMatchObject({ id: "ahead", opt: { of: "teams" } });
  });
  it("follows by a line, and refuses a name it does not know", () => {
    const i = newsOf(core, ofKind(core, "driver")[0])!.node;
    expect(command(core, `follow ${core.nodes[i].n}`)).toEqual({ do: "follow", of: i, on: true });
    expect(command(core, `unfollow ${core.nodes[i].n}`)).toEqual({ do: "follow", of: i, on: false });
    expect(command(core, "follow nobody at all")).toBeNull();
    expect(whoOf(core, i)).toMatchObject({ k: "driver", n: core.nodes[i].n });
  });
});
