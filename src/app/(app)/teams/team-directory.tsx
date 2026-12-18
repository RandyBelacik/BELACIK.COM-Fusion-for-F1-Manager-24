"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { TeamSwatch } from "@/components/ui/misc";
import { DataGrid, type GridColumn } from "@/components/tables/data-grid";
import { fmtNumber, fmtPoints } from "@/lib/format";
import type { TeamDirectoryRow } from "@/services/views";

type R = TeamDirectoryRow;

/** `markFixture`: badge fixture rows only when the list mixes fixture and real data (the banner covers an all-fixture list). */
const columns = (markFixture: boolean): GridColumn<R>[] => [
  {
    key: "name",
    label: "Constructor",
    locked: true,
    sort: (r) => r.name,
    render: (r) => (
      <Link href={`/teams/${r.id}`} className="flex items-center gap-2 font-medium hover:text-accent">
        <TeamSwatch color={r.color} />
        {r.name}
        {markFixture && r.sourceKind === "dev_fixture" && <Badge tone="warn">Fixture</Badge>}
      </Link>
    ),
  },
  { key: "nationality", label: "Nationality", sort: (r) => r.nationality, render: (r) => <span className="text-fg-2">{r.nationality ?? "—"}</span> },
  { key: "lineup", label: "Latest line-up", csv: (r) => r.lineup.join(", "), render: (r) => <span className="text-fg-2">{r.lineup.join(", ") || "—"}</span> },
  { key: "raceWeekends", label: "Races", align: "right", sort: (r) => r.raceWeekends, render: (r) => <span className="num">{r.raceWeekends}</span> },
  { key: "wins", label: "Wins", align: "right", sort: (r) => r.wins, render: (r) => <span className="num">{r.wins}</span> },
  { key: "podiums", label: "Podiums", align: "right", sort: (r) => r.podiums, render: (r) => <span className="num">{r.podiums}</span> },
  {
    key: "pointsPerRace",
    label: "Pts per race",
    align: "right",
    title: "Points divided by race weekends entered",
    sort: (r) => r.pointsPerRace,
    csv: (r) => (r.pointsPerRace == null ? null : Number(r.pointsPerRace.toFixed(2))),
    render: (r) => <span className="num text-fg-2">{fmtNumber(r.pointsPerRace, 2)}</span>,
  },
  { key: "points", label: "Points", align: "right", sort: (r) => r.points, render: (r) => <span className="num font-semibold">{fmtPoints(r.points)}</span> },
];

const SEARCH = { label: "Search constructors", placeholder: "Search constructors", text: (r: R) => `${r.name} ${r.lineup.join(" ")}` };

export function TeamDirectory({ rows }: { rows: R[] }) {
  const mixed = new Set(rows.map((r) => r.sourceKind === "dev_fixture")).size > 1;
  const cols = useMemo(() => columns(mixed), [mixed]);
  return (
    <DataGrid
      id="teams"
      exportName="constructors"
      rows={rows}
      columns={cols}
      rowKey={(r) => r.id}
      initialSort={{ key: "points", dir: "desc" }}
      tiebreak={(a, b) => a.name.localeCompare(b.name)}
      search={SEARCH}
      noun={["constructor", "constructors"]}
    />
  );
}
