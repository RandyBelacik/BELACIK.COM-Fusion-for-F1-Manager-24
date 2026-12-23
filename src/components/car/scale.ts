/** Colours of a value on the drawing and in the profile: cold blue at the bottom of the field, plasma at the top. Blue and pink also differ in lightness, for people with a red-green deficiency. */
const LOW = [84, 98, 214] as const;
const MID = [112, 100, 124] as const;
const HIGH = [255, 74, 141] as const;
/** Wear is a warning, so it has its own ends: ember for a worn part, pale for a fresh one. */
const WORN = [255, 115, 80] as const;
const FRESH = [206, 194, 212] as const;
const mix = (a: readonly number[], b: readonly number[], t: number) => `#${a.map((c, i) => Math.round(c + (b[i] - c) * t).toString(16).padStart(2, "0")).join("")}`;

/** 0 is the lowest of the field, 1 the highest. */
export const rampColor = (at: number): string => ramp(LOW, HIGH, at);
function ramp(low: readonly number[], high: readonly number[], at: number): string {
  const t = Math.max(0, Math.min(1, at));
  return t < 0.5 ? mix(low, MID, t * 2) : mix(MID, high, (t - 0.5) * 2);
}
/** Condition: neutral stands at 70 %, so a part at 40 % reads as worn. */
export const conditionColor = (c: number): string => ramp(WORN, FRESH, c < 0.7 ? (c / 0.7) * 0.5 : 0.5 + ((c - 0.7) / 0.3) * 0.5);
/** For values whose better direction is unknown: more is only lighter. */
export const plainColor = (at: number): string => mix([66, 56, 78], [214, 202, 220], Math.max(0, Math.min(1, at)));
