import Link from "next/link";
import { PositionCell, TableWrap, TeamSwatch } from "@/components/ui/misc";
import { driverCode, driverName, fmtNumber, fmtPoints } from "@/lib/format";
import type { SeasonOverview } from "@/services/views";

export function DriverStandingsTable({ rows, limit, compact }: { rows: SeasonOverview["driverTable"]; limit?: number; compact?: boolean }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const leader = rows[0]?.points ?? 0;
  return (
    <TableWrap>
      <table className="table-data">
        <thead>
          <tr>
            <th className="w-10 r">Pos</th>
            <th>Driver</th>
            {!compact && <th>Team</th>}
            <th className="r">Wins</th>
            {!compact && <th className="r">Podiums</th>}
            {!compact && <th className="r">Avg fin.</th>}
            <th className="r">Gap</th>
            <th className="r">Pts</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.key}>
              <td className="r">
                <PositionCell position={r.position} />
              </td>
              <td>
                <Link href={`/drivers/${r.key}`} className="flex items-center gap-2 hover:text-accent">
                  <TeamSwatch color={r.team?.color ?? null} />
                  <span className="font-mono text-[11px] text-fg-3">{driverCode(r.driver)}</span>
                  <span className="font-medium">{driverName(r.driver)}</span>
                  {r.teamsCount > 1 && <span className="text-[10px] text-fg-3" title="Drove for more than one team this season">×{r.teamsCount}</span>}
                </Link>
              </td>
              {!compact && <td className="text-fg-2">{r.team?.name ?? "—"}</td>}
              <td className="r num font-mono">{r.wins}</td>
              {!compact && <td className="r num font-mono">{r.podiums}</td>}
              {!compact && <td className="r num font-mono text-fg-2">{fmtNumber(r.stats.avgFinish, 1)}</td>}
              <td className="r num font-mono text-fg-3">{r.position === 1 ? "—" : `−${fmtPoints(Math.round((leader - r.points) * 10) / 10)}`}</td>
              <td className="r num font-mono font-semibold">{fmtPoints(r.points)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

export function ConstructorStandingsTable({ rows, limit, compact }: { rows: SeasonOverview["teamTable"]; limit?: number; compact?: boolean }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const max = Math.max(1, ...rows.map((r) => r.points));
  return (
    <TableWrap>
      <table className="table-data">
        <thead>
          <tr>
            <th className="w-10 r">Pos</th>
            <th>Constructor</th>
            <th className="r">Wins</th>
            {!compact && <th className="r">Podiums</th>}
            {!compact && <th className="r">Pts / race</th>}
            <th className="r w-[30%]">Pts</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.key}>
              <td className="r">
                <PositionCell position={r.position} />
              </td>
              <td>
                <Link href={`/teams/${r.key}`} className="flex items-center gap-2 font-medium hover:text-accent">
                  <TeamSwatch color={r.team.color} />
                  {r.team.name}
                </Link>
              </td>
              <td className="r num font-mono">{r.wins}</td>
              {!compact && <td className="r num font-mono">{r.podiums}</td>}
              {!compact && <td className="r num font-mono text-fg-2">{fmtNumber(r.stats.pointsPerRace, 2)}</td>}
              <td className="r">
                <div className="flex items-center justify-end gap-2">
                  <div className="hidden h-1 flex-1 overflow-hidden rounded-full bg-elevated sm:block" aria-hidden>
                    <div className="h-full rounded-full" style={{ width: `${(r.points / max) * 100}%`, background: r.team.color ?? "var(--color-fg-3)" }} />
                  </div>
                  <span className="num w-12 font-mono font-semibold">{fmtPoints(r.points)}</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}
