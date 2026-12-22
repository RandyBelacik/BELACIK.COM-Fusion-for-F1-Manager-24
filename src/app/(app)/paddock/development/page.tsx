import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PART_ORDER } from "@/components/extended/labels";
import { StatTable, type StatCell } from "@/components/tables/stat-table";
import { PageSkeleton } from "@/components/ui/misc";
import { pickTab, Tabs } from "@/components/ui/tabs";
import { heatOf } from "@/lib/color";
import { humanize } from "@/lib/format";
import { listTeamsOfSource } from "@/services/data";
import { listDesigns, listExpertise } from "@/services/extended";
import { loadPaddock, StateHeader } from "../shared";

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
const valueOf = (d: Design, stat: string) => {
  const s = d.stats.find((x) => x.stat === stat);
  return s ? (s.unitValue ?? s.value) : null;
};

async function Development({ searchParams }: { searchParams: PageProps<"/paddock/development">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const r = await loadPaddock("Car development", sp.season);
  if ("page" in r) return r.page;
  const { season, snapshot } = r.ctx;
  const [designs, allTeams, expertise] = await Promise.all([listDesigns({ sourceId: season.sourceId }), listTeamsOfSource(season.sourceId), listExpertise(season.sourceId)]);
  const teams = allTeams.filter((t) => designs.some((d) => d.teamId === t.id));
  const parts = [...new Set(designs.filter((d) => d.stats.length).map((d) => d.partType))].sort((a, b) => PART_ORDER.indexOf(a) - PART_ORDER.indexOf(b));
  const tabs = [{ id: "programme", label: "Programme" }, ...parts.map((p) => ({ id: p, label: humanize(p) }))];
  const tab = pickTab(tabs, sp.part);
  const known = (id: number) => expertise.filter((e) => e.teamId === id && e.seasonStart > 0);

  return (
    <>
      <StateHeader title="Car development" ctx={r.ctx} />
      <Tabs items={tabs} current={tab} label="Car development" href={(t) => `/paddock/development?season=${season.id}${t === "programme" ? "" : `&part=${t}`}`} />
      <div className="mt-4">
        {tab === "programme" ? (
          <StatTable
            id="development"
            level="primary"
            title="Development programme"
            noun={["constructor", "constructors"]}
            sort={{ key: "spend", dir: "desc" }}
            source="Stored designs of the season of the save. Expertise is the design knowledge a team carries into its next parts, on the game's own scale; growth is the mean change since the start of the season. Neither is a measure of car speed."
            columns={[
              { key: "team", label: "Constructor" },
              { key: "done", label: "Designs finished", format: "int" },
              { key: "open", label: "In progress", format: "int" },
              { key: "parts", label: "Parts developed", format: "int", priority: 3, mute: true },
              { key: "spend", label: "Design cost", format: "money", strong: true },
              { key: "last", label: "Last finished", format: "date", mute: true, priority: 2 },
              { key: "expertise", label: "Mean expertise", format: "int", priority: 2 },
              { key: "growth", label: "Since season start", format: "signed" },
            ]}
            rows={teams.map((t) => {
              // The first design of a part is the one the season starts with, not development.
              const own = designs.filter((d) => d.teamId === t.id && d.designNumber > 1);
              const done = own.filter((d) => d.completedDate);
              const k = known(t.id);
              const avg = (key: "value" | "seasonStart") => (k.length ? k.reduce((a, e) => a + e[key], 0) / k.length : null);
              return {
                id: t.id,
                href: `/teams/${t.id}?tab=car`,
                cells: {
                  team: { v: t.name, color: t.color, badge: t.id === snapshot.playerTeamId ? "Yours" : undefined },
                  done: done.length,
                  open: own.length - done.length,
                  parts: new Set(own.map((d) => d.partType)).size,
                  spend: own.reduce((a, d) => a + (d.designCost ?? 0), 0),
                  last: done.map((d) => d.completedDate!).sort().at(-1) ?? null,
                  expertise: avg("value"),
                  growth: k.length ? avg("value")! - avg("seasonStart")! : null,
                },
              };
            })}
          />
        ) : (
          <PartTable part={tab} designs={designs.filter((d) => d.partType === tab)} teams={teams} />
        )}
      </div>
    </>
  );
}

function PartTable({ part, designs, teams }: { part: string; designs: Design[]; teams: { id: number; name: string; color: string | null }[] }) {
  const rows = teams.flatMap((t) => {
    const design = currentDesign(designs.filter((d) => d.teamId === t.id));
    return design ? [{ t, design }] : [];
  });
  const stats = [...new Set(rows.flatMap((x) => x.design.stats.map((s) => s.stat)))].sort();
  const range = new Map(
    stats.map((s) => {
      const xs = rows.flatMap((x) => valueOf(x.design, s) ?? []);
      return [s, [Math.min(...xs), Math.max(...xs)] as const];
    }),
  );
  return (
    <StatTable
      id={`part-${part}`}
      level="primary"
      title={`${humanize(part)} of every constructor`}
      noun={["constructor", "constructors"]}
      sort={{ key: "design", dir: "desc" }}
      source="Stored value of the design on the cars, or of the newest finished one when none is fitted. Stronger shades are higher values within a column. Units differ between columns, and whether higher is better is not verified for every value, so none is marked as best."
      columns={[
        { key: "team", label: "Constructor" },
        { key: "design", label: "Design", align: "right" },
        ...stats.map((s) => {
          const max = Math.abs(range.get(s)![1]);
          return { key: s, label: humanize(s), format: (max >= 1000 ? "int" : max < 20 ? "dec2" : "dec1") as "int" | "dec1" | "dec2" };
        }),
      ]}
      rows={rows.map(({ t, design }) => ({
        id: t.id,
        href: `/teams/${t.id}?tab=car`,
        cells: {
          team: { v: t.name, color: t.color },
          design: { v: design.designNumber, sub: design.fitted ? undefined : "not fitted" },
          ...Object.fromEntries(
            stats.map((s): [string, StatCell] => {
              const v = valueOf(design, s);
              const [lo, hi] = range.get(s)!;
              return [s, v == null ? null : { v, heat: heatOf(v, lo, hi) }];
            }),
          ),
        },
      }))}
    />
  );
}
