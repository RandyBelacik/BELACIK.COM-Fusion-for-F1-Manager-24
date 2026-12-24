import { BarRows, FactGrid } from "@/components/charts/rows";
import { formText } from "@/components/layout/profile-hero";
import { FieldTable, type FieldMetric } from "@/components/tables/field-table";
import { StatTable, type StatCell } from "@/components/tables/stat-table";
import { Panel } from "@/components/ui/panel";
import { bothCars, decisiveRounds, leadDriverShare, mean, medianGap, nextInTable, pitStopSummary, pointsGap, pointsShare, qualifyingTrend, retirementRate, teamRaceGap, type PitStopFact, type ResultFact, type SwingSide } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { fmtNumber, fmtPercent, fmtPoints, fmtSigned, nPoints } from "@/lib/format";
import type { SeasonOverview } from "@/services/views";

/** One season of a constructor: where it stands against the field and why, who scored, and both cars in every round. */
export function TeamSeason({ teamId, ov, seasonId, stops }: { teamId: number; ov: SeasonOverview; seasonId: number; stops: PitStopFact[] }) {
  const { results, rules } = ov;
  const row = ov.teamTable.find((t) => t.key === teamId)!;
  const mine = results.filter((r) => r.teamId === teamId);
  const drivers = row.stats.driverContribution;
  const both = bothCars(teamId, results);
  const share = pointsShare(teamId, results, rules);
  const lead = leadDriverShare(teamId, results);
  const top = Math.max(1, ...ov.completed.map(({ race }) => mine.filter((r) => r.raceId === race.id).reduce((a, r) => a + r.points, 0)));
  const cell = (r: ResultFact | undefined): StatCell =>
    !r ? null : r.finishPosition != null ? { v: r.finishPosition, t: `P${r.finishPosition}`, sub: r.gridPosition != null ? `from ${r.gridPosition}` : undefined, tone: r.points > 0 ? "strong" : undefined } : { v: 99, t: formText(r), tone: "neg", sub: r.gridPosition != null ? `from ${r.gridPosition}` : undefined };

  return (
    <div className="space-y-14">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-14">
          <Field teamId={teamId} ov={ov} seasonId={seasonId} stops={stops} />
          <Panel title="Season facts" source="Maximum: first and second place in every session run.">
            <FactGrid
              cols={2}
              items={[
                { label: "Share of all points awarded", value: fmtPercent(share.awarded, 1) },
                ...(share.ofMaximum == null ? [] : [{ label: "Of the maximum a team could score", value: fmtPercent(share.ofMaximum, 1) }]),
                { label: "One-two finishes", value: both.oneTwo },
                { label: "Both cars at the finish", value: `${both.classified} of ${both.races}` },
              ]}
            />
          </Panel>
        </div>
        <div className="space-y-14">
          <Gap teamId={teamId} ov={ov} />
          <Panel chart="points-by-driver" title="Points by driver" source={lead?.substitution ? "More than two drivers raced or one missed a fifth of the rounds, so the shares do not compare equal seasons." : undefined}>
            <BarRows
              labelWidth="9rem"
              rows={drivers.map((d) => ({ key: d.driverId, label: ov.short.get(d.driverId) ?? "—", href: `/drivers/${d.driverId}?season=${seasonId}`, value: d.points, text: fmtPoints(d.points), sub: d.share == null ? undefined : fmtPercent(d.share, 0) }))}
            />
          </Panel>
        </div>
      </div>
      <div id="team-rounds" className="scroll-mt-16">
      <StatTable
        id="team-rounds"
        title="Both cars round by round"
        noun={["round", "rounds"]}
        source="Stored main-race results; points include sprints."
        columns={[
          { key: "round", label: "Rd", format: "int", mute: true, firstDir: "asc" },
          { key: "race", label: "Grand Prix" },
          ...drivers.map((d) => ({ key: `d${d.driverId}`, label: ov.short.get(d.driverId) ?? "—", align: "right" as const, firstDir: "asc" as const })),
          { key: "points", label: "Points", format: "points", strong: true },
          { key: "total", label: "Total", format: "points", mute: true, priority: 2 },
        ]}
        rows={ov.completed.map(({ race }, i) => {
          const own = mine.filter((r) => r.raceId === race.id);
          const points = own.reduce((a, r) => a + r.points, 0);
          const total = ov.completed.slice(0, i + 1).reduce((a, c) => a + mine.filter((r) => r.raceId === c.race.id).reduce((x, r) => x + r.points, 0), 0);
          return {
            id: race.id,
            href: `/races/${race.id}`,
            cells: { race: race.name, round: race.round, ...Object.fromEntries(drivers.map((d) => [`d${d.driverId}`, cell(own.find((r) => r.driverId === d.driverId && r.session === "race"))])), points: { v: points, bar: points / top }, total },
          };
        })}
      />
      </div>
    </div>
  );
}

