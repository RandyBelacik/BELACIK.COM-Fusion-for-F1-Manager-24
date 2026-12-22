/**
 * Metrics over the extended save data (pit stops, finances, ratings, car parts).
 * Definitions are documented in docs/ANALYTICS_METHODOLOGY.md and on /docs/methodology.
 */
import { iqr, mean, median, wilson, type Rate } from "./statistics";

export type PitStopFact = { teamId: number; driverId: number; raceId: number; durationMs: number; incidentDelayMs: number; /** The front wing was replaced (a fixed 7.5 s in the game). */ wingChange?: boolean };

export type PitCrew = {
  stops: number;
  clean: number;
  fastestMs: number;
  medianCleanMs: number | null;
  iqrCleanMs: number | null;
  meanMs: number;
  incidents: number;
  incidentRate: Rate | null;
  wingChanges: number;
  /** Incident delay per stop, spread over all stops. */
  lostPerStopMs: number;
};

/**
 * One crew over a set of stops. The stored duration already contains the incident delay. The usual pace (median,
 * spread) rests on clean stops: no incident and no wing change. Mean and time lost cover every stop.
 */
export function pitCrew(stops: PitStopFact[]): PitCrew | null {
  if (!stops.length) return null;
  const clean = stops.filter((s) => s.incidentDelayMs === 0 && !s.wingChange).map((s) => s.durationMs);
  const incidents = stops.filter((s) => s.incidentDelayMs > 0).length;
  return {
    stops: stops.length,
    clean: clean.length,
    fastestMs: Math.min(...stops.map((s) => s.durationMs)),
    medianCleanMs: median(clean),
    iqrCleanMs: iqr(clean),
    meanMs: mean(stops.map((s) => s.durationMs))!,
    incidents,
    incidentRate: wilson(incidents, stops.length),
    wingChanges: stops.filter((s) => s.wingChange).length,
    lostPerStopMs: stops.reduce((a, s) => a + s.incidentDelayMs, 0) / stops.length,
  };
}

/** Every team's crew, fastest usual stop first. */
export function pitStopSummary(stops: PitStopFact[]): (PitCrew & { teamId: number })[] {
  const byTeam = new Map<number, PitStopFact[]>();
  for (const s of stops) (byTeam.get(s.teamId) ?? byTeam.set(s.teamId, []).get(s.teamId)!).push(s);
  return [...byTeam].map(([teamId, list]) => ({ teamId, ...pitCrew(list)! })).sort((a, b) => (a.medianCleanMs ?? Infinity) - (b.medianCleanMs ?? Infinity));
}

export type TransactionFact = { teamId: number; date: string; amount: number; category: string };

/**
 * True for ledger rows that never touch the cash balance: the game books a cost-cap credit next to every engine
 * instalment. Two dated states of a career agree with the ledger to the dollar only without them.
 */
export const isCashNeutral = (t: { amount: number; category: string }) => t.category === "engine_purchase" && t.amount > 0;

/** Cash income and expense per category (amounts are signed: income > 0). */
export function financeByCategory(txns: { amount: number; category: string }[]) {
  const map = new Map<string, { income: number; expense: number; count: number }>();
  for (const t of txns) {
    if (isCashNeutral(t)) continue;
    const e = map.get(t.category) ?? map.set(t.category, { income: 0, expense: 0, count: 0 }).get(t.category)!;
    if (t.amount >= 0) e.income += t.amount;
    else e.expense += -t.amount;
    e.count++;
  }
  return [...map.entries()].map(([category, v]) => ({ category, ...v, net: v.income - v.expense })).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
}

/**
 * Money the game moved since 1 January without a transaction, so that opening + received − paid + this = balance.
 * Null without a stored opening balance (the player's own team).
 */
export function unbooked(opening: number | null | undefined, received: number, paid: number, balance: number | null | undefined): number | null {
  return opening == null || balance == null ? null : balance - opening - received + paid;
}

export type BalancePoint = { date: string; balance: number; /** Cash booked since ledgerFrom, from the state's own ledger. */ ledger: number | null; ledgerFrom: string | null };
export type BalanceStep = { from: BalancePoint; to: BalancePoint; change: number; booked: number | null; unexplained: number | null };

/**
 * Stored balances of a team between dated states, next to what the ledger booked in between. The game sometimes
 * moves cash without a transaction, so a balance is never reconstructed from the ledger alone. Null when the
 * ledger restarted in between (it is cleared every 1 January).
 */
export function balanceSteps(states: BalancePoint[]): BalanceStep[] {
  const sorted = [...states].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.slice(1).map((to, i) => {
    const from = sorted[i];
    const change = to.balance - from.balance;
    const booked = from.ledgerFrom && from.ledgerFrom === to.ledgerFrom && from.ledger != null && to.ledger != null ? to.ledger - from.ledger : null;
    return { from, to, change, booked, unexplained: booked == null ? null : change - booked };
  });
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
