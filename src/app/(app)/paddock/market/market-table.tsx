"use client";

import Link from "next/link";
import { useMemo } from "react";
import { DataGrid, type GridColumn } from "@/components/tables/data-grid";
import { TeamSwatch } from "@/components/ui/misc";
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

type R = MarketRow;

export function MarketTable({ rows, currentYear }: { rows: R[]; currentYear: number | null }) {
  const columns = useMemo<GridColumn<R>[]>(
    () => [
      {
        key: "lastName",
        label: "Driver",
        locked: true,
        sort: (r) => r.lastName,
        csv: (r) => r.name,
        render: (r) => (
          <Link href={`/drivers/${r.id}`} className="font-medium hover:text-accent">
            {r.name}
          </Link>
        ),
      },
      {
        key: "teamName",
        label: "Team",
        sort: (r) => r.teamName,
        render: (r) =>
          r.teamName ? (
            <span className="inline-flex items-center gap-1.5 text-fg-2">
              <TeamSwatch color={r.teamColor} /> {r.teamName}
            </span>
          ) : (
            <span className="text-fg-3">No F1 contract</span>
          ),
      },
      { key: "seat", label: "Seat", sort: (r) => r.seat, render: (r) => <span className="text-fg-2">{r.seat ?? "—"}</span> },
      { key: "age", label: "Age", align: "right", firstDir: "asc", sort: (r) => r.age, render: (r) => <span className="num">{r.age ?? "—"}</span> },
      {
        key: "rating",
        label: "Rating",
        align: "right",
        title: "Mean of the nine driver attributes, 0–100",
        sort: (r) => r.rating,
        csv: (r) => (r.rating == null ? null : Number(r.rating.toFixed(1))),
        render: (r) => (
          <span className="inline-flex items-center gap-2">
            <span className="relative hidden h-1.5 w-16 overflow-hidden rounded-full bg-elevated sm:inline-block" aria-hidden>
              <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${r.rating ?? 0}%` }} />
            </span>
            <span className="num w-8 font-semibold">{fmtNumber(r.rating, 1)}</span>
          </span>
        ),
      },
      { key: "salary", label: "Salary per year", align: "right", sort: (r) => r.salary, render: (r) => <span className="num">{fmtMoney(r.salary)}</span> },
      {
        key: "endSeason",
        label: "Contract ends",
        align: "right",
        firstDir: "asc",
        title: "Highlighted when the contract ends this season",
        sort: (r) => r.endSeason,
        render: (r) => (
          <span className={`num ${r.endSeason != null && r.endSeason === currentYear ? "font-semibold text-warn" : "text-fg-2"}`}>{r.endSeason ?? "—"}</span>
        ),
      },
      {
        key: "marketability",
        label: "Marketability",
        align: "right",
        sort: (r) => r.marketability,
        render: (r) => <span className="num text-fg-2">{r.marketability ?? "—"}</span>,
      },
      {
        key: "superLicence",
        label: "Super licence",
        sort: (r) => (r.superLicence == null ? null : r.superLicence ? "Yes" : "No"),
        render: (r) => <span className="text-fg-2">{r.superLicence == null ? "—" : r.superLicence ? "Yes" : "No"}</span>,
      },
    ],
    [currentYear],
  );
  return (
    <DataGrid
      id="market"
      exportName="driver-market"
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      initialSort={{ key: "rating", dir: "desc" }}
      tiebreak={(a, b) => a.lastName.localeCompare(b.lastName)}
      search={SEARCH}
      filters={FILTERS}
      toggles={TOGGLES}
      noun={["driver", "drivers"]}
    />
  );
}

const SEARCH = { label: "Search drivers", placeholder: "Search drivers", text: (r: R) => r.name };
const FILTERS = [{ key: "team", label: "Filter by team", allLabel: "All teams", value: (r: R) => r.teamName }];
const TOGGLES = [{ key: "contracted", label: "Only drivers with an F1 contract", test: (r: R) => r.teamName != null, defaultOn: true }];
