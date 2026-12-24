import "@/components/stage/stage-a.css";
import Link from "next/link";
import type { CSSProperties } from "react";
import { SeasonRows, type SeasonRow } from "@/components/race/season-rows";
import { constructorStandings, countThrough, driverStandings, type Tally, type Count } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { fmtPoints } from "@/lib/format";
import type { SeasonSummary } from "@/services/data";
import { latestTeamOf, type SeasonOverview } from "@/services/views";

/** Every season of the career, the newest first. */
export function Eras({ ov, seasons }: { ov: SeasonOverview; seasons: SeasonSummary[] }) {
  const rows = seasons.toReversed().flatMap((s): SeasonRow[] => {
    const own = ov.results.filter((r) => r.seasonId === s.id);
    const [first, second] = driverStandings(own);
    const [car, chaser] = constructorStandings(own);
    if (!first) return [];
    const maker = ov.teamsById.get(car?.key ?? -1);
    const calendar = ov.raceList.filter((r) => r.race.seasonId === s.id);
    return [{
      id: s.id,
      href: `/dashboard?season=${s.id}`,
      year: s.year,
      source: null,
      total: s.totalRaces,
      finished: s.completedRaces >= s.totalRaces,
      leader: { name: ov.driversById.get(first.key)?.lastName ?? "—", color: ov.teamsById.get(latestTeamOf(first.key, own) ?? -1)?.color ?? null, points: first.points, wins: first.wins, second: second ? (ov.short.get(second.key) ?? null) : null, margin: second ? first.points - second.points : null },
      maker: maker ? { name: maker.name, color: maker.color, margin: chaser ? car.points - chaser.points : null } : null,
      wins: own.filter((r) => r.session === "race" && r.finishPosition === 1).flatMap((r) => {
        const i = calendar.findIndex((c) => c.race.id === r.raceId);
        const team = ov.teamsById.get(r.teamId);
        return i < 0 ? [] : [{ round: i + 1, race: calendar[i].race.name, driver: ov.short.get(r.driverId) ?? "—", team: team?.name ?? "—", color: team?.color ?? null }];
      }),
    }];
  });
  return <SeasonRows seasons={rows} />;
}

type Someone = { id: number; name: string; short: string; color: string | null; tally: Tally };
const BOARDS: [Count, string][] = [["titles", "Titles"], ["wins", "Wins"], ["podiums", "Podiums"], ["poles", "Poles"], ["points", "Points"]];
/** Room a name takes beside its point, and that of the first at the end of the line, as shares of the length of the line. */
const roomOf = (p: Someone, k: Count) => 0.03 + (p.short.length + fmtPoints(p.tally.v[k]!).length) * 0.0086;
const FIRST = 0.029;
/**
 * Who has the most of everything in the career: one line for each count, with everyone standing where the count puts them. A count nobody
 * has yet, or that is not known for everyone, has no line.
 */
export function Boards({ people, href }: { people: Someone[]; href: (id: number) => string }) {
  const boards = BOARDS.flatMap(([k, label]) => {
    const raced = people.filter((p) => p.tally.v.starts);
    if (raced.some((p) => p.tally.v[k] == null)) return [];
    const all = raced.filter((p) => p.tally.v[k]! > 0).sort((a, b) => b.tally.v[k]! - a.tally.v[k]!);
    // Level at the top is said, not hidden by the order of the names.
    const level = all.filter((p) => p.tally.v[k] === all[0].tally.v[k]).length;
    return all.length ? [{ k, label, level, first: all[0], rest: all.slice(1, 5) }] : [];
  });
  if (!boards.length) return null;
  return (
    <div className="most">
      {boards.map(({ k, label, level, first, rest }) => {
        const top = first.tally.v[k]!;
        // Names take turns above and below the line and step further out where two would touch. The first keeps the end above it.
        const end: [number, number] = [1 - first.short.length * FIRST, 1];
        const taken: [number, number][][] = [[end], [], [end], []];
        const placed = rest.map((p) => {
          const x = p.tally.v[k]! / top;
          const wide = roomOf(p, k);
          const back = x + wide > 1;
          const [from, to] = back ? [x - wide, x] : [x, x + wide];
          const free = taken.findIndex((l) => l.every(([a, b]) => to < a || from > b));
          const lane = free < 0 ? 3 : free;
          taken[lane].push([from, to]);
          return { p, x, lane, back };
        });
        return (
          <section key={k} aria-label={`Most ${label.toLowerCase()}`} className="most-row" style={{ "--slab": teamColor(first.color) } as CSSProperties}>
            <h3 className="most-what">{label}{level > 1 && <span className="block text-xs font-normal text-fg-3">{level} level</span>}</h3>
            <div className="most-line">
              <Link href={href(first.id)} className="most-first">{first.short}</Link>
              <ol start={2}>
                {placed.map(({ p, x, lane, back }) => (
                  <li key={p.id} data-lane={lane} data-back={back || undefined} style={{ "--x": `${x * 100}%`, "--own": teamColor(p.color) } as CSSProperties}>
                    <Link href={href(p.id)}>{p.short} <b className="num">{fmtPoints(p.tally.v[k]!)}</b></Link>
                  </li>
                ))}
              </ol>
            </div>
            <p className="most-top num">{fmtPoints(top)}</p>
          </section>
        );
      })}
    </div>
  );
}

/** Years and rounds of the points added up, for the axis of the chart. */
export const stopsOf = (ov: SeasonOverview, seasons: SeasonSummary[]) => countThrough(ov.results, new Map(seasons.map((s) => [s.id, s.year]))).stops;
