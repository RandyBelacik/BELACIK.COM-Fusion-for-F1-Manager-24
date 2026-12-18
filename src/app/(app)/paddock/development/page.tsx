import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { HBarChart } from "@/components/charts/hbar-chart";
import { PART_ORDER } from "@/components/extended/labels";
import { Explain, PageSkeleton, TableWrap, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { fmtNumber, humanize } from "@/lib/format";
import { listTeamsOfSource } from "@/services/data";
import { listDesigns } from "@/services/extended";
import { loadPaddock, PaddockHeader } from "../shared";

export const metadata: Metadata = { title: "Car development" };

export default function DevelopmentPage(props: PageProps<"/paddock/development">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Development searchParams={props.searchParams} />
    </Suspense>
  );
}

type Design = Awaited<ReturnType<typeof listDesigns>>[number];

/** The design on the cars; when nothing is fitted, the newest completed design. */
function currentDesign(list: Design[]) {
  const byNumber = [...list].sort((a, b) => b.designNumber - a.designNumber);
  return byNumber.find((d) => d.fitted > 0) ?? byNumber.find((d) => d.completedDate) ?? null;
}

async function Development({ searchParams }: { searchParams: PageProps<"/paddock/development">["searchParams"] }) {
  await connection();
  const r = await loadPaddock("Car development", (await searchParams).season);
  if ("page" in r) return r.page;
  const { season, all, snapshot } = r.ctx;
  const [designs, teams] = await Promise.all([listDesigns({ sourceId: season.sourceId }), listTeamsOfSource(season.sourceId)]);
  const teamsWithDesigns = teams.filter((t) => designs.some((d) => d.teamId === t.id));
  const parts = [...new Set(designs.map((d) => d.partType))].sort((a, b) => PART_ORDER.indexOf(a) - PART_ORDER.indexOf(b));

  const perTeam = teamsWithDesigns
    .map((t) => {
      const mine = designs.filter((d) => d.teamId === t.id);
      return {
        team: t,
        count: mine.length,
        spend: mine.reduce((a, d) => a + (d.designCost ?? 0), 0),
      };
    })
    .sort((a, b) => b.count - a.count);

  const statCount = (part: string) => new Set(designs.filter((d) => d.partType === part).flatMap((d) => d.stats.map((x) => x.stat))).size;
  const renderPart = (part: string) => {
    const rows = teamsWithDesigns
      .map((t) => ({
        team: t,
        design: currentDesign(designs.filter((d) => d.teamId === t.id && d.partType === part)),
        count: designs.filter((d) => d.teamId === t.id && d.partType === part).length,
      }))
      .filter((x) => x.design);
    const stats = [...new Set(rows.flatMap((x) => x.design!.stats.map((s) => s.stat)))].sort();
    const val = (d: Design, stat: string) => {
      const s = d.stats.find((x) => x.stat === stat);
      return s ? (s.unitValue ?? s.value) : null;
    };
    const top = new Map(stats.map((s) => [s, Math.max(...rows.map((x) => val(x.design!, s) ?? -Infinity))]));
    return (
      <Panel key={part} title={humanize(part)} subtitle="Current design of each team: fitted to the cars, otherwise the newest completed one" flush>
        <TableWrap>
          <table className="table-data">
            <thead>
              <tr>
                <th>Team</th>
                <th className="r">Design</th>
                <th className="r">Designs</th>
                {stats.map((s) => (
                  <th key={s} className="r">
                    {humanize(s)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ team, design, count }) => (
                <tr key={team.id}>
                  <td className="font-medium">
                    <Link href={`/teams/${team.id}`} className="inline-flex items-center gap-1.5 hover:text-accent">
                      <TeamSwatch color={team.color} /> {team.name}
                    </Link>
                  </td>
                  <td className="r num text-fg-2">
                    #{design!.designNumber}
                    {design!.fitted === 0 && <span className="ml-1 text-xs text-fg-3">not fitted</span>}
                  </td>
                  <td className="r num text-fg-2">{count}</td>
                  {stats.map((s) => {
                    const v = val(design!, s);
                    const isTop = v != null && v === top.get(s);
                    return (
                      <td key={s} className={`r num ${isTop ? "font-semibold text-accent" : ""}`}>
                        {fmtNumber(v, Math.abs(v ?? 0) < 20 ? 2 : 1)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
    );
  };
  return (
    <div className="space-y-4">
      <PaddockHeader title="Car development" season={season} all={all} asOf={snapshot.asOfDate} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Designs created" subtitle="All part types, every design stored in the save (not limited to this career)">
          <HBarChart
            ariaLabel="Number of part designs per team"
            rows={perTeam.map((x) => ({
              label: x.team.name,
              value: x.count,
              color: x.team.color,
            }))}
          />
        </Panel>
        <Panel title="Design spend" subtitle="Sum of design costs">
          <HBarChart
            ariaLabel="Design spend per team"
            rows={[...perTeam]
              .sort((a, b) => b.spend - a.spend)
              .map((x) => ({
                label: x.team.name,
                value: x.spend / 1e6,
                color: x.team.color,
              }))}
            unit="M"
            digits={1}
          />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">{parts.filter((p) => statCount(p) <= 3).map(renderPart)}</div>
      {parts.filter((p) => statCount(p) > 3).map(renderPart)}
      <Explain>
        Stat values are the per-design values stored in the save (its UnitValue column); units differ between stats and have not been independently verified, so
        compare teams within one column only. The highest value in each column is highlighted; whether higher is better depends on the stat.
      </Explain>
    </div>
  );
}
