import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LevelPips } from "@/components/ui/meter";
import { Explain, PageSkeleton, TableWrap, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { mean } from "@/lib/analytics";
import { fmtPercent } from "@/lib/format";
import { listFacilities } from "@/services/extended";
import { loadPaddock, PaddockHeader } from "../shared";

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
  const { season, all, snapshot } = r.ctx;
  const rows = await listFacilities(season.sourceId);

  const facilities = [...new Set(rows.map((x) => x.facility))].sort();
  const teamsById = new Map(rows.map((x) => [x.team.id, x.team]));
  const teams = [...teamsById.values()]
    .map((team) => {
      const mine = rows.filter((x) => x.team.id === team.id);
      return {
        team,
        byFacility: new Map(mine.map((x) => [x.facility, x])),
        totalLevel: mine.reduce((a, x) => a + x.level, 0),
        condition: mean(mine.filter((x) => x.level > 0 && x.condition != null).map((x) => x.condition!)),
      };
    })
    .sort((a, b) => b.totalLevel - a.totalLevel);
  const maxLevel = Math.max(5, ...rows.map((x) => x.level));

  return (
    <div className="space-y-4">
      <PaddockHeader title="Facilities" season={season} all={all} asOf={snapshot.asOfDate} />
      <Panel title="Headquarters by team" subtitle="Building level; teams ordered by the sum of all levels" flush>
        <TableWrap>
          <table className="table-data">
            <thead>
              <tr>
                <th className="sticky left-0 z-[2] bg-elevated">Team</th>
                <th className="r">Total</th>
                <th className="r">Condition</th>
                {facilities.map((f) => (
                  <th key={f} className="r">
                    {f}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {teams.map((t) => (
                <tr key={t.team.id}>
                  <td className="sticky left-0 z-[1] bg-panel font-medium">
                    <Link href={`/teams/${t.team.id}`} className="inline-flex items-center gap-1.5 hover:text-accent">
                      <TeamSwatch color={t.team.color} /> {t.team.name}
                    </Link>
                  </td>
                  <td className="r num font-semibold">{t.totalLevel}</td>
                  <td className="r num text-fg-2">{fmtPercent(t.condition, 0)}</td>
                  {facilities.map((f) => {
                    const x = t.byFacility.get(f);
                    return (
                      <td key={f} className="r" title={x ? `Level ${x.level}, condition ${fmtPercent(x.condition, 0)}` : undefined}>
                        {x ? <LevelPips level={x.level} max={maxLevel} /> : <span className="text-fg-3">—</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
      <Explain>
        Level 0 means the building does not exist yet. Condition is the average state of repair of the team&apos;s built facilities, as stored in the save (100%
        = new). Hover a cell for the exact values.
      </Explain>
    </div>
  );
}
