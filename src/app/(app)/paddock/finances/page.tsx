import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { FinanceLight } from "@/components/stage/finance-light";
import { MoneyFlow } from "@/components/stage/flow-light";
import { StatTable } from "@/components/tables/stat-table";
import { PageSkeleton } from "@/components/ui/misc";
import { constructorStandings, costPerPoint, financeByCategory, operatingCost, unbooked } from "@/lib/analytics";
import { fmtDate, fmtMoney, fmtNumber, humanize } from "@/lib/format";
import { listSeasons, loadFacts } from "@/services/data";
import { listBudgets, listFinances } from "@/services/extended";
import { loadPaddock, StageFigures, StateStage } from "../shared";
import { tideOf } from "./tide";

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
  const tide = tideOf({ teams: balances.map(({ team, balance }) => ({ id: team.id, name: team.name, color: team.color, own: team.id === snapshot.playerTeamId, balance })), txns, asOf: snapshot.asOfDate });
  const tallest = tide ? Math.max(...tide.flows.flatMap((f) => [f[2], f[3]])) * 1000 : 0;
  // The constructor the career is played with; without one, the richest.
  const own = rows.find((x) => x.team.id === snapshot.playerTeamId) ?? rows[0];
  const cats = financeByCategory(txns);

  return (
    <>
      <StateStage
        title="Finances"
        ctx={r.ctx}
        span={from && to ? `Ledger ${fmtDate(from)} to ${fmtDate(to)}` : undefined}
        color={own?.team.color}
        art={
          tide && (
            <FinanceLight
              data={tide}
              label={`The ledger of ${rows.length} constructors as lights over water, ${fmtDate(tide.from)} at the horizon and ${fmtDate(tide.to)} at the shore. The largest sum of a day is ${fmtMoney(tallest)}. Balances: ${rows.map((x) => `${x.team.name} ${fmtMoney(x.balance)}`).join(", ")}.`}
            />
          )
        }
        reads={tide ? `From the first day at the horizon: over the water what a constructor received on a day, in it what it paid. The posts at the shore are the balances of the save.` : undefined}
      >
        {own && <div className="ops-lit"><StageFigures items={[{ label: `Balance of ${own.team.name}`, value: fmtMoney(own.balance) }, { label: "Received", value: fmtMoney(own.income) }, { label: "Paid", value: fmtMoney(own.expense) }]} /></div>}
      </StateStage>
      <MoneyFlow
        key={season.id}
        into={cats.map((c) => ({ name: humanize(c.category), amount: c.income }))}
        out={cats.map((c) => ({ name: humanize(c.category), amount: c.expense }))}
        who={`All ${rows.length} constructors${from && to ? `, ${fmtDate(from)} to ${fmtDate(to)}` : ""}.`}
      />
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
      <div className="mt-10">
        <StatTable
          id="finance-categories"
          title="Every category of the ledger"
          subtitle="All constructors, from what brings the most to what costs the most"
          sort={{ key: "net", dir: "desc" }}
          noun={["category", "categories"]}
          source="Stored transactions; the game clears its ledger every 1 January. Cost-cap credits for engines are left out, because they never reach the account."
          columns={[
            { key: "category", label: "Category" },
            { key: "n", label: "Transactions", format: "int", mute: true, priority: 3 },
            { key: "income", label: "Received", format: "money" },
            { key: "expense", label: "Paid", format: "money" },
            { key: "net", label: "Net", format: "signedMoney", strong: true },
          ]}
          rows={cats.map((c) => ({
            id: c.category,
            cells: { category: humanize(c.category), n: { v: c.count, t: fmtNumber(c.count) }, income: c.income || null, expense: c.expense || null, net: c.net },
          }))}
        />
      </div>
    </>
  );
}
