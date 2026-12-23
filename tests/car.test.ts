import { describe, expect, it } from "vitest";
import { GAME_PARTS } from "@/components/car/car-drawing";
import { allocationLeft, designChange, designOn, developmentByDay, fieldOf, fieldStanding, finishedDesigns, notFitted, referenceDesigns, type CarData, type CarDesign } from "@/lib/analytics/car";
import { PART_INFO, PART_STATS, STAT_INFO, statInfo } from "@/lib/car-knowledge";

const design = (id: number, teamId: number, number: number, value: number, completed: string | null, shown?: number): CarDesign => ({ id, teamId, part: "floor", number, created: "2028-01-01", completed, values: { drag_reduction: value }, shown: shown == null ? {} : { drag_reduction: shown } });
const fit = (teamId: number, car: number, designId: number | null) => ({ teamId, car, part: "floor", designId, condition: 0.9, fault: null });
const data: CarData = {
  designs: [design(1, 1, 1, 500, "2028-01-10", 50), design(2, 1, 2, 520, "2028-02-10", 52), design(3, 1, 3, 540, "2028-03-10", 54), design(4, 1, 4, 999, null), design(5, 2, 1, 520, "2028-01-10"), design(6, 3, 1, 400, "2028-01-20")],
  fits: [fit(1, 1, 2), fit(1, 2, 3), fit(2, 1, 5), fit(3, 1, 6), fit(4, 1, null)],
};

describe("figures of the car page", () => {
  it("reads the design each car really carries, not the newest one", () => {
    expect(designOn(data, 1, 1, "floor")?.id).toBe(2);
    expect(designOn(data, 1, 2, "floor")?.id).toBe(3);
    expect(designOn(data, 4, 1, "floor")).toBeNull();
  });

  it("ranks only constructors with a value, and says when places are shared", () => {
    const field = fieldOf(data, 1, "floor", "drag_reduction");
    expect(field.map((f) => f.teamId)).toEqual([1, 2, 3]);
    expect(fieldStanding(field, 1)).toEqual({ rank: 1, of: 3, tied: true, at: 1, median: 520 });
    expect(fieldStanding(field, 4)).toBeNull();
    // The colour follows the place: one far better car must not make the second of four look weak.
    const spread = [1000, 520, 510, 500].map((value, teamId) => ({ teamId, value }));
    expect(spread.map((_, id) => fieldStanding(spread, id)!.at)).toEqual([1, 2 / 3, 1 / 3, 0]);
    expect(fieldStanding(field.slice(0, 2), 1)).toBeNull();
  });

  it("compares with the design before and names finished ones that are not fitted", () => {
    const now = designOn(data, 1, 1, "floor")!;
    expect(finishedDesigns(data, 1, "floor").map((d) => d.number)).toEqual([1, 2, 3]);
    expect(referenceDesigns(data, now).previous?.number).toBe(1);
    expect(notFitted(data, now).map((d) => d.number)).toEqual([3]);
  });

  it("never mixes the shown and the raw scale", () => {
    expect(designChange(data.designs[1], data.designs[0], "drag_reduction")).toEqual({ change: 2, scale: "shown" });
    expect(designChange(data.designs[1], data.designs[4], "drag_reduction")).toEqual({ change: 0, scale: "raw" });
    expect(designChange(data.designs[1], data.designs[0], "power")).toBeNull();
  });

  it("holds a value until the next finished design and gives no median while a constructor has none", () => {
    const s = developmentByDay(data, "floor", "drag_reduction", 1, 2, "2028-03-20");
    const on = (day: string, xs: (number | null)[]) => xs[s.days.indexOf(day)];
    expect(on("2028-02-09", s.own)).toBe(on("2028-01-10", s.own));
    expect(on("2028-02-10", s.own)).not.toBe(on("2028-02-09", s.own));
    expect(on("2028-01-12", s.median)).toBeNull();
    expect(on("2028-01-20", s.median)).toBeNull(); // constructor 4 never finished one
    const known = developmentByDay({ ...data, fits: data.fits.filter((f) => f.teamId !== 4) }, "floor", "drag_reduction", 1, 2, "2028-03-20");
    expect(known.median[known.days.indexOf("2028-01-12")]).toBeNull();
    expect(known.median[known.days.indexOf("2028-01-20")]).not.toBeNull();
  });

  it("shows how far an allocation was exceeded and stays unknown without a limit", () => {
    expect(allocationLeft(2, 4)).toBe(2);
    expect(allocationLeft(5, 4)).toBe(-1);
    expect(allocationLeft(5, null)).toBeNull();
  });
});

describe("meaning of part values", () => {
  it("explains every stored value and says what it cannot tell", () => {
    for (const p of GAME_PARTS) {
      expect(PART_INFO[p].does.length).toBeGreaterThan(20);
      for (const s of PART_STATS[p]) {
        expect(STAT_INFO[s] ?? statInfo(p, s), `${p} ${s}`).toBeTruthy();
        expect(statInfo(p, s).unknowable.length, `${p} ${s}`).toBeGreaterThan(10);
      }
    }
  });
  it("names a physical law only together with what is missing for a number", () => {
    for (const [k, s] of Object.entries(STAT_INFO)) if (s.law) expect(s.law.missing.length, k).toBeGreaterThan(20);
  });
});
