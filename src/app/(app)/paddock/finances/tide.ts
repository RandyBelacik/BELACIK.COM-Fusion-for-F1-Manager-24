import { isCashNeutral } from "@/lib/analytics";
import { columnName } from "@/lib/format";
import type { TideData } from "@/components/stage/finance-light";

const day = (iso: string) => Math.round(Date.parse(iso) / 86_400_000);

/** The ledger of a season and the stored balances, laid out for the picture. Null when there is nothing to draw. */
export function tideOf({ teams, txns, asOf }: {
  teams: { id: number; name: string; color: string | null; own: boolean; balance: number }[];
  txns: { teamId: number; date: string; amount: number; category: string }[];
  asOf: string | null;
}): TideData | null {
  const cash = txns.filter((t) => !isCashNeutral(t) && t.amount !== 0);
  if (!cash.length || !teams.length) return null;
  const dates = cash.map((t) => t.date).sort();
  const from = dates[0];
  const to = asOf && asOf > dates.at(-1)! ? asOf : dates.at(-1)!;
  const zero = day(from);
  // The least money on the left, so that the posts at the shore rise to the right.
  const order = [...teams].sort((a, b) => a.balance - b.balance);
  const lane = new Map(order.map((t, i) => [t.id, i]));
  const sums = new Map<number, [number, number, number, number]>();
  for (const t of cash) {
    const i = lane.get(t.teamId);
    if (i == null) continue;
    const at = day(t.date) - zero;
    const key = at * 100 + i;
    const f = sums.get(key) ?? sums.set(key, [i, at, 0, 0]).get(key)!;
    f[t.amount > 0 ? 2 : 3] += Math.abs(t.amount);
  }
  const k = (v: number) => Math.round(v / 1000);
  const months: TideData["months"] = [];
  for (const m = new Date(`${from.slice(0, 7)}-01T00:00:00Z`); m.getTime() <= Date.parse(to); m.setUTCMonth(m.getUTCMonth() + 1)) {
    const at = Math.round(m.getTime() / 86_400_000) - zero;
    if (at >= 0) months.push({ day: at, label: m.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) });
  }
  return {
    teams: order.map(({ id, name, color, own: mine, balance }) => ({ id, name, short: columnName(name), color, own: mine, balance })),
    from, to, days: day(to) - zero,
    flows: [...sums.values()].map(([t, d, a, b]): TideData["flows"][number] => [t, d, k(a), k(b)]).sort((a, b) => a[1] - b[1]),
    months,
  };
}
