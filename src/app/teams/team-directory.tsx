"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TableWrap, TeamSwatch } from "@/components/ui/misc";
import { compareValues, SortHeader, type SortDir } from "@/components/tables/sortable";
import { fmtNumber, fmtPoints } from "@/lib/format";
import type { TeamDirectoryRow } from "@/services/views";

type Key = "name" | "nationality" | "raceWeekends" | "wins" | "podiums" | "points" | "pointsPerRace";

export function TeamDirectory({ rows }: { rows: TeamDirectoryRow[] }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: Key; dir: SortDir }>({ key: "points", dir: "desc" });
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => !q || r.name.toLowerCase().includes(q)).sort((a, b) => compareValues(a[sort.key], b[sort.key], sort.dir) || a.name.localeCompare(b.name));
  }, [rows, query, sort]);
  const onSort = (key: Key) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" || key === "nationality" ? "asc" : "desc" }));

  return (
    <div>
      <div className="flex items-center gap-2 border-b border-line p-3">
        <label className="relative flex-1 sm:max-w-72">
          <span className="sr-only">Search constructors</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search constructors" className="h-8 w-full rounded border border-line-strong bg-elevated pl-8 pr-2 text-[13px] placeholder:text-fg-3" />
        </label>
        <span className="ml-auto text-xs text-fg-3" aria-live="polite">
          {shown.length} of {rows.length}
        </span>
      </div>
      <TableWrap>
        <table className="table-data">
          <thead>
            <tr>
              <SortHeader label="Constructor" k="name" sort={sort} onSort={onSort} />
              <SortHeader label="Nationality" k="nationality" sort={sort} onSort={onSort} />
              <th>Latest line-up</th>
              <SortHeader label="Races" k="raceWeekends" sort={sort} onSort={onSort} align="right" />
              <SortHeader label="Wins" k="wins" sort={sort} onSort={onSort} align="right" />
              <SortHeader label="Podiums" k="podiums" sort={sort} onSort={onSort} align="right" />
              <SortHeader label="Pts / race" k="pointsPerRace" sort={sort} onSort={onSort} align="right" />
              <SortHeader label="Points" k="points" sort={sort} onSort={onSort} align="right" />
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={`/teams/${r.id}`} className="flex items-center gap-2 font-medium hover:text-accent">
                    <TeamSwatch color={r.color} />
                    {r.name}
                    {r.sourceKind === "dev_fixture" && <Badge tone="warn">Fixture</Badge>}
                  </Link>
                </td>
                <td className="text-fg-2">{r.nationality ?? "—"}</td>
                <td className="text-fg-2">{r.lineup.join(" · ") || "—"}</td>
                <td className="r num font-mono">{r.raceWeekends}</td>
                <td className="r num font-mono">{r.wins}</td>
                <td className="r num font-mono">{r.podiums}</td>
                <td className="r num font-mono text-fg-2">{fmtNumber(r.pointsPerRace, 2)}</td>
                <td className="r num font-mono font-semibold">{fmtPoints(r.points)}</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={8} className="py-8 text-center text-fg-3">
                  No constructors match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TableWrap>
    </div>
  );
}
