import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { DumbbellRows } from "@/components/charts/rows";
import { StatTable, type StatCell } from "@/components/tables/stat-table";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { pickTab, Tabs } from "@/components/ui/tabs";
import { mean, medianGap, poleGaps, QUALIFYING_MIN, qualifyingTrend, stageGaps, stageRates, teammateGaps } from "@/lib/analytics";
import { driverName, fmtSigned } from "@/lib/format";
import { resolveSeason } from "@/services/data";
import { seasonOverview } from "@/services/views";

export const metadata: Metadata = { title: "Qualifying" };

const TABS = [
  { id: "summary", label: "Drivers" },
  { id: "rounds", label: "Round by round" },
  { id: "constructors", label: "Constructors" },
];
/** Gap bands of the heat table in per cent, closest first. */
const BANDS = [0.25, 0.5, 1, 1.75];
const heat = (gap: number) => 5 - BANDS.filter((b) => gap > b).length;

export default function QualifyingPage(props: PageProps<"/qualifying">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Qualifying searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Qualifying({ searchParams }: { searchParams: PageProps<"/qualifying">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season } = await resolveSeason(sp.season);
  if (!season) {
    return (
      <>
        <PageHeader title="Qualifying" />
        <EmptyState title="No qualifying sessions" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </>
    );
  }
  const tab = pickTab(TABS, sp.tab);
  const { qualifying, stages, driverTable, teamTable, raceList, short } = await seasonOverview(season);
  const sessions = [...new Set(qualifying.map((q) => q.round))].sort((a, b) => a - b);
  const header = <PageHeader title={`${season.year} qualifying`} description={sessions.length ? `${sessions.length} sessions, sprint shootouts not included` : undefined} />;
  if (!sessions.length) {
    return (
      <>
        {header}
        <EmptyState title="No qualifying stored for this season" action={<ButtonLink href="/seasons">Choose another season</ButtonLink>}>
          The game deletes qualifying results when a season ends. Import a save made during {season.year} to add them. Grid positions are kept and shown on the driver pages.
        </EmptyState>
      </>
    );
  }
  const timed = qualifying.some((q) => q.bestLapMs);
  const drivers = driverTable.filter((d) => qualifying.some((q) => q.driverId === d.key));
  const byStage = stages.some((s) => !s.shootout);
  const nameOf = (round: number) => raceList.find((r) => r.race.round === round)?.race.name ?? `Round ${round}`;
  /** The teammate met most often in qualifying. */
  const mateOf = (id: number) => {
    const count = new Map<number, number>();
    for (const q of qualifying.filter((x) => x.driverId === id))
      for (const m of qualifying) if (m.raceId === q.raceId && m.teamId === q.teamId && m.driverId !== id) count.set(m.driverId, (count.get(m.driverId) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  };

  return (
    <>
      {header}
      <Tabs items={TABS} current={tab} label="Qualifying" href={(t) => `/qualifying?season=${season.id}${t === "summary" ? "" : `&tab=${t}`}`} />
      <div className="mt-4">
        {tab === "summary" && (
          <StatTable
            id="qualifying-drivers"
            level="primary"
            title="One-lap pace"
            noun={["driver", "drivers"]}
            sort={{ key: timed ? "pole" : "avg", dir: "asc" }}
            actions={[{ label: "Compare", href: "/compare/drivers?ids=", min: 2, max: 4 }]}
            source={`Calculated from stored laps; medians from at least ${QUALIFYING_MIN} sessions. Percentages, because circuits differ in length: 0.5 % is about 0.4 s on a lap of 80 s. Teammates are compared on the last stage both reached. The car is part of every value except the teammate gap.`}
            columns={[
              { key: "driver", label: "Driver" },
              { key: "team", label: "Constructor", mute: true, priority: 3 },
              { key: "pole", label: "To pole, %", format: "dec2", better: "low", title: "Median gap of the last lap to the pole lap" },
              ...(byStage ? [{ key: "stage", label: "To stage best, %", format: "dec2" as const, better: "low" as const, priority: 2 as const, title: "Median gap to the fastest lap of the last stage the driver took part in" }] : []),
              { key: "mate", label: "Teammate", mute: true, priority: 2 },
              ...(byStage ? [{ key: "vs", label: "To teammate, %", format: "signed2" as const, firstDir: "asc" as const, title: "Median gap to the teammate; negative means faster" }] : []),
              { key: "ahead", label: "Ahead", align: "right" as const, title: "Sessions qualified ahead of the teammate, of those they shared", priority: 2 },
              { key: "avg", label: "Avg. position", format: "dec1", better: "low" },
              { key: "poles", label: "Poles", format: "int", better: "high" },
              ...(byStage
                ? [
                    { key: "q3", label: "Reached Q3", format: "pct" as const, better: "high" as const, priority: 3 as const },
                    { key: "q1", label: "Out in Q1", format: "pct" as const, better: "low" as const, hidden: true },
                  ]
                : []),
              { key: "n", label: "Sessions", format: "int", mute: true, hidden: true },
            ]}
            rows={drivers.map((d) => {
              const mine = qualifying.filter((q) => q.driverId === d.key);
              const mate = mateOf(d.key);
              const shared = mine.flatMap((q) => {
                const m = qualifying.find((x) => x.driverId === mate && x.raceId === q.raceId && x.teamId === q.teamId);
                return m ? [q.position < m.position] : [];
              });
              const [q1, , q3] = stageRates(d.key, stages);
              const vs = mate == null ? null : medianGap(teammateGaps(d.key, mate, stages));
              const n = mine.length;
              return {
                id: d.key,
                href: `/drivers/${d.key}?season=${season.id}&tab=season`,
                cells: {
                  driver: { v: driverName(d.driver), color: d.team?.color ?? null },
                  team: d.team?.name ?? null,
                  pole: medianGap(poleGaps(d.key, qualifying)),
                  stage: medianGap(stageGaps(d.key, stages)),
                  mate: mate == null ? null : (short.get(mate) ?? null),
                  vs: vs == null ? null : { v: vs, tone: vs < 0 ? "pos" : vs > 0 ? "neg" : undefined },
                  ahead: shared.length ? { v: shared.filter(Boolean).length / shared.length, t: `${shared.filter(Boolean).length} of ${shared.length}` } : null,
                  avg: mean(mine.map((q) => q.position)),
                  poles: mine.filter((q) => q.position === 1).length,
                  q3: n && byStage ? q3 / n : null,
                  q1: n && byStage ? q1 / n : null,
                  n,
                },
              };
            })}
          />
        )}
        {tab === "rounds" && (
          <StatTable
            id="qualifying-rounds"
            level="primary"
            title={byStage ? "Gap to the best lap of the stage, %" : "Qualifying position"}
            noun={["driver", "drivers"]}
            pinFirst
            source={
              byStage
                ? `Each cell is the driver's gap in the last stage reached. Stronger shades are closer to the best lap: within ${BANDS.map((b) => b).join(", ")} % and beyond. Column titles name the race.`
                : "Stored qualifying positions."
            }
            columns={[
              { key: "driver", label: "Driver" },
              ...(byStage ? [{ key: "median", label: "Median", format: "dec2" as const, better: "low" as const, strong: true }] : []),
              ...sessions.map((r) => ({ key: `r${r}`, label: `R${r}`, format: byStage ? ("dec2" as const) : ("int" as const), firstDir: "asc" as const, title: nameOf(r) })),
            ]}
            rows={drivers.map((d) => {
              const gaps = stageGaps(d.key, stages);
              return {
                id: d.key,
                href: `/drivers/${d.key}?season=${season.id}&tab=season`,
                cells: {
                  driver: { v: driverName(d.driver), color: d.team?.color ?? null },
                  median: medianGap(gaps),
                  ...Object.fromEntries(
                    sessions.map((r): [string, StatCell] => {
                      const g = gaps.find((x) => x.round === r);
                      const q = qualifying.find((x) => x.round === r && x.driverId === d.key);
                      if (!byStage) return [`r${r}`, q?.position ?? null];
                      return [`r${r}`, g ? { v: g.gapPct, heat: heat(g.gapPct), title: `${nameOf(r)}: P${q?.position ?? "?"}, last lap in Q${g.stage}` } : null];
                    }),
                  ),
                },
              };
            })}
          />
        )}
        {tab === "constructors" &&
          (byStage ? (
            <div className="space-y-6">
            <PaceChange teams={teamTable.map((t) => ({ key: t.key, name: t.team.name, color: t.team.color, rounds: qualifyingTrend(t.key, stages).rounds }))} seasonId={season.id} />
            <StatTable
              id="qualifying-teams"
              title="Car pace over the season"
              subtitle="Best Q1 lap of the team against the median team"
              noun={["constructor", "constructors"]}
              sort={{ key: "late", dir: "asc" }}
              source="Q1 is used because every car runs in it. Negative means faster than the median team. The change compares the last five rounds with the first five and needs eight rounds; it shows development and circuits together, not the effect of single parts."
              columns={[
                { key: "team", label: "Constructor" },
                { key: "early", label: "First five, %", format: "signed2", firstDir: "asc", title: "Median of the first five rounds" },
                { key: "late", label: "Last five, %", format: "signed2", better: "low", title: "Median of the last five rounds" },
                { key: "change", label: "Change", format: "signed2", firstDir: "asc", title: "Percentage points; negative means the car gained on the field" },
                { key: "slope", label: "Per round", format: "signed3", firstDir: "asc", priority: 2, title: "Median of all pairwise slopes, percentage points per round" },
                { key: "best", label: "Best round", priority: 3, mute: true },
                { key: "n", label: "Sessions", format: "int", mute: true, hidden: true },
              ]}
              rows={teamTable.map((t) => {
                const trend = qualifyingTrend(t.key, stages);
                const enough = trend.rounds.length >= 8;
                const med = (xs: { gapPct: number }[]) => medianGap(xs);
                const best = [...trend.rounds].sort((a, b) => a.gapPct - b.gapPct)[0];
                return {
                  id: t.key,
                  href: `/teams/${t.key}?season=${season.id}`,
                  cells: {
                    team: { v: t.team.name, color: t.team.color },
                    early: enough ? med(trend.rounds.slice(0, 5)) : null,
                    late: enough ? med(trend.rounds.slice(-5)) : medianGap(trend.rounds),
                    change: trend.change == null ? null : { v: trend.change, tone: trend.change < -0.05 ? "pos" : trend.change > 0.05 ? "neg" : undefined },
                    slope: trend.slope,
                    best: best ? nameOf(best.round) : null,
                    n: trend.rounds.length,
                  },
                };
              })}
            />
            </div>
          ) : (
            <EmptyState title="No stage laps stored">Import the save again: earlier versions of Fusion read the final classification only.</EmptyState>
          ))}
      </div>
    </>
  );
}

/** The car at the start and at the end of the season so far, both against the median team: who gained on the field. */
function PaceChange({ teams, seasonId }: { teams: { key: number; name: string; color: string | null; rounds: { gapPct: number }[] }[]; seasonId: number }) {
  const rows = teams
    .filter((t) => t.rounds.length >= 8)
    .map((t) => ({ t, a: medianGap(t.rounds.slice(0, 5))!, b: medianGap(t.rounds.slice(-5))! }))
    .sort((x, y) => x.b - y.b);
  if (!rows.length) return null;
  const all = rows.flatMap((r) => [r.a, r.b]);
  const [min, max] = [Math.min(...all), Math.max(...all)];
  const step = max - min > 2 ? 1 : 0.5;
  const ticks = Array.from({ length: Math.floor(max / step) - Math.ceil(min / step) + 1 }, (_, i) => +((Math.ceil(min / step) + i) * step).toFixed(1));
  return (
    <Panel level="primary" title="Who gained on the field" chart="pace-change" subtitle="Gap to the median team in Q1, faster to the right" source="Hollow: median of the first five rounds. Filled: median of the last five. In percent of the lap.">
      <DumbbellRows
        invert
        axis={{ min, max, ticks }}
        rows={rows.map(({ t, a, b }) => ({
          key: t.key,
          label: t.name,
          href: `/teams/${t.key}?season=${seasonId}`,
          color: t.color,
          a,
          b,
          aText: `${fmtSigned(a, 2)} %`,
          bText: `${fmtSigned(b, 2)} %`,
          note: fmtSigned(b - a, 2),
          noteTone: b - a < -0.05 ? ("pos" as const) : b - a > 0.05 ? ("neg" as const) : undefined,
        }))}
      />
    </Panel>
  );
}
