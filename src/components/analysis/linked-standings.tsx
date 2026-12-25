"use client";

import { FitBox } from "@/components/ui/fit-box";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { MAX_LINES, RoundChart, type RoundMode } from "@/components/charts/round-chart";
import { SERIES_COLORS, seriesCss } from "@/components/charts/palette";
import { Segmented } from "@/components/ui/popover";
import { formText, formTone, type FormResult } from "@/components/layout/profile-hero";
import { EntityLink, PositionCell } from "@/components/ui/misc";
import { MovementCell } from "@/components/ui/movement";
import { resolveSeriesColors } from "@/lib/color";
import type { Stop } from "@/lib/analytics";
import { fmtPoints } from "@/lib/format";

export type LinkedRow = {
  key: number;
  href: string;
  position: number;
  /** Full name in the table, short name on the chart. */
  name: string;
  shortName: string;
  teamName: string | null;
  color: string | null;
  wins: number;
  podiums: number;
  points: number;
  /** Change of position since the previous round. */
  movement?: number | "new";
  /** Cumulative points and championship position after each round. */
  cumulative: number[];
  positions: (number | null)[];
  form?: FormResult[];
  /** Can still finish first; undefined when unknown. */
  alive?: boolean;
  /** The player's own team. */
  own?: boolean;
  note?: string;
};

const MODES: { id: RoundMode; label: string }[] = [
  { id: "gap", label: "Gap to leader" },
  { id: "points", label: "Points" },
  { id: "position", label: "Position" },
];

/**
 * Standings linked to the championship chart. Ticked rows are coloured lines, everyone else is grey; the row under
 * the pointer lights up in the chart. The table is the legend, so the chart needs none.
 */
