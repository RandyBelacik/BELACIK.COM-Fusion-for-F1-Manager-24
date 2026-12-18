"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { TeamSwatch } from "@/components/ui/misc";
import { DataGrid, type GridColumn } from "@/components/tables/data-grid";
import { fmtNumber, fmtPoints } from "@/lib/format";
import type { DriverDirectoryRow } from "@/services/views";

type R = DriverDirectoryRow;

/** `markFixture`: badge fixture rows only when the list mixes fixture and real data (the banner covers an all-fixture list). */
const columns = (markFixture: boolean): GridColumn<R>[] => [
  {
    key: "number",
    label: "No.",
    align: "right",
    sort: (r) => r.number,
    firstDir: "asc",
    render: (r) => <span className="num text-fg-3">{r.number ?? "—"}</span>,
  },
  {
    key: "lastName",
    label: "Driver",
    locked: true,
    sort: (r) => r.lastName,
    csv: (r) => `${r.firstName} ${r.lastName}`,
    render: (r) => (
      <Link href={`/drivers/${r.id}`} className="flex items-center gap-2 hover:text-accent">
        <TeamSwatch color={r.teamColor} />
        <span className="font-medium">
          {r.firstName} {r.lastName}
        </span>
        {markFixture && r.sourceKind === "dev_fixture" && <Badge tone="warn">Fixture</Badge>}
      </Link>
    ),
  },
  { key: "code", label: "Code", sort: (r) => r.code, defaultHidden: true, render: (r) => <span className="font-mono text-xs">{r.code}</span> },
  { key: "nationality", label: "Nationality", sort: (r) => r.nationality, render: (r) => <span className="text-fg-2">{r.nationality ?? "—"}</span> },
  { key: "teamName", label: "Latest team", sort: (r) => r.teamName, render: (r) => <span className="text-fg-2">{r.teamName ?? "—"}</span> },
  {
    key: "seasons",
    label: "Seasons",
    csv: (r) => r.seasons.join(" "),
    render: (r) => <span className="num text-xs text-fg-2">{r.seasons.join(", ") || "—"}</span>,
  },
  { key: "starts", label: "Starts", align: "right", sort: (r) => r.starts, render: (r) => <span className="num">{r.starts}</span> },
  { key: "wins", label: "Wins", align: "right", sort: (r) => r.wins, render: (r) => <span className="num">{r.wins}</span> },
  { key: "podiums", label: "Podiums", align: "right", sort: (r) => r.podiums, render: (r) => <span className="num">{r.podiums}</span> },
  { key: "poles", label: "Poles", align: "right", sort: (r) => r.poles, render: (r) => <span className="num">{r.poles}</span> },
  {
    key: "avgFinish",
    label: "Avg finish",
    align: "right",
    title: "Mean classified finishing position in main races",
    sort: (r) => r.avgFinish,
    firstDir: "asc",
    csv: (r) => (r.avgFinish == null ? null : Number(r.avgFinish.toFixed(2))),
    render: (r) => <span className="num text-fg-2">{fmtNumber(r.avgFinish, 1)}</span>,
  },
  { key: "points", label: "Points", align: "right", sort: (r) => r.points, render: (r) => <span className="num font-semibold">{fmtPoints(r.points)}</span> },
];

export function DriverDirectory({ rows }: { rows: R[] }) {
  const mixed = new Set(rows.map((r) => r.sourceKind === "dev_fixture")).size > 1;
  const cols = useMemo(() => columns(mixed), [mixed]);
  return (
    <DataGrid
      id="drivers"
      exportName="drivers"
      rows={rows}
      columns={cols}
      rowKey={(r) => r.id}
      initialSort={{ key: "points", dir: "desc" }}
      tiebreak={(a, b) => a.lastName.localeCompare(b.lastName)}
      search={{ label: "Search drivers", placeholder: "Search name or code", text: (r) => `${r.firstName} ${r.lastName} ${r.code}` }}
      filters={FILTERS}
      toggles={TOGGLES}
      noun={["driver", "drivers"]}
    />
  );
}

const FILTERS = [
  { key: "team", label: "Filter by latest team", allLabel: "All teams", value: (r: R) => r.teamName },
  { key: "nat", label: "Filter by nationality", allLabel: "All nationalities", value: (r: R) => r.nationality },
];
const TOGGLES = [{ key: "raced", label: "Only drivers with starts", test: (r: R) => r.starts > 0, defaultOn: true }];
