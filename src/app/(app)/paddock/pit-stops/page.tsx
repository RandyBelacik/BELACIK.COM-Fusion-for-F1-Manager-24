import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { StripRows } from "@/components/charts/rows";
import { PitLight } from "@/components/stage/pit-light";
import { Stage } from "@/components/stage/stage";
import { StatTable, type StatCell } from "@/components/tables/stat-table";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { PIT_STOP_STAGES } from "@/ingestion/canonical";
import { pitStopSummary, quantile } from "@/lib/analytics";
import { heatOf, teamColor } from "@/lib/color";
import { columnName, fmtDate, fmtSeconds, humanize } from "@/lib/format";
import { SAVE_TIP } from "@/lib/save-tip";
import { listDriversOfSource, listTeamsOfSource } from "@/services/data";
import { listPitCrewAttributes, listSeasonPitStops, listStageAverages, listStagesOf, seasonsWithStops } from "@/services/extended";
import { shortNames } from "@/services/views";
import { loadPaddock, StageFigures } from "../shared";

export const metadata: Metadata = { title: "Pit crews" };

const ATTRIBUTES = [
  { key: "wheel_gun", label: "Wheel gun" },
  { key: "wheel_off", label: "Wheel off" },
  { key: "wheel_on", label: "Wheel on" },
  { key: "front_and_rear_jacks", label: "Jacks", title: "Front and rear jacks" },
  { key: "car_release", label: "Release", title: "Car release" },
  { key: "speed", label: "Speed" },
  { key: "wing_adjustment_and_replacement", label: "Wing", title: "Wing adjustment and replacement" },
  { key: "car_setup", label: "Setup", title: "Car setup" },
  { key: "fatigue", label: "Fatigue" },
];

export default function PitStopsPage(props: PageProps<"/paddock/pit-stops">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PitStops searchParams={props.searchParams} />
    </Suspense>
  );
}

