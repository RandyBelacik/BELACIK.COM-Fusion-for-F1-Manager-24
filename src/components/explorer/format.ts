import type { RawValue } from "@/ingestion/raw/explorer";
import { gameDayToIso, resolveLocKey } from "@/ingestion/adapters/f1m24/mapping";
import { fmtDate, fmtMoney, fmtRaceTime } from "@/lib/format";

/** Raw value as text: nothing is rounded away, floats keep their stored precision. */
export function rawText(v: RawValue): string {
  return v === null ? "null" : String(v);
}

/** The stored value converted by its registry unit, or null when the raw value already says it all. */
export function converted(v: RawValue, unit: string | null | undefined): string | null {
  if (v === null) return null;
  if (typeof v === "string") {
    const r = resolveLocKey(v);
    return r.text && r.text !== v.trim() ? r.text : null;
  }
  switch (unit) {
    case "day": {
      const iso = gameDayToIso(v);
      return iso ? fmtDate(iso) : null;
    }
    case "USD":
      return Math.abs(v) >= 1000 ? fmtMoney(v) : null;
    case "ratio":
      return v >= 0 && v <= 1 ? `${(v * 100).toFixed(1)}%` : null;
    case "s":
      return v >= 60 && v < 36_000 ? fmtRaceTime(Math.round(v * 1000)) : null;
    default:
      return null;
  }
}

export const isNumeric = (type: string) => /INT|REAL|NUM|FLOA|DOUB/.test(type);