const signed = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "") + fmtPoints(Math.abs(v));
const PART = { best: "Better car of each race", second: "Other car", sprint: "Sprints" } as const;
/** What the gap in the table consists of, in points. */
function Gap({ teamId, ov }: { teamId: number; ov: SeasonOverview }) {
  const at = ov.teamTable.findIndex((t) => t.key === teamId);
  const rival = nextInTable(ov.teamTable, at);
  if (!rival) return null;
  const gap = pointsGap(teamId, rival.key, ov.results);
  const race = new Map(ov.completed.map(({ race }) => [race.id, race]));
  const swings = decisiveRounds(teamId, rival.key, ov.results);
  const tone = (v: number) => (v > 0 ? ("pos" as const) : v < 0 ? ("neg" as const) : ("mute" as const));
  const cars = ({ cars }: SwingSide): StatCell =>
    cars.length ? { v: cars[0].finishPosition, t: cars.map((c) => (c.finishPosition != null ? `P${c.finishPosition}` : formText(c))).join(", "), sub: cars.every((c) => c.gridPosition != null) ? cars.map((c) => c.gridPosition).join(", ") : undefined } : null;
  const sprints = swings.some((s) => s.own.sprint != null || s.rival.sprint != null);
  return (
    <div id="points-gap" className="space-y-14">
    <StatTable
      id="team-gap"
      title={gap.total === 0 ? `Level with P${rival.position}` : `${gap.total > 0 ? "Lead over" : "Gap to"} P${rival.position} in points`}
      subtitle={rival.team.name}
      noun={["part", "parts"]}
      columns={[
        { key: "part", label: "From" },
        { key: "own", label: "Own", format: "points" },
        { key: "rival", label: `P${rival.position}`, format: "points", mute: true, title: rival.team.name },
        { key: "diff", label: "Difference", format: "points", strong: true },
      ]}
      rows={[
        ...gap.parts.map((p) => ({ id: p.part, cells: { part: PART[p.part], own: p.own, rival: p.rival, diff: { v: p.own - p.rival, t: signed(p.own - p.rival), tone: tone(p.own - p.rival) } } })),
        { id: "total", className: "font-semibold", cells: { part: "Total", own: ov.teamTable[at].points, rival: rival.points, diff: { v: gap.total, t: signed(gap.total), tone: tone(gap.total) } } },
      ]}
    />
    {swings.length > 0 && (
      <StatTable
        id="team-swings"
        title={gap.total > 0 ? "Rounds that made the lead" : "Rounds that made the gap"}
        subtitle="Finish of both cars, grid in grey"
        noun={["round", "rounds"]}
        columns={[
          { key: "race", label: "Grand Prix" },
          { key: "diff", label: "Points", format: "points", strong: true },
          { key: "own", label: "Own", align: "right", firstDir: "asc" },
          { key: "rival", label: `P${rival.position}`, align: "right", firstDir: "asc", mute: true, title: rival.team.name },
          ...(sprints ? [{ key: "sprint", label: "Sprint", format: "points" as const, mute: true, title: "Difference of the sprint points" }] : []),
        ]}
        rows={swings.map((s) => ({
          id: s.raceId,
          href: `/races/${s.raceId}`,
          cells: {
            race: race.get(s.raceId)?.name.replace(" Grand Prix", "") ?? null,
            own: cars(s.own),
            rival: cars(s.rival),
            sprint: ((d) => d != null && { v: d, t: signed(d) })(s.own.sprint == null && s.rival.sprint == null ? null : (s.own.sprint ?? 0) - (s.rival.sprint ?? 0)) || null,
            diff: { v: s.diff, t: signed(s.diff), tone: tone(s.diff) },
          },
        }))}
        source={`The three largest differences and any equal to the third.${sprints ? " Points include the sprint." : ""}`}
      />
    )}
    </div>
  );
}

