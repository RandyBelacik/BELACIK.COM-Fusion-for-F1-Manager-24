import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense, type CSSProperties } from "react";
import { Welcome } from "@/components/layout/welcome";
import { PageSkeleton } from "@/components/ui/misc";
import { ELO_MIN, ELO_START, eloOrder, eloRatings } from "@/lib/analytics/patterns";
import { driverName } from "@/lib/format";
import { getDriversByIds, getRacesByIds, getTeamsByIds, loadFacts, resolveSeason, type SeasonSummary } from "@/services/data";
import { latestTeamOf, shortNames } from "@/services/views";
import { PatternsView } from "./patterns-view";
import { RatingChart } from "./rating-chart";
import type { RatingData } from "@/lib/rating";
import "@/components/stage/stage.css";
import "./patterns.css";

export const metadata: Metadata = { title: "Patterns and records" };

export default function PatternsPage(props: PageProps<"/patterns">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Patterns searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Patterns({ searchParams }: { searchParams: PageProps<"/patterns">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season, whole, view, run } = await resolveSeason(sp.season, "/patterns");
  if (!season) return <Welcome />;
  const rating = await ratingOf(season, whole, run);
  return (
    <>
      <header className={rating ? "stage pr-top" : "stage is-bare"} style={{ "--slab": "var(--color-accent)", "--n": 8, "--words": 20 } as CSSProperties}>
        <div className="pr-head">
          <div>
            <p className="stage-kicker">{whole ? `${run[0].year} to ${run.at(-1)!.year}` : `Season ${season.year}`}{rating && <span>{rating.races.length} {rating.races.length === 1 ? "race" : "races"}</span>}</p>
            <h1 className="stage-title"><span>Patterns and records</span></h1>
          </div>
          <p>What the results show when they are read together, and who holds which record.{rating && <> The lines are the Elo rating after every race, a model of Fusion that compares teammates: everyone starts at {ELO_START.toLocaleString("en-GB")}, higher is stronger.</>}</p>
        </div>
        {rating && <RatingChart key={whole ? "all" : season.id} data={rating} view={view} />}
      </header>
      <PatternsView key={whole ? "all" : season.id} career={season.sourceId} year={whole ? undefined : String(season.year)} show={typeof sp.show === "string" ? sp.show.slice(0, 300) : undefined} />
    </>
  );
}

/** The course of the rating in the window of the same name, for the opening: over the career, or over the races of one season. */
async function ratingOf(season: SeasonSummary, whole: boolean, run: SeasonSummary[]): Promise<RatingData | null> {
  const { results } = await loadFacts({ sourceId: season.sourceId });
  const elo = eloRatings(results, "mates");
  const steps = elo.steps.flatMap((s, i) => (whole || s.seasonId === season.id ? [i] : []));
  const ranked = eloOrder(elo).map(([d]) => d).filter((d) => steps.some((i) => elo.steps[i].after.has(d)));
  if (ranked.length < 2 || steps.length < 2 || elo.steps.length < ELO_MIN) return null;
  const rows = await getDriversByIds(ranked);
  const short = shortNames(rows);
  const teams = new Map(ranked.map((d) => [d, latestTeamOf(d, results)]));
  const colors = new Map((await getTeamsByIds([...new Set([...teams.values()].filter((t) => t != null))])).map((t) => [t.id, t.color]));
  const yearOf = new Map(run.map((r) => [r.id, r.year]));
  const races = new Map((await getRacesByIds(steps.map((i) => elo.steps[i].raceId))).map((r) => [r.id, r.name]));
  return {
    zero: ELO_START,
    races: steps.map((i) => `${yearOf.get(elo.steps[i].seasonId) ?? ""} ${races.get(elo.steps[i].raceId) ?? "Race"}`.trim()),
    years: steps.flatMap((i, n) => (!n || elo.steps[i].seasonId !== elo.steps[steps[n - 1]].seasonId ? [{ at: n, year: yearOf.get(elo.steps[i].seasonId) ?? 0 }] : [])),
    lines: ranked.flatMap((id) => {
      const d = rows.find((x) => x.id === id);
      const from = steps.findIndex((i) => elo.steps[i].after.has(id));
      if (!d || from < 0) return [];
      // A rating rests while the driver was not compared.
      let now = ELO_START;
      for (let i = 0; i < steps[from]; i++) now = elo.steps[i].after.get(id) ?? now;
      const v = [now, ...steps.slice(from).map((i) => (now = elo.steps[i].after.get(id) ?? now))].map((x) => +x.toFixed(1));
      return [{ id, name: driverName(d), short: short.get(id)!, color: colors.get(teams.get(id) ?? -1) ?? null, from, v }];
    }),
  };
}
