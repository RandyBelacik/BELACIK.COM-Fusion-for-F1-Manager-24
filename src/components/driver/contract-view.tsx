import { BarRows, FactGrid } from "@/components/charts/rows";
import { seatLabel } from "@/components/extended/labels";
import { StatTable } from "@/components/tables/stat-table";
import { EmptyState, EntityLink } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { driverName, fmtDate, fmtMoney } from "@/lib/format";
import type { TeamRow } from "@/services/data";
import type { getDriverExtended, listDriverMarket, listDriverStates } from "@/services/extended";

type Contract = Awaited<ReturnType<typeof getDriverExtended>>["contract"];

export function DriverContract({ driverId, contract, market, states, teams, asOf }: { driverId: number; contract: Contract; market: Awaited<ReturnType<typeof listDriverMarket>>; states: Awaited<ReturnType<typeof listDriverStates>>; teams: Map<number, TeamRow>; asOf: string | null }) {
  const salaries = market.flatMap((m) => (m.contract && m.contract.positionInTeam <= 2 && m.contract.salary != null ? [m.contract.salary] : []));
  const paid = market.filter((m) => m.contract && m.contract.positionInTeam <= 2 && m.contract.salary != null).sort((a, b) => b.contract!.salary! - a.contract!.salary!);
  const c = contract?.c;
  const rank = c?.salary != null && c.positionInTeam <= 2 ? 1 + salaries.filter((s) => s > c.salary!).length : null;
  const team = (id: number | null) => (id == null ? null : (teams.get(id) ?? null));
  // A state is listed when the contract differs from the one before.
  const changes = states.filter((s, i) => {
    const prev = states[i - 1]?.state;
    return !prev || prev.teamId !== s.state.teamId || prev.salary !== s.state.salary || prev.contractEndSeason !== s.state.contractEndSeason || prev.positionInTeam !== s.state.positionInTeam;
  });
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 xl:grid-cols-2">
      <Panel level="primary" title="Current contract" subtitle={asOf ? `On ${fmtDate(asOf)}` : undefined} source="Stored contract. Bonuses are the amounts agreed, not amounts paid.">
        {contract && c ? (
          <FactGrid
            cols={1}
            items={[
              { label: "Constructor", value: <EntityLink href={`/teams/${contract.team.id}`} color={contract.team.color}>{contract.team.name}</EntityLink> },
              { label: "Seat", value: seatLabel(c.positionInTeam) },
              { label: "Salary per year", value: fmtMoney(c.salary), note: rank ? `${rank} of ${salaries.length} race drivers` : undefined },
              { label: "Since", value: c.startDate ? fmtDate(c.startDate) : "—" },
              { label: "Until", value: c.endSeason != null ? `end of ${c.endSeason}` : "—" },
              { label: "Signing bonus", value: fmtMoney(c.startingBonus) },
              { label: "Race bonus", value: c.raceBonus ? fmtMoney(c.raceBonus) : "—", note: c.raceBonus && c.raceBonusTargetPosition ? `for P${c.raceBonusTargetPosition} or better` : undefined },
            ]}
          />
        ) : (
          <EmptyState title="No Formula 1 contract" />
        )}
      </Panel>
      {paid.length > 1 && (
        <Panel chart="salaries" title="Salaries of the race drivers" subtitle="Per year" source={contract ? "Stored contracts. The brighter bar is this driver." : "Stored contracts."}>
          <BarRows
            rows={paid.map((m) => ({
              key: m.driver.id,
              label: driverName(m.driver),
              href: `/drivers/${m.driver.id}?tab=contract`,
              color: m.team?.color,
              value: m.contract!.salary!,
              text: fmtMoney(m.contract!.salary),
              tone: m.driver.id === driverId ? ("strong" as const) : undefined,
            }))}
            valueWidth="4.5rem"
          />
        </Panel>
      )}
      {changes.length > 1 && (
        <StatTable
          id="driver-contracts"
          title="Contract in earlier states"
          noun={["state", "states"]}
          source="Only states in which something changed."
          columns={[
            { key: "date", label: "State", format: "date" },
            { key: "team", label: "Constructor" },
            { key: "seat", label: "Seat", mute: true },
            { key: "salary", label: "Salary", format: "money" },
            { key: "end", label: "Until", align: "right" },
          ]}
          rows={changes.map(({ date, state: s }, i) => {
            const t = team(s.teamId);
            return { id: i, cells: { date, team: t ? { v: t.name, color: t.color } : { v: null, t: "No contract", tone: "mute" }, seat: s.positionInTeam == null ? null : seatLabel(s.positionInTeam), salary: s.salary, end: s.contractEndSeason } };
          })}
        />
      )}
    </div>
  );
}
