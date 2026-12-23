/** Colours of a value on the drawing and in the profile. Coral to blue stays apart for people with a red-green deficiency. */
const LOW = [226, 118, 86] as const;
const MID = [104, 124, 134] as const;
const HIGH = [78, 184, 214] as const;
const mix = (a: readonly number[], b: readonly number[], t: number) => `#${a.map((c, i) => Math.round(c + (b[i] - c) * t).toString(16).padStart(2, "0")).join("")}`;

/** 0 is the lowest of the field, 1 the highest. */
export function rampColor(at: number): string {
  const t = Math.max(0, Math.min(1, at));
  return t < 0.5 ? mix(LOW, MID, t * 2) : mix(MID, HIGH, (t - 0.5) * 2);
}
/** Condition: neutral stands at 70 %, so a part at 40 % reads as worn. */
export const conditionColor = (c: number): string => rampColor(c < 0.7 ? (c / 0.7) * 0.5 : 0.5 + ((c - 0.7) / 0.3) * 0.5);
/** For values whose better direction is unknown: more is only lighter. */
export const plainColor = (at: number): string => mix([58, 74, 83], [196, 210, 216], Math.max(0, Math.min(1, at)));
