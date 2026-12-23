import { describe, expect, it } from "vitest";
import { extractF1m24 } from "@/ingestion/adapters/f1m24/adapter";
import { advance, endRun, STAGES, stageStatus, startRun } from "@/ingestion/browser/stages";
import { nodePlatform } from "@/ingestion/platform/node";
import { buildSyntheticDb, wrapAsGvas } from "./helpers/synthetic-save";

describe("stages of an import", () => {
  it("follows what the adapter reports, in order, with real counts", async () => {
    const seen: string[] = [];
    let run = advance(startRun(0), { stage: "hashing" }, 5);
    let t = 5;
    await extractF1m24(wrapAsGvas(await buildSyntheticDb()), "a.sav", {}, nodePlatform, (stage, done, total) => {
      seen.push([stage, done, total].filter((x) => x != null).join(" "));
      run = advance(run, { stage, done, total }, (t += 10));
    });
    expect(seen).toEqual(["unpacking", "unpacking 1", "states 0 1", "states 1 1", "reading 0 1", "reading 1 1"]);
    expect(run.counts).toEqual({ unpacking: "1 database found", states: "1 of 1 database", reading: "1 of 1 state" });
    expect(run.ms).toMatchObject({ opening: 5, hashing: 10 });
    expect(stageStatus(run, "reading")).toBe("running");
    expect(stageStatus(run, "storing")).toBe("waiting");
  });

  it("marks where a run stopped and claims nothing after it", () => {
    const failed = endRun(advance(startRun(0), { stage: "unpacking" }, 10), "failed", 30);
    expect(STAGES.map((s) => stageStatus(failed, s.id))).toEqual(["done", "done", "failed", "waiting", "waiting", "waiting", "waiting"]);
    expect(advance(failed, { stage: "storing" }, 40)).toBe(failed);
    expect(stageStatus(endRun(startRun(0), "cancelled", 5), "opening")).toBe("cancelled");
  });

  it("never moves backwards", () => {
    const run = advance(startRun(0), { stage: "reading" }, 10);
    expect(advance(run, { stage: "hashing" }, 20)).toBe(run);
  });
});
