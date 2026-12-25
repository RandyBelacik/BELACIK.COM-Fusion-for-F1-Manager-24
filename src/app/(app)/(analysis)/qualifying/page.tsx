import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { DumbbellRows } from "@/components/charts/rows";
import { Welcome } from "@/components/layout/welcome";
import { MarginLight, type Margin } from "@/components/stage/margin-light";
import { PoleLight, type PoleCar } from "@/components/stage/pole-light";
import { Stage } from "@/components/stage/stage";
import "@/components/stage/stage-analysis.css";
import { StatTable, type StatCell } from "@/components/tables/stat-table";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { pickTab, SegmentLinks, Tabs } from "@/components/ui/tabs";
import { mean, medianGap, orderFromStages, poleGaps, QUALIFYING_MIN, qualifyingTrend, stageGaps, stageRates, stagesOf, teammateGaps, type QualifyingSession } from "@/lib/analytics";
import { driverCode, driverName, fmtSigned } from "@/lib/format";
import { SAVE_TIP } from "@/lib/save-tip";
import { loadFacts, resolveSeason } from "@/services/data";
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
  const { season, whole: every, view, run } = await resolveSeason(sp.season, "/qualifying");
  if (!season) return <Welcome />;
  const tab = pickTab(TABS, sp.tab);
  // A save holds the qualifying of its own season; several saves of one career add up.
  const stored = new Set((await loadFacts({ sourceId: season.sourceId })).qualifying.map((q) => q.seasonId)).size;
  const whole = every && stored > 1;
  const { qualifying: main, stages, driverTable, teamTable, raceList, short } = await seasonOverview(season, whole);
  // The two sessions of a sprint weekend are read apart: one page, one switch.
  const sprints = orderFromStages(stages, "sprint");
  const session: QualifyingSession = sp.session === "sprint" && sprints.length ? "sprint" : "race";
  const isSprint = session === "sprint";
  const qualifying = isSprint ? sprints : main;
  const Q = isSprint ? "SQ" : "Q";
  const at = (t: string, s: QualifyingSession) => `/qualifying?${new URLSearchParams({ season: view, ...(s === "sprint" ? { session: s } : {}), ...(t === "summary" ? {} : { tab: t }) })}`;
  const sessions = [...new Set(qualifying.map((q) => q.round))].sort((a, b) => a - b);
  const sprintRounds = new Set(sprints.map((q) => q.raceId)).size;
  const drivers = driverTable.filter((d) => qualifying.some((q) => q.driverId === d.key));
  // The picture: the median of every driver, and the gap of each session it comes from.
  const cars = drivers
    .flatMap((d): PoleCar[] => {
      const each = poleGaps(d.key, qualifying);
      const gap = medianGap(each);
      return gap == null ? [] : [{ id: d.key, name: driverName(d.driver), short: short.get(d.key) ?? d.driver.lastName, color: d.team?.color ?? null, gap: +gap.toFixed(3), each: each.map((e) => +e.gapPct.toFixed(2)) }];
    })
    .sort((a, b) => a.gap - b.gap);
  const poles = drivers.map((d) => ({ d, n: qualifying.filter((q) => q.driverId === d.key && q.position === 1).length })).sort((a, b) => b.n - a.n);
  const most = poles.filter((x) => x.n === poles[0]?.n);
  const years = run.filter((s) => qualifying.some((q) => q.seasonId === s.id)).map((s) => s.year);
  const header = (
    <Stage
      title={isSprint ? "Sprint qualifying" : "Qualifying"}
      kicker={<>{whole ? (years.length > 1 ? `${years[0]} to ${years.at(-1)}` : `${years[0]}`) : `Season ${season.year}`}{sessions.length > 0 && <span>{sessions.length} {sessions.length === 1 ? "session" : "sessions"}{isSprint ? ", each setting the grid of a sprint" : ""}</span>}</>}
      color={cars[0]?.color}
      tall
      art={cars.length > 1 && <PoleLight key={session} data={{ cars }} view={String(season.id)} label={`Median gap to pole of ${cars.length} drivers. The quickest: ${cars.slice(0, 3).map((c) => `${c.name} ${c.gap.toFixed(2)} %`).join(", ")}. The slowest: ${cars.at(-1)!.name} ${cars.at(-1)!.gap.toFixed(2)} %.`} />}
      reads={cars.length > 1 ? `The wire is ${isSprint ? "the quickest lap" : "pole"}. Each light stands as far off it as the driver's median gap, each spark is one session.` : undefined}
      meta={sessions.length ? [
        ...(cars.length ? [{ label: isSprint ? "Closest to first" : "Closest to pole", value: `${cars[0].short}, ${cars[0].gap.toFixed(2)} %` }] : []),
        ...(most.length && most[0].n ? [{ label: isSprint ? "Most often first" : "Most poles", value: `${most.length > 2 ? `${most.length} drivers` : most.map((x) => short.get(x.d.key)).join(" and ")}, ${most[0].n}` }] : []),
      ] : undefined}
      actions={sprints.length ? <SegmentLinks label="Session" current={session} href={(s) => at(tab, s as QualifyingSession)} items={[{ id: "race", label: "Qualifying" }, { id: "sprint", label: "Sprint qualifying", count: sprintRounds }]} /> : null}
    />
  );
  if (!sessions.length) {
    return (
      <>
        {header}
        <EmptyState title="No qualifying stored for this season" action={<ButtonLink href="/seasons">Choose another season</ButtonLink>}>
          {SAVE_TIP} A save made during {season.year} still closes this gap. Grid positions are kept and shown on the driver pages.
        </EmptyState>
      </>
    );
  }
  const lastPlace = Math.max(2, ...qualifying.map((q) => q.position));
  const timed = qualifying.some((q) => q.bestLapMs);
  const byStage = stagesOf(stages, session).length > 0;
  const nameOf = (round: number) => raceList.find((r) => r.race.round === round)?.race.name ?? `Round ${round}`;
  /** Column of a round; over a career with its year in front. */
  const tagOf = (round: number) => {
    const race = raceList.find((r) => r.race.round === round)?.race;
    return whole && race ? `${race.name.slice(2, 4)} R${raceList.filter((r) => r.race.seasonId === race.seasonId && r.race.round <= round).length}` : `R${round}`;
  };
  // What stood between first and second, session by session.
  const who = (id: number, teamId: number) => {
    const d = driverTable.find((x) => x.key === id);
    return d ? { code: driverCode(d.driver), name: driverName(d.driver), color: teamTable.find((t) => t.key === teamId)?.team.color ?? d.team?.color ?? null } : null;
  };
  const margins = sessions.flatMap((round): Margin[] => {
    const [a, b] = [1, 2].map((place) => qualifying.find((q) => q.round === round && q.position === place));
    const [first, second] = [a, b].map((q) => q && who(q.driverId, q.teamId));
    if (!a?.bestLapMs || !b?.bestLapMs || !first || !second || b.bestLapMs < a.bestLapMs) return [];
    return [{ tag: tagOf(round), race: nameOf(round), href: `/races/${a.raceId}?tab=${isSprint ? "sprint-qualifying" : "qualifying"}`, first, second, ms: b.bestLapMs - a.bestLapMs }];
  });
  const least = margins.reduce((best, m, i) => (m.ms < margins[best].ms ? i : best), 0);
  const closest = margins[least];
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
      <Tabs items={TABS} current={tab} label="Qualifying" href={(t) => at(t, session)} />
      <div className="mt-4">
        {tab === "summary" && margins.length > 1 && (
          <section className="margin-band" aria-labelledby="closest">
            <div>
              <h2 id="closest">{isSprint ? "The closest first place" : "The closest pole"}</h2>
              <p className="margin-big">{(closest.ms / 1000).toFixed(3)}<small> s</small></p>
              <p>{closest.first.name} ahead of {closest.second.name}, {closest.race}. The widest was {(Math.max(...margins.map((m) => m.ms)) / 1000).toFixed(3)} s.</p>
              <p className="margin-reads">Each light hangs from {isSprint ? "the quickest lap" : "pole"} as far down as the second lap was behind it.</p>
            </div>
            <figure><MarginLight data={{ list: margins, least }} label={`What stood between first and second in ${margins.length} sessions, in seconds: ${margins.map((m) => `${m.race} ${(m.ms / 1000).toFixed(3)}, ${m.first.name} ahead of ${m.second.name}`).join("; ")}.`} /></figure>
          </section>
        )}
        {tab === "summary" && (
          <StatTable
            id={isSprint ? "sprint-qualifying-drivers" : "qualifying-drivers"}
            level="primary"
            title={isSprint ? "One-lap pace before the sprint" : "One-lap pace"}
            noun={["driver", "drivers"]}
            sort={{ key: timed ? "pole" : "avg", dir: "asc" }}
            actions={[{ label: "Compare", href: "/compare/drivers?ids=", min: 2, max: 4 }]}
            source={`${isSprint ? "The order is that of the last stage reached, because the save keeps no list of its own for this session. " : ""}Calculated from stored laps; medians from at least ${QUALIFYING_MIN} sessions. Percentages, because circuits differ in length: 0.5 % is about 0.4 s on a lap of 80 s. Teammates are compared on the last stage both reached. The car is part of every value except the teammate gap.`}
            columns={[
              { key: "driver", label: "Driver" },
              { key: "team", label: "Constructor", mute: true, priority: 3 },
              ...(sessions.length > 1 ? [{ key: "each", label: isSprint ? "Every sprint" : "Every session", noExport: true, priority: 2 as const, title: `One mark a session: the higher, the better the place. White is ${isSprint ? "the first place" : "pole"}` }] : []),
              { key: "pole", label: "To pole, %", format: "dec2", better: "low", title: "Median gap of the last lap to the pole lap" },
              ...(byStage ? [{ key: "stage", label: "To stage best, %", format: "dec2" as const, better: "low" as const, priority: 2 as const, title: "Median gap to the fastest lap of the last stage the driver took part in" }] : []),
              { key: "mate", label: "Teammate", mute: true, priority: 2 },
              ...(byStage ? [{ key: "vs", label: "To teammate, %", format: "signed2" as const, firstDir: "asc" as const, title: "Median gap to the teammate; negative means faster" }] : []),
              { key: "ahead", label: "Ahead", align: "right" as const, title: "Sessions qualified ahead of the teammate, of those they shared", priority: 2 },
              { key: "avg", label: "Avg. position", format: "dec1", better: "low" },
              { key: "poles", label: isSprint ? "Fastest" : "Poles", format: "int", better: "high", title: isSprint ? "Sessions finished first" : undefined },
              ...(byStage
                ? [
                    { key: "q3", label: `Reached ${Q}3`, format: "pct" as const, better: "high" as const, priority: 3 as const },
                    { key: "q1", label: `Out in ${Q}1`, format: "pct" as const, better: "low" as const, hidden: true },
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
              const [q1, , q3] = stageRates(d.key, stages, session);
              const vs = mate == null ? null : medianGap(teammateGaps(d.key, mate, stages, session));
              const n = mine.length;
              return {
                id: d.key,
                href: `/drivers/${d.key}?season=${season.id}&tab=season`,
                cells: {
                  driver: { v: driverName(d.driver), color: d.team?.color ?? null },
                  team: d.team?.name ?? null,
                  each: mine.length ? { v: mean(mine.map((q) => q.position)), trace: { races: sessions.length, last: lastPlace, color: d.team?.color, marks: mine.map((q) => [sessions.indexOf(q.round), q.position] as const), label: `${mine.length} sessions, places ${Math.min(...mine.map((q) => q.position))} to ${Math.max(...mine.map((q) => q.position))}` } } : null,
                  pole: medianGap(poleGaps(d.key, qualifying)),
                  stage: medianGap(stageGaps(d.key, stages, session)),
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
            id={isSprint ? "sprint-qualifying-rounds" : "qualifying-rounds"}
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
              ...sessions.map((r) => ({ key: `r${r}`, label: tagOf(r), format: byStage ? ("dec2" as const) : ("int" as const), firstDir: "asc" as const, title: nameOf(r) })),
            ]}
            rows={drivers.map((d) => {
              const gaps = stageGaps(d.key, stages, session);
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
                      return [`r${r}`, g ? { v: g.gapPct, heat: heat(g.gapPct), title: `${nameOf(r)}: P${q?.position ?? "?"}, last lap in ${Q}${g.stage}` } : null];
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
            <PaceChange teams={teamTable.map((t) => ({ key: t.key, name: t.team.name, color: t.team.color, rounds: qualifyingTrend(t.key, stages, session).rounds }))} seasonId={season.id} />
            <StatTable
              id={isSprint ? "sprint-qualifying-teams" : "qualifying-teams"}
              title={whole ? "Car pace over the career" : "Car pace over the season"}
              subtitle={`Best ${Q}1 lap of the team against the median team`}
              noun={["constructor", "constructors"]}
              sort={{ key: "late", dir: "asc" }}
              source={`${Q}1 is used because every car runs in it. Negative means faster than the median team. ${isSprint ? "A season has too few sprints for a change over the season; the value is the median of all of them." : "The change compares the last five rounds with the first five and needs eight rounds; it shows development and circuits together, not the effect of single parts."}`}
              columns={[
                { key: "team", label: "Constructor" },
                ...(isSprint ? [{ key: "late", label: "To the median team, %", format: "signed2" as const, better: "low" as const, title: `Median of the season, from ${QUALIFYING_MIN} sessions on` }] : [
                  { key: "early", label: "First five, %", format: "signed2" as const, firstDir: "asc" as const, title: "Median of the first five rounds" },
                  { key: "late", label: "Last five, %", format: "signed2" as const, better: "low" as const, title: "Median of the last five rounds" },
                  { key: "change", label: "Change", format: "signed2" as const, firstDir: "asc" as const, title: "Percentage points; negative means the car gained on the field" },
                  { key: "slope", label: "Per round", format: "signed3" as const, firstDir: "asc" as const, priority: 2 as const, title: "Median of all pairwise slopes, percentage points per round" },
                ]),
                { key: "best", label: "Best round", priority: 3, mute: true },
                { key: "n", label: "Sessions", format: "int", mute: true, hidden: !isSprint },
              ]}
              rows={teamTable.map((t) => {
                const trend = qualifyingTrend(t.key, stages, session);
                const enough = trend.rounds.length >= 8;
                const med = (xs: { gapPct: number }[]) => medianGap(xs);
                const best = [...trend.rounds].sort((a, b) => a.gapPct - b.gapPct)[0];
                return {
                  id: t.key,
                  href: `/teams/${t.key}?season=${view}`,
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
