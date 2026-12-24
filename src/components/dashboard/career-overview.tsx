import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties } from "react";
import { constructorStandings, countThrough, driverStandings, type Tally, type Count } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { fmtPoints } from "@/lib/format";
import type { SeasonSummary } from "@/services/data";
import { latestTeamOf, type SeasonOverview } from "@/services/views";

/** Every season of the career as a plate: who won it, by how much, and the winners of its rounds in the colours of their cars. */
export function Eras({ ov, seasons }: { ov: SeasonOverview; seasons: SeasonSummary[] }) {
  return (
    <ol aria-label="Seasons of the career" className="eras mb-6">
      {seasons.toReversed().map((s) => {
        const own = ov.results.filter((r) => r.seasonId === s.id);
        const [first, second] = driverStandings(own);
        const [car, chaser] = constructorStandings(own);
        if (!first) return null;
        const over = s.completedRaces >= s.totalRaces;
        const who = ov.driversById.get(first.key);
        const team = ov.teamsById.get(latestTeamOf(first.key, own) ?? -1);
        const maker = ov.teamsById.get(car?.key ?? -1);
        const wins = own.filter((r) => r.session === "race" && r.finishPosition === 1);
        const races = ov.raceList.filter((r) => r.race.seasonId === s.id);
        const gap = second ? first.points - second.points : null;
        const teamGap = chaser ? car.points - chaser.points : null;
        return (
          <li key={s.id} style={{ "--slab": teamColor(team?.color ?? null) } as CSSProperties}>
            <Link href={`/dashboard?season=${s.id}`} className="era">
              <span className="flex items-baseline justify-between gap-3">
                <span className="era-year">{s.year}</span>
                <span className={clsx("text-xs", over ? "text-fg-3" : "text-accent")}>{over ? `${s.totalRaces} rounds` : `Round ${s.completedRaces} of ${s.totalRaces}`}</span>
              </span>
              <span className="mt-4 block text-xs text-fg-3">{over ? "Champion" : "Leads"}</span>
              <span className="display block truncate text-[28px] font-extrabold leading-8">{who?.lastName ?? "—"}</span>
              <span className="block truncate text-[13px] text-fg-2">
                <b className="num font-semibold text-fg">{fmtPoints(first.points)}</b> pts, {first.wins} {first.wins === 1 ? "win" : "wins"}
                {gap != null && second && `, ${gap === 0 ? "level with" : `${fmtPoints(gap)} ahead of`} ${ov.short.get(second.key)}`}
              </span>
              <span className="mt-2 flex min-w-0 items-center gap-2 text-[13px] text-fg-2">
                <i aria-hidden className="h-3 w-1.5 shrink-0" style={{ background: teamColor(maker?.color ?? null) }} />
                <span className="truncate">{maker?.name}{teamGap != null && `, ${fmtPoints(teamGap)} ahead`}</span>
              </span>
              <span className="ribbon-cells mt-4 h-6!" role="img" aria-label={`${wins.length} races run`}>
                {races.map(({ race }) => {
                  const w = wins.find((r) => r.raceId === race.id);
                  return <span key={race.id} title={w ? `${race.name}: ${ov.short.get(w.driverId)}` : race.name} className={w ? "is-run" : undefined} style={w ? ({ "--slab": teamColor(ov.teamsById.get(w.teamId)?.color ?? null) } as CSSProperties) : undefined} />;
                })}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

type Someone = { id: number; name: string; short: string; color: string | null; tally: Tally };
const BOARDS: [Count, string][] = [["titles", "Titles"], ["wins", "Wins"], ["podiums", "Podiums"], ["poles", "Poles"], ["points", "Points"]];
/** Who has the most of everything in the career. A count nobody has yet, or that is not known for everyone, has no board. */
export function Boards({ people, href }: { people: Someone[]; href: (id: number) => string }) {
  const boards = BOARDS.flatMap(([k, label]) => {
    const raced = people.filter((p) => p.tally.v.starts);
    if (raced.some((p) => p.tally.v[k] == null)) return [];
    const all = raced.filter((p) => p.tally.v[k]! > 0).sort((a, b) => b.tally.v[k]! - a.tally.v[k]!);
    // Level at the top is said, not hidden by the order of the names.
    const level = all.filter((p) => p.tally.v[k] === all[0].tally.v[k]).length;
    return all.length ? [{ k, label, level, top: all.slice(0, 4) }] : [];
  });
  if (!boards.length) return null;
  return (
    <div className="boards">
      {boards.map(({ k, label, level, top }) => (
        <section key={k} aria-label={`Most ${label.toLowerCase()}`} style={{ "--slab": teamColor(top[0].color) } as CSSProperties}>
          <p className="text-xs text-fg-3">{label}{level > 1 && `, ${level} level`}</p>
          <Link href={href(top[0].id)} className="board-first">
            <span className="display truncate text-[19px] font-bold leading-6">{top[0].short}</span>
            <span className="num display text-[34px] font-extrabold leading-9">{fmtPoints(top[0].tally.v[k]!)}</span>
          </Link>
          <ol start={2}>
            {top.slice(1).map((p) => (
              <li key={p.id} className="flex min-h-6 items-center justify-between gap-2 text-[13px] text-fg-2">
                <Link href={href(p.id)} className="min-h-6 truncate leading-6 hover:text-accent">{p.short}</Link>
                <span className="num">{fmtPoints(p.tally.v[k]!)}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** Years and rounds of the points added up, for the axis of the chart. */
export const stopsOf = (ov: SeasonOverview, seasons: SeasonSummary[]) => countThrough(ov.results, new Map(seasons.map((s) => [s.id, s.year]))).stops;
