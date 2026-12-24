import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LinkedStandings } from "@/components/analysis/linked-standings";
import { RoundChart } from "@/components/charts/round-chart";
import { BarRows, FactGrid } from "@/components/charts/rows";
import { CoreNotes } from "@/components/core/core-notes";
import { CoreLink } from "@/components/layout/core-link";
import { RecordVisit } from "@/components/layout/record-visit";
import { SeasonInView } from "@/components/layout/season-in-view";
import { CrownLight, type CrownData } from "@/components/stage/crown-light";
import { TitleFight } from "@/components/dashboard/title-fight";
import { Stage } from "@/components/stage/stage";
import { ResultsMatrix } from "@/components/tables/results-matrix";
import { StatTable } from "@/components/tables/stat-table";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { pickTab, Tabs } from "@/components/ui/tabs";
import { effectiveNumber, startConversion, wonFromP1, type EntrantKind } from "@/lib/analytics";
import { onDark } from "@/lib/color";
import { fmtNumber, fmtPercent, fmtPoints, nPoints } from "@/lib/format";
import { listSeasons } from "@/services/data";
import { seasonOverview, type SeasonOverview } from "@/services/views";

export const metadata: Metadata = { title: "Season" };

const TABS = [
  { id: "drivers", label: "Drivers" },
  { id: "constructors", label: "Constructors" },
  { id: "results", label: "Results by round" },
  { id: "statistics", label: "Statistics" },
];

export default function SeasonPage(props: PageProps<"/seasons/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Season params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Season({ params, searchParams }: Pick<PageProps<"/seasons/[id]">, "params" | "searchParams">) {
  await connection();
  const id = Number((await params).id);
  const season = (await listSeasons()).find((s) => s.id === id);
  if (!season) notFound();
  const tab = pickTab(TABS, (await searchParams).tab);
  const ov = await seasonOverview(season);
  const kind: EntrantKind = tab === "constructors" ? "constructor" : "driver";
  const crown = crownOf(ov, kind);
  const first = crown?.strands[0];

  return (
    <>
      <RecordVisit kind="season" label={`${season.year} season`} detail={season.sourceName} href={`/seasons/${id}`} />
      <SeasonInView view={String(id)} />
      <Stage
        tall
        title={String(season.year)}
        kicker={kind === "driver" ? "Season, the drivers' championship" : "Season, the constructors' championship"}
        badge={<FixtureBadge kind={season.sourceKind} />}
        color={first?.color}
        description={`${season.completedRaces} of ${season.totalRaces} rounds run, ${ov.raceList.filter((r) => r.race.hasSprint).length} sprint weekends`}
        art={crown && <CrownLight key={kind} data={crown} label={sayCrown(crown, season.year)} />}
        reads={crown && `Once around is the season, height is points. The curtain has the colour of whoever led then${crown.decided != null ? `; it is gold from round ${crown.decided} on, when nobody could catch ${crown.strands[0].short} any more` : ""}.`}
        actions={
          <>
            <ButtonLink href={`/races?season=${id}`}>Calendar</ButtonLink>
            <ButtonLink href={`/report/${id}`}>Report</ButtonLink>
            <CoreLink node={`season:${id}`} />
          </>
        }
      />
      <Tabs items={TABS} current={tab} label="Season" href={(t) => `/seasons/${id}${t === "drivers" ? "" : `?tab=${t}`}`} />
      {tab === "drivers" && ov.results.length > 0 && <CoreNotes career={season.sourceId} node={`season:${id}`} />}
      <div className="mt-4">
        {!ov.results.length ? (
          <EmptyState title="No round has results yet" />
        ) : tab === "results" ? (
          <Panel level="primary" title="Results by round" subtitle="Main race, drivers in championship order" flush>
            <ResultsMatrix
              rows={ov.driverTable.map((d) => ({ ...d, name: ov.short.get(d.key)! }))}
              races={ov.raceList.map(({ race }) => ({ id: race.id, round: race.round, name: race.name, completed: race.completed, hasSprint: race.hasSprint }))}
              results={ov.results}
              qualifying={ov.qualifying}
            />
          </Panel>
        ) : tab === "statistics" ? (
          <Statistics ov={ov} />
        ) : (
          <Championship ov={ov} kind={tab === "constructors" ? "constructor" : "driver"} year={season.year} />
        )}
      </div>
    </>
  );
}