export function LinkedStandings({ rows, rounds, kind, title, stops }: { rows: LinkedRow[]; /** Season and round of each entry, over several seasons. */ stops?: Stop[]; rounds: number[]; kind: "driver" | "constructor"; /** Heads exported pictures. */ title: string }) {
  const [mode, setMode] = useState<RoundMode>(stops ? "points" : "gap");
  const [selected, setSelected] = useState<number[]>(() => {
    const top = rows.slice(0, 3).map((r) => r.key);
    const own = rows.filter((r) => r.own && !top.includes(r.key)).map((r) => r.key);
    return [...top, ...own].slice(0, MAX_LINES);
  });
  const [hover, setHover] = useState<number | null>(null);
  const leader = rows[0]?.points ?? 0;

  const { series, colorOf } = useMemo(() => {
    const best = rounds.map((_, i) => Math.max(0, ...rows.map((r) => r.cumulative[i] ?? 0)));
    // In the order of choice, so that ticking one more row recolours nobody.
    const picked = selected.flatMap((k) => rows.find((r) => r.key === k) ?? []);
    const { colors } = resolveSeriesColors(
      picked.map((r) => ({ color: r.color, team: kind === "driver" ? (r.teamName ?? r.key) : r.key })),
      SERIES_COLORS,
    );
    const colorOf = new Map(picked.map((r, i) => [r.key, colors[i]]));
    const valuesOf = (r: LinkedRow) =>
      mode === "position" ? r.positions : mode === "points" ? r.cumulative : r.cumulative.map((v, i) => (r.positions[i] == null ? null : Math.round((v - best[i]) * 10) / 10));
    return { series: rows.map((r) => ({ id: `${kind === "driver" ? "driver" : "team"}-${r.key}`, name: r.shortName, color: colorOf.get(r.key), values: valuesOf(r) })), colorOf };
  }, [rows, rounds, selected, mode, kind]);

  const toggle = (key: number) => setSelected((s) => (s.includes(key) ? s.filter((k) => k !== key) : s.length >= MAX_LINES ? s : [...s, key]));
  const height = Math.min(620, Math.max(300, rows.length * 28 - 8));
  const hovered = hover == null ? null : `${kind === "driver" ? "driver" : "team"}-${hover}`;
  const what = stops ? (mode === "position" ? "Order by points of the career after each race" : mode === "gap" ? "Points of the career behind the leader after each race" : "Points of the career after each race") : mode === "position" ? "Championship position after each round" : mode === "gap" ? "Points behind the leader after each round" : "Points after each round";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] xl:grid-cols-2">
      <div className="min-w-0 px-3 pb-3 xl:sticky xl:top-11 xl:self-start">
        {rounds.length ? (
          <RoundChart
            id={`standings-${kind}`}
            title={title}
            subtitle={what}
            ariaLabel={`${what}, ${selected.length} of ${rows.length} ${kind}s highlighted`}
            rounds={rounds}
            series={series}
            stops={stops}
            mode={mode}
            highlight={hovered}
            height={height}
            toolbar={
              <>
                <Segmented label="What the chart shows" value={mode} options={MODES} onChange={setMode} />
                {selected.length > 0 && (
                  <button type="button" className="link text-xs" onClick={() => setSelected([])}>
                    Clear lines
                  </button>
                )}
              </>
            }
          />
        ) : (
          <p className="py-8 text-[0.8125rem] text-fg-3">No completed rounds yet.</p>
        )}
      </div>
      <FitBox data-scroll className="cq relative min-w-0 overflow-x-auto" tabIndex={0} role="region" aria-label={`${kind === "driver" ? "Drivers'" : "Constructors'"} standings`}>
        <table className="table-data">
          <thead>
            <tr>
              <th scope="col" className="w-9 pr-0!">
                <span className="sr-only">Highlight in the chart</span>
              </th>
              <th scope="col" className="r w-9">Pos</th>
              {!stops && (
                <th scope="col" className="r w-9 px-1!" title="Change since the previous round">
                  +/−
                </th>
              )}
              <th scope="col">{kind === "driver" ? "Driver" : "Constructor"}</th>
              {kind === "driver" && <th scope="col" className="p3">Team</th>}
              {kind === "driver" && <th scope="col" className="p2">Last 5</th>}
              <th scope="col" className="r p2">Wins</th>
              <th scope="col" className="r p3" title={kind === "driver" ? "Main races" : "Main races, all drivers of the team"}>
                Podiums
              </th>
              <th scope="col" className="r">Gap</th>
              <th scope="col" className="r">Pts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const on = selected.includes(r.key);
              return (
                <tr key={r.key} onMouseEnter={() => setHover(r.key)} onMouseLeave={() => setHover(null)} className={clsx("row-link", r.alive === false && "text-fg-2")}>
                  <td className="relative w-9 pr-0!" style={{ boxShadow: on ? `inset 3px 0 0 ${seriesCss(colorOf.get(r.key)!, `${kind === "driver" ? "driver" : "team"}-${r.key}`)}` : undefined }}>
                    <label className="absolute inset-0 z-1 grid cursor-pointer place-items-center pl-1">
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={!on && selected.length >= MAX_LINES}
                        onChange={() => toggle(r.key)}
                        onFocus={() => setHover(r.key)}
                        onBlur={() => setHover(null)}
                        title={!on && selected.length >= MAX_LINES ? `${MAX_LINES} lines at most` : undefined}
                        aria-label={`Highlight ${r.name} in the chart`}
                        className="tick"
                      />
                    </label>
                  </td>
                  <td className="r">
                    <PositionCell position={r.position} />
                  </td>
                  {!stops && (
                    <td className="r px-1!">
                      <MovementCell value={r.movement} />
                    </td>
                  )}
                  <td>
                    <EntityLink href={r.href} color={r.color} sub={r.note} className="row-main font-medium">
                      {r.name}
                    </EntityLink>
                  </td>
                  {kind === "driver" && <td className="p3 max-w-36 truncate text-fg-2">{r.teamName ?? "—"}</td>}
                  {kind === "driver" && (
                    <td className="p2">
                      <span className="flex" role="img" aria-label={`Last results: ${(r.form ?? []).map((f) => formText(f)).join(", ") || "none"}`}>
                        {(r.form ?? []).map((f) => (
                          <span key={f.raceId} aria-hidden title={`Round ${f.round}`} className="flex w-[1.375rem] justify-center">
                            <span className={`num text-xs ${formTone(f)}`}>{formText(f)}</span>
                          </span>
                        ))}
                      </span>
                    </td>
                  )}
                  <td className={clsx("r num p2", !r.wins && "text-fg-3")}>{r.wins}</td>
                  <td className={clsx("r num p3", !r.podiums && "text-fg-3")}>{r.podiums}</td>
                  <td className="r num text-fg-3">{r.points === leader ? "—" : `−${fmtPoints(Math.round((leader - r.points) * 10) / 10)}`}</td>
                  <td className="r num font-semibold">{fmtPoints(r.points)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </FitBox>
    </div>
  );
}
