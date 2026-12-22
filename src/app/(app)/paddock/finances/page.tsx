import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { LedgerTable } from "@/components/team/money-view";
import { StatTable } from "@/components/tables/stat-table";
import { PageSkeleton } from "@/components/ui/misc";
import { constructorStandings, costPerPoint, financeByCategory, operatingCost, unbooked } from "@/lib/analytics";
import { fmtDate, humanize } from "@/lib/format";
import { listSeasons, loadFacts } from "@/services/data";
import { listBudgets, listFinances } from "@/services/extended";
import { loadPaddock, StateHeader } from "../shared";

export const metadata: Metadata = { title: "Finances" };

export default function FinancesPage(props: PageProps<"/paddock/finances">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Finances searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Finances({ searchParams }: { searchParams: PageProps<"/paddock/finances">["searchParams"] }) {
  await connection();
  const r = await loadPaddock("Finances", (await searchParams).season);
  if ("page" in r) return r.page;
  const { season, snapshot } = r.ctx;
  const year = snapshot.asOfDate ? Number(snapshot.asOfDate.slice(0, 4)) : null;
  const [{ balances, txns }, budgets, seasons] = await Promise.all([listFinances(season.sourceId), listBudgets(season.sourceId), listSeasons()]);
  // Money belongs to the state of the save, so points come from the season of that date, not from the season in view.
  const current = seasons.find((s) => s.sourceId === season.sourceId && s.year === year);
  const { results } = current ? await loadFacts({ seasonId: current.id }) : { results: [] };
  const points = new Map(constructorStandings(results).map((t) => [t.key, t.points]));
  const dates = txns.map((t) => t.date).sort();
  const [from, to] = [dates[0], dates.at(-1)];

  const rows = balances
    .map(({ team, balance }) => {
      const mine = txns.filter((t) => t.teamId === team.id);
      const cats = financeByCategory(mine);
      const sum = (key: "income" | "expense") => cats.reduce((a, c) => a + c[key], 0);
      const budget = budgets.find((b) => b.teamId === team.id && b.season === year);
      const cost = operatingCost(mine);
      const over = budget ? Object.entries(budget.categories).filter(([, [allotted, used]]) => allotted && used > allotted).map(([k]) => humanize(k)) : [];
      return { team, balance, income: sum("income"), expense: sum("expense"), opening: budget?.openingBalance ?? null, cost, perPoint: costPerPoint(cost, points.get(team.id) ?? 0), over };
    })
    .sort((a, b) => b.balance - a.balance);

  return (
    <>
      <StateHeader title="Finances" ctx={r.ctx} description={from && to ? `ledger ${fmtDate(from)} to ${fmtDate(to)}` : undefined} />
      <StatTable
        id="finances"
        level="primary"
        title="Accounts"
        noun={["constructor", "constructors"]}
        sort={{ key: "balance", dir: "desc" }}
        source={`Each row adds up: 1 January + received − paid + without a transaction = balance. Both balances are stored, received and paid are sums of the ledger, and the rest is the difference: the game moves some money without a transaction. Operating cost: wages, parts, engines, upkeep and incidents, without buildings, hiring and entry fees. Per point needs ten points.`}
        columns={[
          { key: "team", label: "Constructor" },
          { key: "opening", label: "On 1 January", format: "money", mute: true, title: "Stored opening balance. The save has none for the player's own team.", priority: 2 },
          { key: "income", label: "Received", format: "money", priority: 2 },
          { key: "expense", label: "Paid", format: "money", priority: 2 },
          { key: "rest", label: "Without a transaction", format: "signedMoney", mute: true, title: "Difference between the change of the stored balance and the ledger", priority: 2 },
          { key: "balance", label: "Balance", format: "money", strong: true },
          { key: "cost", label: "Operating cost", format: "money", priority: 2 },
          { key: "per", label: "Per point", format: "money", better: "low", priority: 2, title: "Operating cost divided by championship points" },
          { key: "over", label: "Over budget in", mute: true, priority: 3, title: "Categories in which spending is above the stored allotment of the season" },
        ]}
        rows={rows.map((x) => ({
          id: x.team.id,
          href: `/teams/${x.team.id}?tab=money`,
          cells: {
            team: { v: x.team.name, color: x.team.color, badge: x.team.id === snapshot.playerTeamId ? "Yours" : undefined },
            balance: { v: x.balance, tone: x.balance < 0 ? "neg" : undefined },
            opening: x.opening,
            income: x.income,
            expense: x.expense,
            rest: unbooked(x.opening, x.income, x.expense, x.balance),
            cost: x.cost,
            per: x.perPoint,
            over: x.over.join(", ") || null,
          },
        }))}
      />
      <div className="mt-6">
        <LedgerTable id="finance-categories" title="All constructors by category" cats={financeByCategory(txns)} from={from} to={to} />
      </div>
    </>
  );
}