/** The points of everyone after every round, and who led. Rounds of a table begin where it has its first result. */
function crownOf(ov: SeasonOverview, kind: EntrantKind): CrownData | null {
  const rows = ov.rowsOf(kind);
  if (!rows.length || !ov.rounds.length || !(rows[0].points > 0)) return null;
  const t = kind === "driver" ? ov.title.drivers : ov.title.constructors;
  return {
    strands: rows.map((r) => ({ id: r.key, name: r.name, short: r.shortName, color: r.color, points: r.cumulative.map((x) => x ?? 0), total: nPoints(r.points) })),
    rounds: ov.raceList.length,
    led: ov.rounds.map((_, i) => rows.findIndex((r) => r.positions[i] === 1)).map((x) => Math.max(0, x)),
    decided: t?.champion != null ? t.history.clinchRound : null,
    base: kind === "driver" ? "/drivers/" : "/teams/",
  };
}
const sayCrown = (d: CrownData, year: number) => `The championship of ${year} as a crown: ${d.strands.slice(0, 3).map((s) => `${s.name} ${s.total}`).join(", ")}.${d.decided != null ? ` Decided after round ${d.decided}.` : ""}`;

/** One sentence per fact about the title: exact arithmetic on the points still available, no forecast. */
function Championship({ ov, kind, year }: { ov: SeasonOverview; kind: EntrantKind; year: number }) {
  const t = kind === "driver" ? ov.title.drivers : ov.title.constructors;
  const name = (key: number) => (kind === "driver" ? ov.short.get(key) : ov.teamsById.get(key)?.name) ?? "—";
  const h = t?.history;
  const race = (round: number) => ov.raceList.find((r) => r.race.round === round)?.race.name ?? "";
  const rows = ov.rowsOf(kind);
  const facts = t && h ? [
    t.champion != null
      ? { label: "Decided after", value: h.clinchRound ? `Round ${h.clinchRound}` : "—", note: h.clinchRound ? `${race(h.clinchRound)}${h.clinchRound < ov.calendar.length ? "" : ", the last one"}` : undefined }
      : { label: "Can still win", value: String(t.alive.size), note: `${nPoints(t.available)} still available` },
    { label: "Lead changes", value: String(h.leadChanges), note: h.leaders === 1 ? "one leader all season" : `${h.leaders} different leaders` },
    { label: "Largest lead", value: h.largestLead ? fmtPoints(h.largestLead.points) : "—", note: h.largestLead ? `points after round ${h.largestLead.round}, ${race(h.largestLead.round)}` : undefined },
    ...(t.champion == null ? [{ label: "Leader needs to be sure", value: fmtPoints(t.toClinch), note: "points, whatever the others score" }] : []),
  ] : [];
  return (
    <>
      <TitleFight ov={ov} rows={rows} available={t?.available ?? null} remaining={ov.calendar.length - ov.completed.length} swing={t?.swingPerRound ?? null} decided={t?.champion != null} />
      {t && h && (
        <dl aria-label="About the title" className="facts">
          {facts.map((f) => (
            <div key={f.label}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
              {f.note && <dd className="facts-note">{f.note}</dd>}
            </div>
          ))}
        </dl>
      )}
      <Panel
        level="primary"
        title={kind === "driver" ? "Drivers' championship" : "Constructors' championship"}
        source={`Calculated from every stored result, sprints included; ties by countback.${ov.rules?.derived ? " The points scale was read from the results, because no save of this season with its rules was imported." : ""}`}
        flush
      >
        <LinkedStandings key={kind} rows={rows} rounds={ov.rounds} kind={kind} title={`${kind === "driver" ? "Drivers'" : "Constructors'"} championship ${year}`} />
      </Panel>
    </>
  );
}

