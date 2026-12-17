import Link from "next/link";
import { BalanceChart } from "@/components/charts/balance-chart";
import { LevelPips } from "@/components/ui/meter";
import { Explain, TableWrap } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { Stat, StatStrip } from "@/components/ui/stat";
import { attributeAverage, balanceSeries, financeByCategory, pitStopSummary } from "@/lib/analytics";
import { fmtDate, fmtMoney, fmtNumber, fmtPercent, fmtSeconds, humanize } from "@/lib/format";
import { getSnapshot, getTeamExtended } from "@/services/extended";
import { PART_ORDER, ROLE_LABEL, seatLabel } from "./labels";

/** Finances, people, facilities, car development and pit crew of one team. Nothing without extended data. */
export async function TeamExtended({
  teamId,
  sourceId,
  teamName,
  teamColor,
}: {
  teamId: number;
  sourceId: number;
  teamName: string;
  teamColor: string | null;
}) {
  const [snap, x] = await Promise.all([getSnapshot(sourceId), getTeamExtended(teamId)]);
  if (!snap) return null;

  const cats = financeByCategory(x.txns);
  const income = cats.reduce((a, c) => a + c.income, 0);
  const expense = cats.reduce((a, c) => a + c.expense, 0);
  const series = x.balance != null ? balanceSeries(x.balance, x.txns) : null;
  const maxCat = Math.max(1, ...cats.map((c) => Math.max(c.income, c.expense)));
  const salaryBill = x.people.reduce((a, p) => a + (p.c.salary ?? 0), 0);
  const pit = pitStopSummary(x.stops)[0];

  const staffAttrs = new Map<number, { value: number; max: number | null }[]>();
  for (const a of x.staffAttrs) (staffAttrs.get(a.staffId) ?? staffAttrs.set(a.staffId, []).get(a.staffId)!).push(a);

  // Car: per part type, the design fitted to the cars (highest number when both cars differ) and the newest design.
  const parts = [...new Set(x.designs.map((d) => d.partType))].sort((a, b) => PART_ORDER.indexOf(a) - PART_ORDER.indexOf(b));
  const car = parts.map((type) => {
    const list = x.designs.filter((d) => d.partType === type);
    const fitted = list.filter((d) => d.fitted > 0).sort((a, b) => b.designNumber - a.designNumber)[0];
    const newest = [...list].sort((a, b) => b.designNumber - a.designNumber)[0];
    const spent = list.reduce((a, d) => a + (d.designCost ?? 0), 0);
    return { type, count: list.length, fitted, newest, spent };
  });

  return (
    <>
      <StatStrip cols={6}>
        <Stat label="Bank balance" value={fmtMoney(x.balance)} hint={snap.asOfDate ? `On ${fmtDate(snap.asOfDate)}` : undefined} />
        <Stat label="Income" value={fmtMoney(income)} hint="Since the career started" />
        <Stat label="Expenses" value={fmtMoney(expense)} />
        <Stat label="Net" value={fmtMoney(income - expense)} tone={income - expense < 0 ? "neg" : "pos"} />
        <Stat label="Contract salaries" value={fmtMoney(salaryBill)} hint="Per year, drivers and key staff" />
        <Stat
          label="Median pit stop"
          value={fmtSeconds(pit?.medianCleanMs ?? null, 2)}
          hint={pit ? `${pit.stops} stops, fastest ${fmtSeconds(pit.fastestMs, 2)}` : "No stops"}
        />
      </StatStrip>

      <div className="grid gap-4 xl:grid-cols-5">
        <Panel title="Bank balance over time" subtitle="Reconstructed from the transaction ledger" className="xl:col-span-3">
          {series && series.points.length ? (
            <BalanceChart ariaLabel={`${teamName} bank balance over time`} series={[{ name: teamName, color: teamColor, points: series.points }]} />
          ) : (
            <p className="text-[13px] text-fg-3">No transactions recorded.</p>
          )}
        </Panel>
        <Panel title="Income and expenses by category" className="xl:col-span-2" flush>
          <TableWrap maxHeight={300}>
            <table className="table-data">
              <thead>
                <tr>
                  <th>Category</th>
                  <th className="w-1/2">Amount</th>
                </tr>
              </thead>
              <tbody>
                {cats.map((c) => {
                  const v = c.income || c.expense;
                  const pos = c.income >= c.expense;
                  return (
                    <tr key={c.category}>
                      <td className="text-fg-2">{humanize(c.category)}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2 rounded-sm"
                            style={{
                              width: `${(v / maxCat) * 70}%`,
                              background: pos ? "var(--color-pos)" : "var(--color-neg)",
                              opacity: 0.75,
                            }}
                          />
                          <span className={`num text-xs font-semibold ${pos ? "text-pos" : "text-neg"}`}>{fmtMoney(c.net)}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
      </div>

      <Panel title="Personnel" subtitle="Current contracts of drivers and key staff" flush>
        <TableWrap>
          <table className="table-data">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th className="r">Rating</th>
                <th className="r">Salary per year</th>
                <th className="r">Contract ends</th>
              </tr>
            </thead>
            <tbody>
              {x.people
                .sort((a, b) => Number(!!b.driver) - Number(!!a.driver) || a.c.positionInTeam - b.c.positionInTeam)
                .map(({ c, driver, staff }) => {
                  const rating = staff ? attributeAverage(staffAttrs.get(staff.id) ?? []) : null;
                  return (
                    <tr key={c.id}>
                      <td className="font-medium">
                        {driver ? (
                          <Link href={`/drivers/${driver.id}`} className="hover:text-accent">
                            {driver.firstName} {driver.lastName}
                          </Link>
                        ) : (
                          `${staff?.firstName ?? ""} ${staff?.lastName ?? ""}`
                        )}
                      </td>
                      <td className="text-fg-2">{driver ? seatLabel(c.positionInTeam) : (ROLE_LABEL[staff?.role ?? ""] ?? "Staff")}</td>
                      <td className="r num">{staff ? fmtNumber(rating, 0) : <span className="text-fg-3">see profile</span>}</td>
                      <td className="r num">{fmtMoney(c.salary)}</td>
                      <td className="r num text-fg-2">{c.endSeason ?? "—"}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </TableWrap>
      </Panel>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Car development" subtitle="Designs per part; the fitted design is the one on the cars at the save date" flush>
          <TableWrap>
            <table className="table-data">
              <thead>
                <tr>
                  <th>Part</th>
                  <th className="r">Designs</th>
                  <th className="r">Fitted</th>
                  <th className="r">Newest</th>
                  <th className="r">Design spend</th>
                </tr>
              </thead>
              <tbody>
                {car.map((p) => (
                  <tr key={p.type}>
                    <td className="font-medium">{humanize(p.type)}</td>
                    <td className="r num">{p.count}</td>
                    <td className="r num">{p.fitted ? `#${p.fitted.designNumber}` : "—"}</td>
                    <td className="r num text-fg-2">
                      #{p.newest.designNumber}
                      {!p.newest.completedDate && <span className="ml-1 text-xs text-warn">in progress</span>}
                    </td>
                    <td className="r num">{fmtMoney(p.spent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <div className="border-t border-line px-4 py-2">
            <Link href="/paddock/development" className="link text-xs font-medium">
              Compare part stats with other teams
            </Link>
          </div>
        </Panel>
        <Panel title="Facilities" subtitle="Headquarters building level and condition">
          <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {x.facilities.map((f) => (
              <li key={f.facility} className="flex items-center justify-between gap-3 text-[13px]">
                <span className="truncate text-fg-2">{f.facility}</span>
                <span className="flex items-center gap-3">
                  <LevelPips level={f.level} />
                  <span className={`num w-10 text-right text-xs ${f.condition != null && f.condition < 0.85 ? "text-warn" : "text-fg-3"}`}>
                    {fmtPercent(f.condition, 0)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <Explain>
            Level 0 means the building has not been built. Condition is the building&apos;s state of repair; it drops over time and is restored by maintenance.
          </Explain>
        </Panel>
      </div>
    </>
  );
}
