/**
 * Metrics over the extended save data (pit stops, finances, ratings, car parts).
 * Definitions are documented in docs/ANALYTICS_METHODOLOGY.md and on /docs/methodology.
 */

/** Median of a list; null when empty. */
export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Interquartile range (Q3 − Q1, linear interpolation); null for fewer than four values. */
export function iqr(values: number[]): number | null {
  if (values.length < 4) return null;
  const s = [...values].sort((a, b) => a - b);
  const q = (p: number) => {
    const h = (s.length - 1) * p;
    const lo = Math.floor(h);
    return s[lo] + (h - lo) * ((s[Math.ceil(h)] ?? s[lo]) - s[lo]);
  };
  return q(0.75) - q(0.25);
}

export function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export type PitStopFact = { teamId: number; driverId: number; raceId: number; durationMs: number; incidentDelayMs: number };

/**
 * Per-team pit stop summary. Stationary time is the sum of the stage durations; stops with an
 * incident delay are counted separately and excluded from the median so one fumble does not hide
 * the crew's usual pace (the fastest stop and the mean still include every stop).
 */
export function pitStopSummary(stops: PitStopFact[]) {
  const byTeam = new Map<number, PitStopFact[]>();
  for (const s of stops) (byTeam.get(s.teamId) ?? byTeam.set(s.teamId, []).get(s.teamId)!).push(s);
  return [...byTeam.entries()]
    .map(([teamId, list]) => {
      const clean = list.filter((s) => s.incidentDelayMs === 0).map((s) => s.durationMs);
      const all = list.map((s) => s.durationMs + s.incidentDelayMs);
      return {
        teamId,
        stops: list.length,
        fastestMs: Math.min(...list.map((s) => s.durationMs)),
        medianCleanMs: median(clean),
        meanMs: mean(all),
        withIncident: list.length - clean.length,
        under2_5s: list.filter((s) => s.durationMs < 2500).length,
        /** Interquartile range of clean stops (spread of the usual stop); null below four clean stops. */
        iqrCleanMs: iqr(clean),
        /** Share of stops with an incident delay, 0–1. */
        incidentRate: list.length ? (list.length - clean.length) / list.length : null,
      };
    })
    .sort((a, b) => (a.medianCleanMs ?? Infinity) - (b.medianCleanMs ?? Infinity));
}

export type TransactionFact = { teamId: number; date: string; amount: number; category: string };

/** Income and expense per category (amounts are signed: income > 0). */
export function financeByCategory(txns: { amount: number; category: string }[]) {
  const map = new Map<string, { income: number; expense: number; count: number }>();
  for (const t of txns) {
    const e = map.get(t.category) ?? map.set(t.category, { income: 0, expense: 0, count: 0 }).get(t.category)!;
    if (t.amount >= 0) e.income += t.amount;
    else e.expense += -t.amount;
    e.count++;
  }
  return [...map.entries()].map(([category, v]) => ({ category, ...v, net: v.income - v.expense })).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
}

/**
 * Balance at the end of each day with transactions, reconstructed backwards from the balance at the
 * save date: balance(end of d) = balance(now) − sum of transactions after d. The first point is the
 * opening balance before the first transaction. Exact when the ledger is complete for the period,
 * which the game's is (it starts on 1 January of the first career season).
 */
export function balanceSeries(currentBalance: number, txns: { date: string; amount: number }[]) {
  const byDay = new Map<string, number>();
  for (const t of txns) byDay.set(t.date, (byDay.get(t.date) ?? 0) + t.amount);
  const days = [...byDay.keys()].sort();
  const out: { date: string; balance: number }[] = [];
  let balance = currentBalance;
  for (let i = days.length - 1; i >= 0; i--) {
    out.push({ date: days[i], balance });
    balance -= byDay.get(days[i])!;
  }
  out.reverse();
  return { opening: days.length ? balance : currentBalance, points: out };
}

/** Mean of a person's attributes on a 0–100 scale (our own summary, not the game's overall rating). */
export function attributeAverage(attrs: { value: number; max: number | null }[]): number | null {
  const scaled = attrs.filter((a) => a.max == null || a.max > 0).map((a) => (a.max ? (a.value / a.max) * 100 : a.value));
  return mean(scaled);
}

export type DesignFact = { id: number; teamId: number; partType: string; designNumber: number; completedDate: string | null; fitted: number };

/** Latest design (highest design number) per team and part type, and the number of designs. */
export function latestDesigns<T extends DesignFact>(designs: T[]) {
  const latest = new Map<string, T>();
  const counts = new Map<string, number>();
  for (const d of designs) {
    const key = `${d.teamId}|${d.partType}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const prev = latest.get(key);
    if (!prev || d.designNumber > prev.designNumber) latest.set(key, d);
  }
  return { latest, counts };
}
