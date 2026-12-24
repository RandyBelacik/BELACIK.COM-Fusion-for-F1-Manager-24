import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties } from "react";
import { teamColor } from "@/lib/color";
import "./stage-people.css";

/** One car in one race: how high it finished (1: won, 0: last, null: not classified), and from where it started. */
export type SkyBar = { place: number | null; q: number | null; color: string | null; /** The place on the grid, on the same scale. */ from?: number | null };
export type SkyRace = { id: number; says: string; short?: string; up: SkyBar | null; down?: SkyBar | null };
export type SkyRow = { key: number; title: string; href?: string; /** Left out: the place is not stated here. */ place?: number | null; champion?: boolean; facts: { label: string; value: string }[]; races: SkyRace[] };

const Bar = ({ bar, under, large }: { bar: SkyBar | null; under?: boolean; large?: boolean }) =>
  bar && (
    <span className={clsx("sky-bar", under && "is-under", bar.q == null ? "is-out" : bar.place === 1 ? "is-win" : bar.place! <= 3 && "is-podium")} style={{ "--c": teamColor(bar.color), "--q": bar.q ?? 0 } as CSSProperties}>
      <i />
      {large && bar.from != null && <u style={{ "--q": bar.from } as CSSProperties} />}
      <b>{bar.place ?? "×"}</b>
    </span>
  );

/**
 * Seasons as skylines: a light for every race, as high as the finish was good, each a link to its race. With two cars the better placed one
 * stands on the line and the other one hangs under it. `large` is for a single season: places and names of the races stand at the lights.
 */
export function Skyline({ rows, large, label }: { rows: SkyRow[]; large?: boolean; label: string }) {
  if (!rows.some((r) => r.races.length)) return null;
  const most = Math.max(...rows.map((r) => r.races.length));
  return (
    <section className={clsx("sky", large && "is-large")} aria-label={label} style={{ "--most": most } as CSSProperties}>
      {rows.map((r) => (
        <div key={r.key} className={clsx("sky-row", r.champion && "is-champion", r.races.some((x) => x.down) && "is-double")}>
          <h2 className="sky-year">{r.href ? <Link href={r.href}>{r.title}</Link> : r.title}</h2>
          <ol className="sky-bars">
            {r.races.map((x) => (
              <li key={x.id}>
                <Link href={`/races/${x.id}`} title={x.says} prefetch={false}>
                  <span className="sr-only">{x.says}</span>
                  <span aria-hidden className="sky-pair"><Bar bar={x.up} large={large} /><Bar bar={x.down ?? null} under large={large} /></span>
                  {large && x.short && <small aria-hidden>{x.short}</small>}
                </Link>
              </li>
            ))}
          </ol>
          <dl className="sky-facts">
            {r.place !== undefined && <div className="sky-place"><dt>{r.champion ? "Champion" : "Championship"}</dt><dd>{r.place ? `P${r.place}` : "—"}</dd></div>}
            {r.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
          </dl>
        </div>
      ))}
    </section>
  );
}