function Statistics({ ov }: { ov: SeasonOverview }) {
  const main = ov.results.filter((r) => r.session === "race");
  const p1 = wonFromP1(ov.results);
  const races = ov.completed.length;
  const wins = ov.driverTable.filter((d) => d.wins).sort((a, b) => b.wins - a.wins);
  const out = main.filter((r) => r.status === "dnf").length;
  const poles = new Set(ov.qualifying.filter((q) => q.position === 1).map((q) => q.driverId)).size;
  const known = ov.completed.filter((r) => r.race.safetyCars != null);
  const sum = (f: (r: (typeof known)[number]["race"]) => number | null) => known.reduce((a, r) => a + (f(r.race) ?? 0), 0);
  const h = ov.title.drivers?.history;
  const leaderColor = onDark(ov.driverTable[0]?.team?.color ?? null);
  const rain = ov.completed.filter((r) => r.race.raceRain).length;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      {h && (
        <div className="min-w-0">
        {h.rounds.length > 1 && (
          <Panel level="primary" title="Lead against the points still available" source="Calculated. Where the lines meet, the title is decided.">
            <RoundChart
              id="title-margin"
              title="Lead against the points still available"
              subtitle="Drivers' championship"
              mode="points"
              height={300}
              rounds={h.rounds.map((r) => r.round)}
              ariaLabel="Lead of the championship and points one driver could still score, after each round"
              series={[
                { id: "title-1", name: "Lead", color: leaderColor, values: h.rounds.map((r) => r.lead) },
                { id: "title-2", name: "Still available", color: "#8fa1ab", values: h.rounds.map((r) => r.available) },
              ]}
            />
          </Panel>
        )}
        </div>
      )}
      <div className="space-y-6">
        <Panel chart="winners" title="Race winners" subtitle={`${races} races`}>
          <BarRows
            rows={wins.map((d) => ({ key: d.key, label: ov.short.get(d.key)!, color: d.team?.color ?? null, href: `/drivers/${d.key}`, value: d.wins, text: String(d.wins), sub: `${startConversion(d.key, ov.results).p1ToWin.hit} from P1` }))}
          />
        </Panel>
        <Panel title="Season facts" source={known.length && known.length < races ? `Conditions are stored for ${known.length} of ${races} races.` : undefined}>
          <FactGrid
            cols={1}
            items={[
              { label: "Won from P1", value: `${p1.converted} of ${p1.races}`, note: "the first car on the grid won" },
              { label: "Balance of wins", value: fmtNumber(effectiveNumber(wins.map((d) => d.wins)), 1), note: "equal winners with the same spread" },
              ...(poles ? [{ label: "Pole sitters", value: poles }] : []),
              { label: "Retirements", value: `${out} of ${main.length}`, note: `${fmtPercent(out / main.length)} of starts` },
              ...(known.length
                ? [
                    { label: "Safety cars", value: sum((r) => r.safetyCars), note: `${sum((r) => r.virtualSafetyCars)} virtual` },
                    { label: "Races with rain", value: rain },
                  ]
                : []),
            ]}
          />
        </Panel>
      </div>
      {h && <div className="min-w-0 xl:col-span-2">
        <StatTable
          id="title-history"
          title="Championship round by round"
          noun={["round", "rounds"]}
          columns={[
            { key: "race", label: "After" },
            { key: "round", label: "Rd", format: "int", mute: true, firstDir: "asc" },
            { key: "leader", label: "Leader" },
            { key: "lead", label: "Lead", format: "points", strong: true },
            { key: "available", label: "Still available", format: "points", title: "Most points one driver could still score in the rounds left", priority: 2 },
            { key: "alive", label: "Can still win", format: "int", title: "Drivers who could still finish first", priority: 2 },
          ]}
          rows={h.rounds.map((r, i) => {
            const race = ov.raceList.find((x) => x.race.round === r.round)!.race;
            const d = ov.driverTable.find((x) => x.key === r.leader);
            return {
              id: r.round,
              href: `/races/${race.id}`,
              cells: {
                race: race.name,
                round: r.round,
                leader: { v: ov.short.get(r.leader)!, color: d?.team?.color ?? null, badge: i > 0 && h.rounds[i - 1].leader !== r.leader ? "New leader" : undefined },
                lead: r.lead,
                available: r.available,
                alive: r.alive,
              },
            };
          })}
          source="Calculated. Can still win: drivers who could still finish first if they won everything that is left."
        />
      </div>}
    </div>
  );
}
