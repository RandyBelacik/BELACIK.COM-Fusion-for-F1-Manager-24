import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { GAME_PARTS } from "@/components/car/car-drawing";
import { PART_ORDER } from "@/components/extended/labels";
import { DevelopmentLight, type Sheets } from "@/components/stage/development-light";
import { StatTable, type StatCell } from "@/components/tables/stat-table";
import { StripRows } from "@/components/charts/rows";
import { ButtonLink, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { pickTab, Tabs } from "@/components/ui/tabs";
import { PART_INFO } from "@/lib/car-knowledge";
import { heatOf, teamColor } from "@/lib/color";
import { humanize } from "@/lib/format";
import { listTeamsOfSource } from "@/services/data";
import { listDesigns, listExpertise } from "@/services/extended";
import { loadPaddock, StageFigures, StateStage } from "../shared";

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

  const href = (t: string) => `/paddock/development?season=${season.id}${t === "programme" ? "" : `&part=${t}`}`;
  // The picture shows one car: that of the player, or of whoever finished the most when the save names no player.
  const made = (id: number) => designs.filter((d) => d.teamId === id && d.designNumber > 1);
  const shown = teams.find((t) => t.id === snapshot.playerTeamId) ?? [...teams].sort((a, b) => made(b.id).length - made(a.id).length)[0];
  const work = shown ? made(shown.id) : [];
  const days = work.flatMap((d) => (d.completedDate ? [Date.parse(d.completedDate)] : []));
  const [first, newest] = [Math.min(...days), Math.max(...days)];
  const when = (iso: string) => (newest > first ? (Date.parse(iso) - first) / (newest - first) : 1);
  const sheets: Sheets[] = GAME_PARTS.filter((p) => parts.includes(p)).map((p) => {
    const mine = work.filter((d) => d.partType === p);
    return { area: p, name: PART_INFO[p].short, done: mine.flatMap((d) => (d.completedDate ? [when(d.completedDate)] : [])).sort((a, b) => a - b), open: mine.filter((d) => !d.completedDate).map((d) => d.progress), href: href(p) };
  });
  const finished = work.filter((d) => d.completedDate).length;

  return (
    <>
      <StateStage
        title="Car development"
        ctx={r.ctx}
        tall
        color={shown?.color}
        art={work.length > 0 && <DevelopmentLight data={{ color: shown.color, on: GAME_PARTS.find((p) => p === tab) ?? null, parts: sheets }} label={`The car of ${shown.name} taken apart, with a sheet of light for every design of the season: ${sheets.filter((x) => x.done.length + x.open.length > 0).map((x) => `${x.name}, ${x.done.length} finished${x.open.length ? ` and ${x.open.length} in progress` : ""}`).join("; ")}.`} />}
        reads={work.length > 0 && "One sheet of light for each design of the season, from violet, the first, to gold, the newest; each part has the colour of its newest one. White is in progress, drawn as far as the work is done."}
      >
        {shown && <div className="ops-lit"><StageFigures items={[{ label: `Designs finished by ${shown.name}`, value: String(finished) }, { label: "In progress", value: String(work.length - finished) }]} /></div>}
      </StateStage>
      <Tabs items={tabs} current={tab} label="Car development" href={href} />
      <div className="mt-4 space-y-6">
        {tab === "programme" && <Completions designs={designs} teams={teams} />}
        {tab === "programme" && shown && work.length > 0 && <OwnDesigns designs={work} name={shown.name} href={href} />}
        {tab === "programme" ? (
          <StatTable
            id="development"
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

/** Every design behind the picture, the newest first. */
function OwnDesigns({ designs, name, href }: { designs: Design[]; name: string; href: (part: string) => string }) {
  return (
    <StatTable
      id="own-designs"
      title={`Designs of ${name}`}
      noun={["design", "designs"]}
      sort={{ key: "date", dir: "desc" }}
      source="Stored designs after the one the season started with. The share of the work is stored for a design in progress."
      columns={[
        { key: "part", label: "Part" },
        { key: "number", label: "Design", format: "int" },
        { key: "date", label: "Finished", format: "date" },
        { key: "progress", label: "Work done", format: "pct" },
        { key: "cost", label: "Design cost", format: "money" },
        { key: "fitted", label: "On the cars", mute: true, priority: 2 },
      ]}
      rows={designs.map((d) => ({
        id: d.id,
        href: href(d.partType),
        cells: {
          part: humanize(d.partType),
          number: d.designNumber,
          date: d.completedDate,
          progress: d.progress,
          cost: d.designCost,
          fitted: d.fitted ? (d.fitted >= 2 ? "Both cars" : "One car") : null,
        },
      }))}
    />
  );
}

/** Finished designs as dots on the season: who develops steadily and who in waves. */
function Completions({ designs, teams }: { designs: Design[]; teams: { id: number; name: string; color: string | null }[] }) {
  const day = (iso: string) => Date.parse(iso) / 86_400_000;
  const done = designs.filter((d) => d.designNumber > 1 && d.completedDate);
  if (done.length < 5) return null;
  const days = done.map((d) => day(d.completedDate!));
  const last = Math.max(...days);
  const start = new Date(Math.min(...days) * 86_400_000);
  start.setUTCDate(1);
  const months: { at: number; label: string }[] = [];
  for (const d = new Date(start); d.getTime() / 86_400_000 <= last; d.setUTCMonth(d.getUTCMonth() + 1)) months.push({ at: d.getTime() / 86_400_000, label: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) });
  const rows = teams
    .map((t) => ({ t, own: done.filter((d) => d.teamId === t.id) }))
    .sort((a, b) => b.own.length - a.own.length)
    .map(({ t, own }) => ({ key: t.id, label: t.name, href: `/teams/${t.id}?tab=car`, color: t.color, dot: teamColor(t.color), values: own.map((d) => day(d.completedDate!)), median: null, text: String(own.length), sub: own.length === 1 ? "design" : "designs" }));
  return (
    <Panel
      level="primary"
      title="Designs finished over the season"
      chart={{ id: "completions", marks: false }}
      actions={<ButtonLink href="/car">See the parts on the car</ButtonLink>}
      source="One dot per finished design on its stored completion date. The design a part starts the season with is left out. A darker dot is several designs on one day."
    >
      <StripRows min={start.getTime() / 86_400_000} max={last} labelWidth="13rem" valueWidth="6rem" ticks={months} rows={rows} />
    </Panel>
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