/** The figures behind the position, each linked to the page that explains it. */
function Field({ teamId, ov, seasonId, stops }: { teamId: number; ov: SeasonOverview; seasonId: number; stops: PitStopFact[] }) {
  const { results, stages, teamTable } = ov;
  const main = results.filter((r) => r.session === "race");
  const at = teamTable.findIndex((t) => t.key === teamId);
  const rival = nextInTable(teamTable, at);
  const crews = new Map(pitStopSummary(stops).map((c) => [c.teamId, c.medianCleanMs]));
  const stats = new Map(teamTable.map((t) => [t.key, t.stats]));
  const metric = (key: string, label: string, better: "high" | "low", text: (v: number) => string, of: (t: number) => number | null, note?: string, href?: string): FieldMetric => ({
    key,
    label,
    better,
    text,
    note,
    href,
    value: of(teamId),
    rival: rival && of(rival.key),
    field: teamTable.flatMap((t) => of(t.key) ?? []),
  });
  // The largest parts of the gap first: a low rank in a metric that costs no points is not the headline.
  const gap = rival && pointsGap(teamId, rival.key, results);
  const lead = gap && gap.total !== 0 ? `${nPoints(Math.abs(gap.total))} ${gap.total > 0 ? "ahead of" : "behind"} P${rival!.position}: ${gap.parts.filter((p) => p.own !== p.rival).sort((a, b) => Math.sign(gap.total) * (b.own - b.rival - (a.own - a.rival))).map((p) => `${PART[p.part].toLowerCase().replace(" of each race", "")} ${signed(p.own - p.rival)}`).join(", ")}.` : undefined;
  const one = (v: number) => fmtNumber(v, 1);
  const pct = (v: number) => `${fmtSigned(v, 2)} %`;
  return (
    <FieldTable
      id="team-field"
      level="primary"
      color={teamColor(teamTable[at].team.color)}
      rival={rival && { name: rival.team.name, position: rival.position }}
      metrics={[
        metric("ppw", "Points per weekend", "high", one, (t) => stats.get(t)!.pointsPerRace, "both cars, with sprints", `/seasons/${seasonId}?tab=constructors`),
        metric("q1", "Q1 pace to the median team", "low", pct, (t) => medianGap(qualifyingTrend(t, stages).rounds), "median", `/qualifying?season=${seasonId}&tab=constructors`),
        metric("grid", "Average grid", "low", one, (t) => mean(main.flatMap((r) => (r.teamId === t && r.gridPosition != null ? [r.gridPosition] : []))), undefined, `/qualifying?season=${seasonId}`),
        metric("race", "Race pace to the winner", "low", pct, (t) => teamRaceGap(t, results), "median per lap", `/analysis?season=${seasonId}&team=${teamId}`),
        metric("finish", "Average finish", "low", one, (t) => stats.get(t)!.avgFinish, "classified finishes", `/seasons/${seasonId}?tab=results`),
        metric("both", "Both cars in the points", "high", (v) => fmtPercent(v, 0), (t) => ((b) => (b.races ? b.points / b.races : null))(bothCars(t, results)), "of races", "#team-rounds"),
        metric("out", "Retirements", "low", (v) => fmtPercent(v, 0), (t) => retirementRate(main.filter((r) => r.teamId === t))?.rate ?? null, "of starts", `/reliability?season=${seasonId}`),
        metric("stop", "Usual pit stop", "low", (v) => `${fmtNumber(v / 1000, 2)} s`, (t) => crews.get(t) ?? null, "median without incidents", `/paddock/pit-stops?season=${seasonId}`),
      ]}
      lead={lead}
      subtitle="All constructors of the season"
      source="Calculated. On the strip each dot is one constructor, the filled one this team and the ring the rival. Race pace is the average lap over the whole race and contains fuel, tyres, stops and safety cars. The save has no cause of retirement."
    />
  );
}
