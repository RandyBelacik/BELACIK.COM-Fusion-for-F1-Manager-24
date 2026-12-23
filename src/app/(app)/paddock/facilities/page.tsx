import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { StatTable, type StatCell } from "@/components/tables/stat-table";
import { PageSkeleton } from "@/components/ui/misc";
import { mean } from "@/lib/analytics";
import { columnName, fmtPercent } from "@/lib/format";
import { listFacilities, listFacilityHistory } from "@/services/extended";
import { loadPaddock, StateHeader } from "../shared";

export const metadata: Metadata = { title: "Facilities" };

export default function FacilitiesPage(props: PageProps<"/paddock/facilities">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Facilities searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Facilities({ searchParams }: { searchParams: PageProps<"/paddock/facilities">["searchParams"] }) {
  await connection();
  const r = await loadPaddock("Facilities", (await searchParams).season);
  if ("page" in r) return r.page;
  const { season, snapshot } = r.ctx;
  const [rows, history] = await Promise.all([listFacilities(season.sourceId), listFacilityHistory(season.sourceId)]);
  const facilities = [...new Set(rows.map((x) => x.facility))].sort();
  const teams = [...new Map(rows.map((x) => [x.team.id, x.team])).values()]
    .map((team) => {
      const mine = rows.filter((x) => x.team.id === team.id);
      const worst = mine.filter((x) => x.level > 0 && x.condition != null).sort((a, b) => a.condition! - b.condition!)[0];
      return { team, mine, total: mine.reduce((a, x) => a + x.level, 0), condition: mean(mine.flatMap((x) => (x.level > 0 && x.condition != null ? [x.condition] : []))), worst };
    })
    .sort((a, b) => b.total - a.total);
  const byTeam = new Map(teams.map((t) => [t.team.id, t.team]));

  return (
    <>
      <StateHeader title="Facilities" ctx={r.ctx} />
      <StatTable
        id="facility-matrix"
        level="primary"
        title="Building levels"
        noun={["building", "buildings"]}
        pinFirst
        source="Stored level, with the state of repair beside it. Stronger shades are higher levels. A dash means the building does not exist yet."
        columns={[{ key: "name", label: "Building" }, ...teams.map((t) => ({ key: `t${t.team.id}`, label: columnName(t.team.name), title: t.team.name, format: "int" as const }))]}
        rows={facilities.map((f) => ({
          id: f,
          cells: {
            name: f,
            ...Object.fromEntries(
              teams.map((t): [string, StatCell] => {
                const x = t.mine.find((m) => m.facility === f);
                return [`t${t.team.id}`, x && x.level > 0 ? { v: x.level, heat: Math.min(5, x.level), sub: fmtPercent(x.condition, 0) } : null];
              }),
            ),
          },
        }))}
      />
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <StatTable
          id="facility-teams"
          title="By constructor"
          noun={["constructor", "constructors"]}
          columns={[
            { key: "team", label: "Constructor" },
            { key: "total", label: "Sum of levels", format: "int", strong: true },
            { key: "condition", label: "Average condition", format: "pct" },
            { key: "worst", label: "Most worn building", mute: true },
          ]}
          rows={teams.map((t) => ({
            id: t.team.id,
            href: `/teams/${t.team.id}?tab=organisation`,
            cells: {
              team: { v: t.team.name, color: t.team.color, badge: t.team.id === snapshot.playerTeamId ? "Yours" : undefined },
              total: t.total,
              condition: t.condition,
              worst: t.worst ? { v: t.worst.facility, sub: fmtPercent(t.worst.condition, 0) } : null,
            },
          }))}
        />
        {history.length > 0 && (
          <StatTable
            id="facility-upgrades"
            title="Finished upgrades"
            noun={["upgrade", "upgrades"]}
            maxHeight="24rem"
            source="Stored completion dates."
            columns={[
              { key: "date", label: "Finished", format: "date" },
              { key: "team", label: "Constructor", filter: "All constructors" },
              { key: "building", label: "Building" },
              { key: "level", label: "New level", format: "int" },
            ]}
            rows={history.map((h) => ({ id: h.id, cells: { date: h.completedDate, team: { v: byTeam.get(h.teamId)?.name ?? null, color: byTeam.get(h.teamId)?.color ?? null }, building: h.facility, level: h.level } }))}
          />
        )}
      </div>
    </>
  );
}
