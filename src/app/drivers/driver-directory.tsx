"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TableWrap, TeamSwatch } from "@/components/ui/misc";
import { compareValues, SortHeader, type SortDir } from "@/components/tables/sortable";
import { fmtNumber, fmtPoints } from "@/lib/format";
import type { DriverDirectoryRow } from "@/services/views";

type Key = "lastName" | "nationality" | "teamName" | "starts" | "wins" | "podiums" | "poles" | "points" | "avgFinish";

export function DriverDirectory({ rows }: { rows: DriverDirectoryRow[] }) {
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState("");
  const [nat, setNat] = useState("");
  const [sort, setSort] = useState<{ key: Key; dir: SortDir }>({ key: "points", dir: "desc" });

  const teams = useMemo(() => [...new Set(rows.map((r) => r.teamName).filter(Boolean) as string[])].sort(), [rows]);
  const nations = useMemo(() => [...new Set(rows.map((r) => r.nationality).filter(Boolean) as string[])].sort(), [rows]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => !q || `${r.firstName} ${r.lastName} ${r.code}`.toLowerCase().includes(q))
      .filter((r) => !team || r.teamName === team)
      .filter((r) => !nat || r.nationality === nat)
      .sort((a, b) => compareValues(a[sort.key], b[sort.key], sort.dir) || a.lastName.localeCompare(b.lastName));
  }, [rows, query, team, nat, sort]);

  const onSort = (key: Key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: ["lastName", "nationality", "teamName", "avgFinish"].includes(key) ? "asc" : "desc" }));

  const select = "h-8 rounded border border-line-strong bg-elevated px-2 text-[13px]";
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <label className="relative flex-1 sm:max-w-72">
          <span className="sr-only">Search drivers</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or code" className="h-8 w-full rounded border border-line-strong bg-elevated pl-8 pr-2 text-[13px] placeholder:text-fg-3" />
        </label>
        <select aria-label="Filter by team" value={team} onChange={(e) => setTeam(e.target.value)} className={select}>
          <option value="">All teams</option>
          {teams.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select aria-label="Filter by nationality" value={nat} onChange={(e) => setNat(e.target.value)} className={select}>
          <option value="">All nationalities</option>
          {nations.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <span className="ml-auto text-xs text-fg-3" aria-live="polite">
          {shown.length} of {rows.length} drivers
        </span>
      </div>
      <TableWrap>
        <table className="table-data">
          <thead>
            <tr>
              <th className="r w-10">No.</th>
              <SortHeader label="Driver" k="lastName" sort={sort} onSort={onSort} />
              <SortHeader label="Nationality" k="nationality" sort={sort} onSort={onSort} />
              <SortHeader label="Latest team" k="teamName" sort={sort} onSort={onSort} />
              <th>Seasons</th>
              <SortHeader label="Starts" k="starts" sort={sort} onSort={onSort} align="right" />
              <SortHeader label="Wins" k="wins" sort={sort} onSort={onSort} align="right" />
              <SortHeader label="Podiums" k="podiums" sort={sort} onSort={onSort} align="right" />
              <SortHeader label="Poles" k="poles" sort={sort} onSort={onSort} align="right" />
              <SortHeader label="Avg fin." k="avgFinish" sort={sort} onSort={onSort} align="right" title="Mean classified finishing position" />
              <SortHeader label="Points" k="points" sort={sort} onSort={onSort} align="right" />
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <td className="r num font-mono text-fg-3">{r.number ?? "—"}</td>
                <td>
                  <Link href={`/drivers/${r.id}`} className="flex items-center gap-2 hover:text-accent">
                    <TeamSwatch color={r.teamColor} />
                    <span className="font-mono text-[11px] text-fg-3">{r.code}</span>
                    <span className="font-medium">
                      {r.firstName} <span className="uppercase tracking-wide">{r.lastName}</span>
                    </span>
                    {r.sourceKind === "dev_fixture" && <Badge tone="warn">Fixture</Badge>}
                  </Link>
                </td>
                <td className="text-fg-2">{r.nationality ?? "—"}</td>
                <td className="text-fg-2">{r.teamName ?? "—"}</td>
                <td className="num font-mono text-xs text-fg-2">{r.seasons.join(", ") || "—"}</td>
                <td className="r num font-mono">{r.starts}</td>
                <td className="r num font-mono">{r.wins}</td>
                <td className="r num font-mono">{r.podiums}</td>
                <td className="r num font-mono">{r.poles}</td>
                <td className="r num font-mono text-fg-2">{fmtNumber(r.avgFinish, 1)}</td>
                <td className="r num font-mono font-semibold">{fmtPoints(r.points)}</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={11} className="py-8 text-center text-fg-3">
                  No drivers match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TableWrap>
    </div>
  );
}
