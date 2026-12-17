"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { compareValues, SortHeader, type SortDir } from "@/components/tables/sortable";
import { TableWrap, TeamSwatch } from "@/components/ui/misc";
import { fmtMoney, fmtNumber } from "@/lib/format";

export type MarketRow = {
  id: number;
  name: string;
  lastName: string;
  teamName: string | null;
  teamColor: string | null;
  seat: string | null;
  age: number | null;
  rating: number | null;
  salary: number | null;
  endSeason: number | null;
  marketability: number | null;
  superLicence: boolean | null;
};

type Key = "lastName" | "teamName" | "age" | "rating" | "salary" | "endSeason" | "marketability";

export function MarketTable({ rows, currentYear }: { rows: MarketRow[]; currentYear: number | null }) {
  const [sort, setSort] = useState<{ key: Key; dir: SortDir }>({
    key: "rating",
    dir: "desc",
  });
  const [contracted, setContracted] = useState(true);
  const shown = useMemo(
    () =>
      rows.filter((r) => !contracted || r.teamName).sort((a, b) => compareValues(a[sort.key], b[sort.key], sort.dir) || a.lastName.localeCompare(b.lastName)),
    [rows, sort, contracted],
  );
  const onSort = (key: Key) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : {
            key,
            dir: key === "lastName" || key === "teamName" || key === "age" || key === "endSeason" ? "asc" : "desc",
          },
    );

  return (
    <div>
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2 text-[13px]">
        <span className="text-fg-3">
          {shown.length} driver{shown.length === 1 ? "" : "s"}
        </span>
        <label className="inline-flex items-center gap-2 text-fg-2">
          <input type="checkbox" checked={contracted} onChange={(e) => setContracted(e.target.checked)} className="accent-[var(--color-accent)]" />
          Only drivers with an F1 contract
        </label>
      </div>
      <TableWrap>
        <table className="table-data">
          <thead>
            <tr>
              <SortHeader label="Driver" k="lastName" sort={sort} onSort={onSort} />
              <SortHeader label="Team" k="teamName" sort={sort} onSort={onSort} />
              <th>Seat</th>
              <SortHeader label="Age" k="age" sort={sort} onSort={onSort} align="right" />
              <SortHeader label="Rating" k="rating" sort={sort} onSort={onSort} align="right" title="Mean of the nine driver attributes, 0–100" />
              <SortHeader label="Salary per year" k="salary" sort={sort} onSort={onSort} align="right" />
              <SortHeader label="Contract ends" k="endSeason" sort={sort} onSort={onSort} align="right" />
              <SortHeader label="Marketability" k="marketability" sort={sort} onSort={onSort} align="right" />
              <th>Super licence</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <td className="font-medium">
                  <Link href={`/drivers/${r.id}`} className="hover:text-accent">
                    {r.name}
                  </Link>
                </td>
                <td>
                  {r.teamName ? (
                    <span className="inline-flex items-center gap-1.5 text-fg-2">
                      <TeamSwatch color={r.teamColor} /> {r.teamName}
                    </span>
                  ) : (
                    <span className="text-fg-3">No F1 contract</span>
                  )}
                </td>
                <td className="text-fg-2">{r.seat ?? "—"}</td>
                <td className="r num">{r.age ?? "—"}</td>
                <td className="r">
                  <span className="inline-flex items-center gap-2">
                    <span className="relative hidden h-1.5 w-16 overflow-hidden rounded-full bg-elevated sm:inline-block" aria-hidden>
                      <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${r.rating ?? 0}%` }} />
                    </span>
                    <span className="num w-8 font-semibold">{fmtNumber(r.rating, 1)}</span>
                  </span>
                </td>
                <td className="r num">{fmtMoney(r.salary)}</td>
                <td className={`r num ${r.endSeason != null && r.endSeason === currentYear ? "font-semibold text-warn" : "text-fg-2"}`}>
                  {r.endSeason ?? "—"}
                </td>
                <td className="r num text-fg-2">{r.marketability ?? "—"}</td>
                <td className="text-fg-2">{r.superLicence == null ? "—" : r.superLicence ? "Yes" : "No"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </div>
  );
}
