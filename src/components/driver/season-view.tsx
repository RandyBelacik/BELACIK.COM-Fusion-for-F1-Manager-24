import Link from "next/link";
import { FactGrid, GridToFinish, VersusBar, type RoundResult } from "@/components/charts/rows";
import { FieldTable, type FieldMetric } from "@/components/tables/field-table";
import { Panel } from "@/components/ui/panel";
import {
  bandGains,
  bestLapGaps,
  computeDriverStats,
  finishDistribution,
  gridAdjustedGain,
  headToHead,
  median,
  medianGap,
  medianOf,
  poleGaps,
  raceGaps,
  scoringRate,
  sponsorTargets,
  startConversion,
  teammateGaps,
  TEAMMATE_MARGIN_MIN,
  type Conversion,
} from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { fmtMargin, fmtNumber, fmtPercent, fmtSigned } from "@/lib/format";
import type { SeasonOverview } from "@/services/views";

/** One season of one driver: every weekend, the teammate in the same car, and the place in the field. */
export function DriverSeason({ driverId, ov, year, seasonId }: { driverId: number; ov: SeasonOverview; year: number; seasonId: number }) {
  const { results } = ov;
  const mine = results.filter((r) => r.driverId === driverId);
  const color = teamColor(ov.driverTable.find((d) => d.key === driverId)?.team?.color ?? null);
  const cars = Math.max(20, ...results.map((r) => Math.max(r.gridPosition ?? 0, r.finishPosition ?? 0)));
  const rounds = ov.completed.map(({ race }): RoundResult | { round: number; raceId: number; name: string; missing: true } => {
    const r = mine.find((x) => x.raceId === race.id && x.session === "race");
    if (!r) return { round: race.round, raceId: race.id, name: race.name, missing: true };
    const points = mine.filter((x) => x.raceId === race.id).reduce((a, x) => a + x.points, 0);
    return { round: race.round, raceId: race.id, name: race.name, grid: r.gridPosition, finish: r.finishPosition, status: r.status, points };
  });

  return (
    <div className="space-y-14">
      <Panel
        chart={{ id: "grid-to-finish", marks: false }}
        level="primary"
        title={`${year} round by round`}
        actions={
          <span className="flex flex-wrap items-center gap-x-4 text-xs text-fg-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full border-2 border-data" aria-hidden /> Grid
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: color }} aria-hidden /> Finish
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="font-semibold text-neg" aria-hidden>
                ×
              </span>
              Retired
            </span>
          </span>
        }
        source="Stored grid and finishing positions. Below each round: result and points of the weekend, sprint included."
        flush
      >
        <GridToFinish results={rounds} cars={cars} color={color} />
      </Panel>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Field driverId={driverId} ov={ov} />
        <div className="space-y-14">
          <Teammates driverId={driverId} ov={ov} seasonId={seasonId} />
          <Conversions conv={startConversion(driverId, results)} />
        </div>
      </div>
    </div>
  );
}