async function PitStops({ searchParams }: { searchParams: PageProps<"/paddock/pit-stops">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const r = await loadPaddock("Pit crews", sp.season);
  if ("page" in r) return r.page;
  const { season, snapshot } = r.ctx;
  const stored = await seasonsWithStops(season.sourceId);
  // Only several seasons of stops make a career; a single save holds one.
  const whole = r.ctx.whole && stored.length > 1;
  const of = whole ? stored : season.id;
  const [{ stops, awards }, stageRows, teams, drivers, ratings] = await Promise.all([
    listSeasonPitStops(of),
    listStageAverages(of),
    listTeamsOfSource(season.sourceId),
    listDriversOfSource(season.sourceId),
    // The game keeps the attributes of the save date only.
    snapshot.asOfDate?.startsWith(String(season.year)) ? listPitCrewAttributes(season.sourceId) : [],
  ]);
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const names = shortNames(drivers);
  const summary = pitStopSummary(stops);
  const races = new Set(stops.map((s) => s.raceId)).size;
  const incidents = summary.reduce((a, x) => a + x.incidents, 0);
  const lanes = summary.flatMap((x) => {
    const t = teamById.get(x.teamId);
    return t && x.medianCleanMs != null ? [{ id: t.id, name: t.name, short: columnName(t.name), color: t.color, own: t.id === snapshot.playerTeamId, median: x.medianCleanMs, best: x.fastestMs, stops: x.clean }] : [];
  });
  const ownAt = lanes.findIndex((l) => l.own);
  const header = (
    <Stage
      title="Pit crews"
      kicker={<>{whole ? `${stored.length} seasons` : season.year}{stops.length > 0 && `, ${stops.length} pit stops in ${races} ${races === 1 ? "race" : "races"}, ${incidents} with an incident`}</>}
      badge={<FixtureBadge kind={season.sourceKind} />}
      color={lanes[0]?.color}
      art={lanes.length > 1 && <PitLight data={{ lanes }} label={`The usual stop of ${lanes.length} crews run at the same time, the fastest first: ${lanes.map((l) => `${l.name} ${fmtSeconds(l.median, 2)}`).join(", ")}.`} />}
      reads={lanes.length > 1 ? "The usual stop of every crew in real time. As the fastest one finishes, the others are still this far away. Median seconds of stops without an incident or wing change." : undefined}
    >
      {lanes.length > 0 && (
        <div className="ops-lit"><StageFigures items={[{ label: `${lanes[0].name}, the fastest usual stop`, value: fmtSeconds(lanes[0].median, 2) }, ...(ownAt > 0 ? [{ label: `${lanes[ownAt].name}, ${ownAt + 1} of ${lanes.length}`, value: fmtSeconds(lanes[ownAt].median, 2) }] : [])]} /></div>
      )}
    </Stage>
  );
  if (!stops.length) {
    return (
      <>
        {header}
        <EmptyState title={`No pit stops stored for ${season.year}`} action={<ButtonLink href="/seasons">Choose another season</ButtonLink>}>
          The game keeps pit stops of the current season only. {SAVE_TIP}
        </EmptyState>
      </>
    );
  }

  const clean = stops.filter((s) => s.incidentDelayMs === 0 && !s.wingChange);
  // The scale ends where the usual stops end, so a few slow ones do not squeeze the rest together.
  const min = Math.floor(Math.min(...clean.map((s) => s.durationMs)) / 100) * 100;
  const max = Math.ceil(quantile(clean.map((s) => s.durationMs), 0.98)! / 100) * 100;
  const halfOf = (ms: number[]): [number, number] | undefined => (ms.length < 4 ? undefined : [quantile(ms, 0.25)!, quantile(ms, 0.75)!]);
  const beyond = clean.filter((s) => s.durationMs > max).length;
  const step = max - min > 1200 ? 500 : max - min > 500 ? 200 : 100;
  const marks = Array.from({ length: Math.floor((max - min) / step) + 1 }, (_, i) => ({ at: min + i * step, label: ((min + i * step) / 1000).toFixed(1) }));
  const fastest = stops.filter((s) => s.durationMs > 0).sort((a, b) => a.durationMs - b.durationMs).slice(0, 10);
  const parts = await listStagesOf(fastest.map((s) => s.id));
  const quick = fastest.map((s): QuickStop => ({
    id: s.id,
    href: `/races/${s.raceId}?tab=stops`,
    ms: s.durationMs,
    driver: names.get(s.driverId) ?? "—",
    team: teamById.get(s.teamId)?.name ?? "—",
    short: columnName(teamById.get(s.teamId)?.name ?? "—"),
    color: teamById.get(s.teamId)?.color ?? null,
    where: `${s.raceName}${s.lap ? `, lap ${s.lap}` : ""}`,
    parts: PIT_STOP_STAGES.flatMap((stage) => parts.filter((x) => x.stopId === s.id && x.stage === stage && x.durationMs > 0).map((x) => ({ name: humanize(stage), ms: x.durationMs }))),
  }));
  const stages = PIT_STOP_STAGES.filter((s) => stageRows.some((x) => x.stage === s && x.stage !== "wing_replacement"));
  const label = (id: number) => ({ v: teamById.get(id)?.name ?? null, color: teamById.get(id)?.color ?? null });
  const rating = (id: number, attribute: string) => ratings.find((x) => x.teamId === id && x.attribute === attribute);
  const shaded = (id: number, attribute: string): StatCell => {
    const v = rating(id, attribute)?.value;
    const all = summary.flatMap((s) => rating(s.teamId, attribute)?.value ?? []);
    return v == null ? null : { v, heat: heatOf(v, Math.min(...all), Math.max(...all)) };
  };
  const award = (id: number) => awards.filter((a) => a.teamId === id);

  return (
    <>
      {header}
      <QuickStops stops={quick} title={whole ? `Fastest of ${stops.length} stops` : `Fastest stop of ${season.year}`} />
      <Panel
        level="primary"
        title="Usual stops"
        chart={{ id: "stops", marks: false }}
        subtitle="Stationary time in seconds, stops without an incident or wing change"
        source={`Each dot is one stop, the band holds the middle half of them, the line is the median. The axis starts at ${(min / 1000).toFixed(1)} s${beyond ? `; ${beyond} slower stops lie beyond its end and are drawn at the edge` : ""}.`}
      >
        <StripRows
          min={min}
          max={max}
          labelWidth="12rem"
          valueWidth="8rem"
          ticks={marks}
          rows={summary.map((s) => ({
            key: s.teamId,
            label: teamById.get(s.teamId)?.name ?? "—",
            color: teamById.get(s.teamId)?.color ?? null,
            href: `/teams/${s.teamId}?tab=car`,
            dot: teamColor(teamById.get(s.teamId)?.color ?? null),
            values: clean.filter((x) => x.teamId === s.teamId).map((x) => x.durationMs),
            half: halfOf(clean.filter((x) => x.teamId === s.teamId).map((x) => x.durationMs)),
            median: s.medianCleanMs,
            text: fmtSeconds(s.medianCleanMs, 2),
            sub: `${s.clean} stops`,
          }))}
        />
      </Panel>
      <div className="mt-6">
        <StatTable
          id="pit-crews"
          title="Crews"
          noun={["crew", "crews"]}
          source="Stationary time is the sum of the stored stages and contains the incident delay. The award is the game's own fastest pit stop award."
          columns={[
            { key: "team", label: "Constructor" },
            { key: "median", label: "Median, s", format: "sec2", better: "low", strong: true, title: "Stops without an incident or wing change" },
            { key: "spread", label: "Spread, s", format: "sec2", better: "low", title: "Middle half of the usual stops: lower is steadier" },
            { key: "fastest", label: "Fastest, s", format: "sec2", better: "low" },
            { key: "mean", label: "Mean of all, s", format: "sec2", better: "low", mute: true, priority: 2 },
            { key: "stops", label: "Stops", format: "int", mute: true, priority: 3 },
            { key: "incidents", label: "Incidents", format: "int", better: "low", priority: 2 },
            { key: "rate", label: "Incident rate", format: "pct", better: "low", priority: 3 },
            { key: "lost", label: "Lost per stop, s", format: "sec2", better: "low", title: "Incident delay spread over all stops" },
            ...(awards.length ? [{ key: "award", label: "Award points", format: "points" as const }, { key: "awardWins", label: "Award wins", format: "int" as const, priority: 3 as const }] : []),
          ]}
          rows={summary.map((s) => ({
            id: s.teamId,
            href: `/teams/${s.teamId}?tab=car`,
            cells: {
              team: label(s.teamId),
              median: s.medianCleanMs,
              spread: s.iqrCleanMs,
              fastest: s.fastestMs,
              mean: s.meanMs,
              stops: s.stops,
              incidents: s.incidents,
              rate: s.incidentRate?.rate ?? null,
              lost: s.lostPerStopMs,
              award: award(s.teamId).reduce((a, x) => a + x.points, 0),
              awardWins: award(s.teamId).filter((a) => a.position === 1).length,
            },
          }))}
        />
      </div>
      {ratings.length > 0 && (
        <div className="mt-6">
          <StatTable
            id="pit-attributes"
            title="Crew attributes"
            subtitle={`Stored by the game on ${fmtDate(snapshot.asOfDate)}, next to what the crew did`}
            noun={["crew", "crews"]}
            source="Stronger shades are higher values within a column, which for fatigue means more tired. Attributes run from 0 to 100, fatigue goes beyond 100. How the game turns them into a stop is not stored."
            columns={[
              { key: "team", label: "Constructor" },
              { key: "median", label: "Median stop, s", format: "sec2", better: "low", strong: true },
              ...ATTRIBUTES.filter((a) => ratings.some((x) => x.attribute === a.key)).map((a, i) => ({ key: a.key, label: a.label, title: a.title, format: "dec1" as const, priority: i > 3 ? (3 as const) : (2 as const) })),
            ]}
            rows={summary.map((s) => ({
              id: s.teamId,
              href: `/teams/${s.teamId}?tab=car`,
              cells: { team: label(s.teamId), median: s.medianCleanMs, ...Object.fromEntries(ATTRIBUTES.map((a): [string, StatCell] => [a.key, shaded(s.teamId, a.key)])) },
            }))}
          />
        </div>
      )}
      <div className="mt-6">
        <StatTable
          id="pit-stages"
          title="Where the time goes"
          subtitle="Mean seconds per stage of the usual stops"
          noun={["crew", "crews"]}
          columns={[{ key: "team", label: "Constructor" }, ...stages.map((s) => ({ key: s, label: humanize(s).split(" ")[0], title: humanize(s), format: "sec3" as const, better: "low" as const }))]}
          rows={summary.map((s) => ({
            id: s.teamId,
            cells: { team: label(s.teamId), ...Object.fromEntries(stages.map((st): [string, StatCell] => [st, stageRows.find((x) => x.teamId === s.teamId && x.stage === st)?.avgMs ?? null])) },
          }))}
        />
      </div>
    </>
  );
}

type QuickStop = { id: number; href: string; ms: number; driver: string; team: string; short: string; color: string | null; where: string; parts: { name: string; ms: number }[] };

/** The fastest stop at full size, cut where one stage ends and the next begins, and the ones after it on the same scale. */
function QuickStops({ stops, title }: { stops: QuickStop[]; title: string }) {
  const [first, ...rest] = stops;
  if (!first?.ms) return null;
  const most = Math.max(...stops.map((s) => s.ms));
  const beam = (s: QuickStop, large = false) => (
    <span className="quick-beam" aria-hidden={!large} style={{ "--long": s.ms / most, "--tone": teamColor(s.color) } as CSSProperties}>
      {(s.parts.length ? s.parts : [{ name: "Whole stop", ms: s.ms }]).map((x) => (
        <span key={x.name} style={{ flexGrow: x.ms }}>
          {large && (
            <>
              <b className="num">{(x.ms / 1000).toFixed(2)}</b> <span>{x.name}</span>
            </>
          )}
        </span>
      ))}
    </span>
  );
  return (
    <section className="quick" aria-labelledby="quick-title">
      <Link href={first.href} data-row className="quick-first">
        <span className="quick-time">
          {(first.ms / 1000).toFixed(2)}
          <small> s</small>
        </span>
        <span className="min-w-0">
          <h2 id="quick-title">{title}</h2>
          <span className="quick-who">{first.driver}</span>
          <span className="quick-where">
            {first.team}, {first.where}
          </span>
        </span>
      </Link>
      {beam(first, true)}
      {rest.length > 0 && (
        <ol className="quick-rest" start={2}>
          {rest.map((s) => (
            <li key={s.id} data-row>
              <Link href={s.href}>
                <span className="quick-next">{(s.ms / 1000).toFixed(2)}</span>
                <span className="quick-name">
                  <b>{s.driver}</b>
                  <span>{s.short}, {s.where}</span>
                </span>
                {beam(s)}
              </Link>
            </li>
          ))}
        </ol>
      )}
      <p className="quick-note">Stationary time in seconds. The light is as long as the stop, on one scale, and is cut where a stage of the work ends.</p>
    </section>
  );
}
