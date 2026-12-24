import { BarRows, FactGrid } from "@/components/charts/rows";
import { MoneyFlow } from "@/components/stage/flow-light";
import { Headline } from "@/components/stage/headline";
import { StatTable } from "@/components/tables/stat-table";
import { Panel } from "@/components/ui/panel";
import { balanceSteps, financeByCategory, SPENDING_GROUPS, unbooked, type BalancePoint } from "@/lib/analytics";
import { fmtDate, fmtMoney, fmtNumber, humanize } from "@/lib/format";
import type { BudgetRow } from "@/services/extended";

type Txn = { date: string; amount: number; category: string };

/** What a team was allotted and used, its stored balances and the ledger behind them. */
export function TeamMoney({ budgets, balances, txns, isPlayer, color, richest }: { budgets: BudgetRow[]; balances: BalancePoint[]; txns: Txn[]; isPlayer: boolean; color: string | null; /** The highest balance of all constructors; no name when it is this one. */ richest: { balance: number; name: string | null; rank: number; of: number } | null }) {
  const newest = budgets.at(-1);
  const cats = financeByCategory(txns);
  const income = cats.reduce((a, c) => a + c.income, 0);
  const expense = cats.reduce((a, c) => a + c.expense, 0);
  const from = txns[0]?.date;
  const to = txns.at(-1)?.date;
  const steps = balanceSteps(balances);
  const now = balances.at(-1);
  const rest = unbooked(newest?.openingBalance, income, expense, now?.balance);
  // Without a stored budget the same categories come from the ledger, so both kinds of team read alike.
  const groups = new Map<string, number>();
  for (const c of cats) if (c.expense && SPENDING_GROUPS[c.category]) groups.set(SPENDING_GROUPS[c.category], (groups.get(SPENDING_GROUPS[c.category]) ?? 0) + c.expense);
  const spending = newest
    ? Object.entries(newest.categories).map(([key, [allotted, used]]) => ({ key, used, allotted: allotted || null }))
    : [...groups].map(([key, used]) => ({ key, used, allotted: null as number | null }));
  spending.sort((a, b) => b.used - a.used);

  return (
    <div className="space-y-16">
    {now && now.balance > 0 && (
      <Headline
        value={now.balance}
        text={fmtMoney(now.balance)}
        most={Math.max(now.balance, richest?.balance ?? 0)}
        color={color}
        label={<><strong>in the bank on {fmtDate(now.date)}</strong>{richest && richest.rank > 0 && `${richest.rank === 1 ? "The highest" : `${richest.rank}.`} of ${richest.of} constructors`}</>}
        scale={richest?.name ? `Highest: ${richest.name}, ${fmtMoney(richest.balance)}` : null}
      />
    )}
    <MoneyFlow
      into={cats.map((c) => ({ name: humanize(c.category), amount: c.income }))}
      out={cats.map((c) => ({ name: humanize(c.category), amount: c.expense }))}
      who={from && to ? `Stored transactions, ${fmtDate(from)} to ${fmtDate(to)}.` : "Stored transactions."}
    />
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 xl:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] xl:grid-rows-[auto_1fr]">
        <Panel chart="spending"
          level="primary"
          title={newest ? `Budget and spending ${newest.season}` : "Spending by category"}
          subtitle={newest ? "Bar: spent. Line: allotted for the season" : from && to ? `${fmtDate(from)} to ${fmtDate(to)}` : undefined}
          source={
            newest
              ? "Stored budget of the season. Red marks spending above the allotment. The save does not explain how the game's board uses the allotments."
              : isPlayer
                ? "Calculated from the ledger. The save holds no budget for the player's own team."
                : "Calculated from the ledger; no budget is stored for this team."
          }
        >
          <BarRows
            labelWidth="11rem"
            valueWidth="9rem"
            tickLabel="allotted"
            rows={spending.filter((s) => s.used || s.allotted).map((s) => ({ key: s.key, label: humanize(s.key), value: s.used, text: fmtMoney(s.used), sub: s.allotted ? `of ${fmtMoney(s.allotted)}` : undefined, tick: s.allotted, tone: s.allotted && s.used > s.allotted ? "neg" : undefined }))}
          />
        </Panel>
        <div className="space-y-14 xl:row-span-2">
          <Panel title="Cash" source={newest ? "The two balances are stored. Received and paid are sums of the ledger; the game moves the rest without a transaction." : undefined}>
            <FactGrid
              cols={1}
              items={[
                ...(newest ? [{ label: `Balance on 1 January ${newest.season}`, value: fmtMoney(newest.openingBalance) }] : []),
                { label: "Received", value: fmtMoney(income), note: from ? `since ${fmtDate(from)}` : undefined },
                { label: "Paid", value: fmtMoney(-expense) },
                ...(rest != null ? [{ label: "Without a transaction", value: fmtMoney(rest) }] : []),
                { label: "Balance", value: fmtMoney(now?.balance ?? null), note: now ? `on ${fmtDate(now.date)}` : undefined },
              ]}
            />
          </Panel>
          {steps.length > 0 && (
            <StatTable
              id="team-balance"
              title="Between saved states"
              noun={["period", "periods"]}
              source="Stored balances. The game moves some cash without a transaction, so the ledger does not explain every change."
              columns={[
                { key: "to", label: "Up to", format: "date" },
                { key: "balance", label: "Balance", format: "money", strong: true },
                { key: "change", label: "Change", format: "signedMoney" },
                { key: "booked", label: "Booked", format: "signedMoney", mute: true, priority: 2 },
                { key: "rest", label: "Unbooked", format: "signedMoney", mute: true, priority: 2 },
              ]}
              rows={steps.map((s) => ({
                id: s.to.date,
                cells: { to: s.to.date, balance: s.to.balance, change: { v: s.change, tone: s.change < 0 ? "neg" : "pos" }, booked: s.booked, rest: s.unexplained == null ? null : Math.abs(s.unexplained) < 1 ? 0 : s.unexplained },
              }))}
            />
          )}
        {budgets.length > 1 && (
          <StatTable
            id="team-budgets"
            title="Seasons"
            noun={["season", "seasons"]}
            source="The game's own totals of each season, the current one up to the date of the save. They count some money that is not in the ledger."
            columns={[
              { key: "season", label: "Season", strong: true },
              { key: "opening", label: "Opening balance", format: "money" },
              { key: "income", label: "Income", format: "money" },
              { key: "spending", label: "Spending", format: "money" },
              { key: "net", label: "Net", format: "signedMoney" },
            ]}
            rows={[...budgets].reverse().map((b) => ({ id: b.season, cells: { season: { v: b.season }, opening: b.openingBalance, income: b.income, spending: b.spending, net: { v: b.income - b.spending, tone: b.income < b.spending ? "neg" : "pos" } } }))}
          />
        )}
        </div>
        <LedgerTable id="team-ledger" cats={cats} from={from} to={to} />
    </div>
    </div>
  );
}

/** Cash per transaction category. */
export function LedgerTable({ id, cats, from, to, title = "Ledger" }: { id: string; cats: ReturnType<typeof financeByCategory>; from?: string; to?: string; title?: string }) {
  return (
    <StatTable
      id={id}
      title={title}
      subtitle={from && to ? `${fmtDate(from)} to ${fmtDate(to)}` : undefined}
      noun={["category", "categories"]}
      sort={{ key: "net", dir: "desc" }}
      source="Stored transactions; the game clears its ledger every 1 January. Cost-cap credits for engines are left out, because they never reach the account."
      columns={[
        { key: "category", label: "Category" },
        { key: "n", label: "Transactions", format: "int", mute: true, priority: 3 },
        { key: "income", label: "Received", format: "money" },
        { key: "expense", label: "Paid", format: "money" },
        { key: "net", label: "Net", format: "signedMoney", strong: true },
      ]}
      rows={cats.map((c) => ({ id: c.category, cells: { category: humanize(c.category), n: { v: c.count, t: fmtNumber(c.count) }, income: c.income || null, expense: c.expense || null, net: c.net } }))}
    />
  );
}
