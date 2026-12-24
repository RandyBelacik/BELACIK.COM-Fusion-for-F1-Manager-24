import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Welcome } from "@/components/layout/welcome";
import { Stage } from "@/components/stage/stage";
import { StrandLight, type StrandData } from "@/components/stage/strand-light";
import { PageSkeleton } from "@/components/ui/misc";
import { ELO_MIN, ELO_START, eloOrder, eloRatings } from "@/lib/analytics/patterns";
import { driverName } from "@/lib/format";
import { getDriversByIds, getTeamsByIds, loadFacts, resolveSeason, type SeasonSummary } from "@/services/data";
import { latestTeamOf, shortNames } from "@/services/views";
import { PatternsView } from "./patterns-view";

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
  const strands = await strandsOf(season, whole, run);
  const first = strands?.strands[0];
  return (
    <>
      <Stage
        title="Patterns and records"
        size="Patterns records"
        kicker={<>{whole ? `${run[0].year} to ${run.at(-1)!.year}` : `Season ${season.year}`}{strands && <span>{strands.span} {strands.span === 1 ? "race" : "races"}</span>}</>}
        color={first?.color}
        tall
        art={strands && first && <StrandLight data={strands} view={view} label={`Elo rating of ${strands.strands.length} drivers after every race, a model of Fusion. The strongest: ${strands.strands.slice(0, 5).map((s) => `${s.name} ${Math.round(s.v.at(-1)!)}`).join(", ")}.`} />}
        reads={strands ? `Elo rating after every race, a model of Fusion that compares teammates. ${whole ? `Everyone starts at ${ELO_START}` : `The line of dashes is ${ELO_START}, where everyone started`}; above it is stronger. The five strongest burn.` : undefined}
        description="What the results show when they are read together, and who holds which record."
      />
      <PatternsView key={whole ? "all" : season.id} career={season.sourceId} year={whole ? undefined : String(season.year)} show={typeof sp.show === "string" ? sp.show.slice(0, 300) : undefined} />
    </>
  );
}

/** The course of the rating in the window of the same name, for the picture: over the career, or over the races of one season. */
async function strandsOf(season: SeasonSummary, whole: boolean, run: SeasonSummary[]): Promise<StrandData | null> {
  const { results } = await loadFacts({ sourceId: season.sourceId });
  const elo = eloRatings(results, "mates");
  const steps = elo.steps.flatMap((s, i) => (whole || s.seasonId === season.id ? [i] : []));
  const ranked = eloOrder(elo).map(([d]) => d).filter((d) => steps.some((i) => elo.steps[i].after.has(d)));
  if (ranked.length < 2 || steps.length < 2 || elo.steps.length < ELO_MIN) return null;
  const rows = await getDriversByIds(ranked);
  const short = shortNames(rows);
  const teams = new Map(ranked.map((d) => [d, latestTeamOf(d, results)]));
  const colors = new Map((await getTeamsByIds([...new Set([...teams.values()].filter((t) => t != null))])).map((t) => [t.id, t.color]));
  const years = steps.flatMap((i, n) => (n && elo.steps[i].seasonId !== elo.steps[steps[n - 1]].seasonId ? [{ at: n, year: run.find((s) => s.id === elo.steps[i].seasonId)?.year ?? 0 }] : []));
  return {
    span: steps.length, zero: ELO_START, years,
    strands: ranked.flatMap((id) => {
      const d = rows.find((x) => x.id === id);
      const from = steps.findIndex((i) => elo.steps[i].after.has(id));
      if (!d || from < 0) return [];
      // A rating rests while the driver was not compared.
      let now = ELO_START;
      for (let i = 0; i < steps[from]; i++) now = elo.steps[i].after.get(id) ?? now;
      const v = [now, ...steps.slice(from).map((i) => (now = elo.steps[i].after.get(id) ?? now))].map((x) => +x.toFixed(1));
      return [{ id, name: driverName(d), short: short.get(id)!, color: colors.get(teams.get(id) ?? -1) ?? null, from: from + 1, v }];
    }),
  };
}
