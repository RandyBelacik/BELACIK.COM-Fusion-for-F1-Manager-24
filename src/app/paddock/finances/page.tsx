import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BalanceChart } from "@/components/charts/balance-chart";
import { HBarChart } from "@/components/charts/hbar-chart";
import { Badge } from "@/components/ui/badge";
import { Explain, PageSkeleton, TableWrap, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { balanceSeries, financeByCategory, median } from "@/lib/analytics";
import { fmtMoney, humanize } from "@/lib/format";
import { listFinances } from "@/services/extended";
import { loadPaddock, PaddockHeader } from "../shared";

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
  const { season, all, snapshot } = r.ctx;
  const { balances, txns } = await listFinances(season.sourceId);

  const rows = balances
    .map(({ team, balance }) => {
      const mine = txns.filter((t) => t.teamId === team.id);
      const cats = financeByCategory(mine);
      const income = cats.reduce((a, c) => a + c.income, 0);
      const expense = cats.reduce((a, c) => a + c.expense, 0);
      const topIncome = [...cats].sort((a, b) => b.income - a.income)[0];
      const topExpense = [...cats].sort((a, b) => b.expense - a.expense)[0];
      return {
        team,
        balance,
        income,
        expense,
        topIncome,
        topExpense,
        series: balanceSeries(balance, mine),
      };
    })
    .sort((a, b) => b.balance - a.balance);

  const allCats = financeByCategory(txns);
  // A team far richer than the rest (e.g. a custom team with a large starting budget) flattens every
  // other line, so charts leave it out and say so; the table still lists it.
  const medianBalance = median(rows.map((x) => x.balance)) ?? 0;
  const outliers = rows.filter((x) => medianBalance > 0 && x.balance > medianBalance * 5);
  const charted = rows.filter((x) => !outliers.includes(x));
  const outlierNote = outliers.length
    ? `Not charted: ${outliers.map((x) => `${x.team.name} (${fmtMoney(x.balance)})`).join(", ")}, more than five times the median balance.`
    : undefined;

  return (
    <div className="space-y-4">
      <PaddockHeader title="Finances" season={season} all={all} asOf={snapshot.asOfDate} />
      <div className="grid gap-4 xl:grid-cols-5">
        <Panel title="Bank balance" subtitle="At the save date" className="xl:col-span-2">
          <HBarChart
            ariaLabel="Bank balance by team"
            rows={charted.map((x) => ({
              label: x.team.name,
              value: x.balance / 1e6,
              color: x.team.color,
            }))}
            unit="M"
            digits={1}
          />
          {outlierNote && <Explain>{outlierNote}</Explain>}
        </Panel>
        <Panel title="Balance over time" subtitle="Every team, reconstructed from the transaction ledger" className="xl:col-span-3">
          <BalanceChart
            ariaLabel="Bank balance of every team over time"
            height={340}
            series={charted.map((x) => ({
              name: x.team.name,
              color: x.team.color,
              points: x.series.points,
            }))}
          />
        </Panel>
      </div>

      <Panel title="Team accounts" subtitle="Since the start of the career" flush>
        <TableWrap>
          <table className="table-data">
            <thead>
              <tr>
                <th>Team</th>
                <th className="r">Opening balance</th>
                <th className="r">Income</th>
                <th className="r">Expenses</th>
                <th className="r">Net</th>
                <th className="r">Balance now</th>
                <th>Largest income</th>
                <th>Largest expense</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.team.id}>
                  <td className="font-medium">
                    <Link href={`/teams/${x.team.id}`} className="inline-flex items-center gap-1.5 hover:text-accent">
                      <TeamSwatch color={x.team.color} /> {x.team.name}
                    </Link>
                    {x.team.id === snapshot.playerTeamId && (
                      <Badge tone="accent" className="ml-2">
                        Your team
                      </Badge>
                    )}
                  </td>
                  <td className="r num text-fg-2">{fmtMoney(x.series.opening)}</td>
                  <td className="r num text-pos">{fmtMoney(x.income)}</td>
                  <td className="r num text-neg">{fmtMoney(-x.expense)}</td>
                  <td className={`r num font-semibold ${x.income - x.expense < 0 ? "text-neg" : "text-pos"}`}>{fmtMoney(x.income - x.expense)}</td>
                  <td className="r num font-semibold">{fmtMoney(x.balance)}</td>
                  <td className="text-fg-2">{x.topIncome?.income ? humanize(x.topIncome.category) : "—"}</td>
                  <td className="text-fg-2">{x.topExpense?.expense ? humanize(x.topExpense.category) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>

      <Panel title="Where the money goes" subtitle="All teams together, by transaction category" flush>
        <TableWrap>
          <table className="table-data">
            <thead>
              <tr>
                <th>Category</th>
                <th className="r">Transactions</th>
                <th className="r">Income</th>
                <th className="r">Expenses</th>
                <th className="r">Net</th>
              </tr>
            </thead>
            <tbody>
              {allCats.map((c) => (
                <tr key={c.category}>
                  <td>{humanize(c.category)}</td>
                  <td className="r num text-fg-2">{c.count}</td>
                  <td className="r num">{c.income ? fmtMoney(c.income) : "—"}</td>
                  <td className="r num">{c.expense ? fmtMoney(-c.expense) : "—"}</td>
                  <td className={`r num font-semibold ${c.net < 0 ? "text-neg" : "text-pos"}`}>{fmtMoney(c.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
      <Explain>
        Amounts are in the game&apos;s currency (US dollars). The balance history is calculated backwards from the balance at the save date by removing each
        day&apos;s transactions, so it is exact only if the ledger in the save is complete; the opening balance is the result of that calculation, not a stored
        value.
      </Explain>
    </div>
  );
}