function Field({ driverId: id, ov }: { driverId: number; ov: SeasonOverview }) {
  const { results, qualifying } = ov;
  // Part-time drivers would distort a ranking, so the field is everyone who started at least half of the rounds.
  const bands = bandGains(results);
  const field = ov.driverTable.filter((d) => d.stats.starts >= ov.completed.length / 2).map((d) => d.key);
  const stats = new Map([...new Set([...field, id])].map((d) => [d, computeDriverStats(d, results, qualifying)]));
  const metric = (key: string, label: string, better: "high" | "low", text: (v: number) => string, of: (d: number) => number | null, note?: string): FieldMetric => ({ key, label, better, text, note, value: of(id), field: field.flatMap((d) => of(d) ?? []) });
  const pct = (v: number) => `${fmtNumber(v, 2)} %`;
  return (
    <FieldTable
      id="driver-field"
      ranked={field.includes(id)}
      metrics={[
        metric("pps", "Race points per start", "high", (v) => fmtNumber(v, 1), (d) => scoringRate(d, results).racePointsPerStart),
        metric("scoring", "Starts in the points", "high", (v) => fmtPercent(v, 0), (d) => scoringRate(d, results).pointsFinishRate),
        metric("finish", "Average finish", "low", (v) => fmtNumber(v, 1), (d) => stats.get(d)!.avgFinish, "classified finishes"),
        metric("grid", "Average grid", "low", (v) => fmtNumber(v, 1), (d) => stats.get(d)!.avgGrid),
        metric("pole", "Gap to pole", "low", pct, (d) => medianGap(poleGaps(d, qualifying)), "median"),
        metric("race", "Race pace to the winner", "low", pct, (d) => medianOf(raceGaps(d, results)), "median per lap"),
        metric("lap", "Best lap to the fastest", "low", pct, (d) => medianOf(bestLapGaps(d, results)), "median"),
        metric("gain", "Places gained for the grid slot", "high", (v) => fmtSigned(v, 1), (d) => gridAdjustedGain(d, results, bands)?.value ?? null, "per race"),
        metric("target", "Sponsor targets met", "high", (v) => fmtPercent(v, 0), (d) => sponsorTargets(d, results)?.rate.rate ?? null, "the game's expectation per race"),
        metric("spread", "Spread of finishes", "low", (v) => `${fmtNumber(v, 1)} places`, (d) => finishDistribution(d, results)?.iqr ?? null, "middle half"),
      ]}
      subtitle="Drivers with at least half of the starts"
      source="Calculated. Race pace is the average lap over the whole race and contains fuel, tyres, stops and safety cars. The car is part of every value."
    />
  );
}

function Teammates({ driverId, ov, seasonId }: { driverId: number; ov: SeasonOverview; seasonId: number }) {
  const { results, qualifying, stages } = ov;
  const mine = results.filter((r) => r.driverId === driverId && r.session === "race");
  const ids = [...new Set(results.filter((r) => r.driverId !== driverId && r.session === "race" && mine.some((m) => m.raceId === r.raceId && m.teamId === r.teamId)).map((r) => r.driverId))];
  if (!ids.length) return null;
  return (
    <Panel title="Same car" source="Races and qualifying as teammates only. A classified finish beats a retirement; a race in which neither finished counts for nobody.">
      <div className="space-y-4">
        {ids.map((mate) => {
          const h = headToHead(driverId, mate, results, qualifying).asTeammates;
          const gaps = teammateGaps(driverId, mate, stages);
          const gap = medianGap(gaps);
          const margin = h.finishMargins.length >= TEAMMATE_MARGIN_MIN ? median(h.finishMargins) : null;
          return (
            <div key={mate}>
              <div className="mb-1 flex items-baseline justify-between text-[0.8125rem]">
                <span>
                  Against{" "}
                  <Link href={`/drivers/${mate}?season=${seasonId}`} className="font-medium hover:text-accent">
                    {ov.short.get(mate)}
                  </Link>
                </span>
                <Link href={`/compare/drivers?ids=${driverId},${mate}&season=${seasonId}`} className="link text-xs">
                  Compare
                </Link>
              </div>
              <VersusBar label="Races" a={h.raceAhead[0]} b={h.raceAhead[1]} note={margin == null ? undefined : fmtMargin(margin, "places")} />
              {h.qualifying > 0 && <VersusBar label="Qualifying" a={h.qualifyingAhead[0]} b={h.qualifyingAhead[1]} note={gap == null ? undefined : fmtMargin(gap, "%")} />}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function Conversions({ conv }: { conv: ReturnType<typeof startConversion> }) {
  const line = (label: string, c: Conversion) => (c.of ? [{ label, value: `${c.hit} of ${c.of}` }] : []);
  const items = [
    ...line("Won from P1", conv.p1ToWin),
    ...line("Podium from the first three", conv.top3ToPodium),
    ...line("Points from the first ten", conv.top10ToPoints),
    ...line("Points from further back", conv.outsideTop10ToPoints),
  ];
  if (!items.length) return null;
  return (
    <Panel title="Grid to result" source="A retirement counts as not converted.">
      <FactGrid cols={1} items={items} />
    </Panel>
  );
}
