/** Formatting helpers. A missing value renders as an em dash, never as 0. */
export const DASH = "—";

export function fmtNumber(v: number | null | undefined, digits = 0): string {
  if (v == null || Number.isNaN(v)) return DASH;
  return v.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtPoints(v: number | null | undefined): string {
  if (v == null) return DASH;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

export function fmtPercent(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return DASH;
  return `${(v * 100).toFixed(digits)}%`;
}

export function fmtPosition(v: number | null | undefined): string {
  return v == null ? DASH : `P${v}`;
}

export function fmtSigned(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return DASH;
  const s = v.toFixed(digits);
  return v > 0 ? `+${s}` : s;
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
