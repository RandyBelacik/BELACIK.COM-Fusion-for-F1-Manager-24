/** Formatting helpers. A missing value renders as an em dash, never as 0. */
export const DASH = "—";
/** Typographic minus: the same width as the plus sign in tabular figures. */
const minus = (s: string) => s.replace(/^-/, "−");

export function fmtNumber(v: number | null | undefined, digits = 0): string {
  if (v == null || Number.isNaN(v)) return DASH;
  return minus(v.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits }));
}

/** "1 point", "12 points". */
export const nPoints = (v: number | null | undefined) => `${fmtPoints(v)} ${v === 1 ? "point" : "points"}`;

export function fmtPoints(v: number | null | undefined): string {
  if (v == null) return DASH;
  return v.toLocaleString("en-GB", { minimumFractionDigits: Number.isInteger(v) ? 0 : 1, maximumFractionDigits: 1 });
}

export function fmtPercent(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return DASH;
  return minus(`${(v * 100).toFixed(digits)}%`);
}

export function fmtSigned(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return DASH;
  const n = Number(v.toFixed(digits));
  const s = Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return n > 0 ? `+${s}` : n === 0 ? s : `−${s}`;
}

/** "1 place ahead", "0.12 % behind": a margin as seen by the first of two, below zero = better. */
export function fmtMargin(v: number, unit: "places" | "%"): string {
  const n = Math.abs(v);
  if (n === 0) return "level";
  const size = unit === "%" ? `${fmtNumber(n, 2)} %` : `${fmtNumber(n, Number.isInteger(n) ? 0 : 1)} ${n === 1 ? "place" : "places"}`;
  return `${size} ${v < 0 ? "ahead" : "behind"}`;
}

export function fmtLapTime(ms: number | null | undefined): string {
  if (ms == null) return DASH;
  const m = Math.floor(ms / 60000);
  const s = ((ms % 60000) / 1000).toFixed(3).padStart(6, "0");
  return `${m}:${s}`;
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return DASH;
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function fmtDateTime(d: Date | null | undefined): string {
  if (!d) return DASH;
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

export function driverName(d: { firstName: string; lastName: string }): string {
  return [d.firstName, d.lastName].filter(Boolean).join(" ");
}

export function driverCode(d: { abbreviation: string | null; lastName: string }): string {
  return d.abbreviation ?? d.lastName.slice(0, 3).toUpperCase();
}

/** Money in the game's currency (US dollars), compact: $1.2M, $850K. */
export function fmtMoney(v: number | null | undefined, compact = true): string {
  if (v == null || Number.isNaN(v)) return DASH;
  const sign = v < 0 ? "−" : "";
  const a = Math.abs(v);
  if (!compact) return `${sign}$${a.toLocaleString("en-GB")}`;
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M`;
  if (a >= 1e3) return `${sign}$${Math.round(a / 1e3)}K`;
  return `${sign}$${a}`;
}

/** Seconds with three decimals for pit stops: 2.468 s. */
export function fmtSeconds(ms: number | null | undefined, digits = 3): string {
  if (ms == null) return DASH;
  return `${(ms / 1000).toFixed(digits)} s`;
}

/** Gap in seconds: +0.111. */
export function fmtGap(ms: number | null | undefined, digits = 3): string {
  return ms == null ? DASH : fmtSigned(ms / 1000, digits);
}

/** Race duration: 1:41:01.679. */
export function fmtRaceTime(ms: number | null | undefined): string {
  if (ms == null) return DASH;
  const h = Math.floor(ms / 3600000);
  const rest = fmtLapTime(ms % 3600000);
  return h ? `${h}:${rest.padStart(9, "0")}` : rest;
}

/** "front_wing_and_nose" -> "Front wing and nose"; known acronyms stay upper case. */
export function humanize(key: string): string {
  const words = key.split("_").map((w) => (["drs", "ers", "cfd", "hq"].includes(w) ? w.toUpperCase() : w));
  const s = words.join(" ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function ageAt(dob: string | null | undefined, at: string | null | undefined): number | null {
  if (!dob || !at) return null;
  const b = new Date(`${dob}T00:00:00Z`);
  const d = new Date(`${at}T00:00:00Z`);
  let age = d.getUTCFullYear() - b.getUTCFullYear();
  if (d.getUTCMonth() < b.getUTCMonth() || (d.getUTCMonth() === b.getUTCMonth() && d.getUTCDate() < b.getUTCDate())) age--;
  return age;
}

/** A constructor's name short enough for a column head: its first two words. The full name goes in the title. */
export function columnName(name: string): string {
  const words = name.split(/\s+/);
  return words[0].length > 7 ? words[0] : words.slice(0, 2).join(" ");
}
