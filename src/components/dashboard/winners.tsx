import "@/components/stage/stage-a.css";
import Link from "next/link";
import type { CSSProperties } from "react";
import { WinnersLight, type WinnersData } from "@/components/stage/winners-light";
import { teamColor } from "@/lib/color";
import type { SeasonSummary } from "@/services/data";
import type { SeasonOverview } from "@/services/views";

/** Lines the picture has room for. Whoever won less often shares the last one. */
const LINES = 8;

/** Who won, race by race: one line for each winner, and one light that goes from line to line. */
export function Winners({ ov, seasons }: { ov: SeasonOverview; seasons: SeasonSummary[] }) {
  const won = new Map(ov.results.filter((r) => r.session === "race" && r.finishPosition === 1).map((r) => [r.raceId, r]));
  if (!won.size) return null;
  const all = [...Map.groupBy(won.values(), (r) => r.driverId)].map(([id, l]) => ({ id, wins: l.length, team: l.reduce((a, x) => (x.round > a.round || x.seasonId !== a.seasonId ? x : a)).teamId })).sort((a, b) => b.wins - a.wins);
  const own = all.length > LINES ? all.slice(0, LINES - 1) : all;
  const rest = all.slice(own.length);
  const lanes = own.length + (rest.length ? 1 : 0);
  const line = new Map(own.map((x, i) => [x.id, i]));
  const years = new Map(seasons.map((s) => [s.id, s.year]));
  const ahead = ov.raceList.find((r) => !r.race.completed && years.get(r.race.seasonId) === seasons.at(-1)!.year)?.race.id;
  const several = seasons.length > 1;
  const data: WinnersData = {
    lanes,
    races: ov.raceList.map(({ race }, i, list) => {
      const win = won.get(race.id);
      const name = `${several ? `${years.get(race.seasonId)} ` : ""}${race.name}`;
      return {
        id: race.id, lane: win ? (line.get(win.driverId) ?? lanes - 1) : null, color: win ? (ov.teamsById.get(win.teamId)?.color ?? null) : null,
        opens: race.seasonId !== list[i - 1]?.race.seasonId, next: race.id === ahead,
        says: win ? `${name}: ${ov.short.get(win.driverId) ?? "—"}, ${ov.teamsById.get(win.teamId)?.name ?? "—"}` : race.id === ahead ? `${name}: next` : name,
      };
    }),
  };
  const n = data.races.length;
  const marks = data.races.flatMap((r, i) => (r.opens ? [{ at: i / n, season: ov.raceList[i].race.seasonId }] : []));
  return (
    <section aria-label="Winners, race by race" className="winners" style={{ "--lanes": lanes, "--n": Math.max(6, ...own.map((x) => ov.short.get(x.id)?.length ?? 0)) } as CSSProperties}>
      <div className="winners-way">
        <WinnersLight data={data} label={`Who won each of ${won.size} races: ${own.map((x) => `${ov.short.get(x.id)} ${x.wins}`).join(", ")}${rest.length ? ` and ${rest.length} more` : ""}.`} />
      </div>
      <ol>
        {own.map((x) => (
          <li key={x.id} data-row style={{ "--slab": teamColor(ov.teamsById.get(x.team)?.color ?? null) } as CSSProperties}>
            <Link href={`/drivers/${x.id}`}>{ov.short.get(x.id) ?? "—"}</Link>
            <b>{x.wins}<span className="sr-only"> {x.wins === 1 ? "win" : "wins"}</span></b>
          </li>
        ))}
        {rest.length > 0 && (
          <li>
            <span className="winners-rest">{rest.map((x) => `${ov.short.get(x.id) ?? "—"} ${x.wins}`).join(", ")}</span>
            <b>{rest.reduce((sum, x) => sum + x.wins, 0)}</b>
          </li>
        )}
      </ol>
      <p className="winners-when">
        {several
          ? marks.map((m) => <Link key={m.season} href={`/dashboard?season=${m.season}`} className="num" style={{ left: `${m.at * 100}%` }}>{years.get(m.season)}</Link>)
          : ov.raceList.map(({ race }, i) => <Link key={race.id} href={`/races/${race.id}`} title={race.name} className="num is-round" aria-label={`Round ${race.round}, ${race.name}`} style={{ left: `${(i / n) * 100}%`, width: `${100 / n}%` }}>{race.round}</Link>)}
      </p>
      <p className="winners-reads">One light through the races: it stands in the line of whoever won{ahead ? ", and the pink line is the next one" : ""}.</p>
    </section>
  );
}
