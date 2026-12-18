"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { ProgressionChart } from "@/components/charts/progression-chart";
import { SERIES_COLORS } from "@/components/charts/palette";
import { PositionCell, TeamSwatch } from "@/components/ui/misc";
import { MovementCell } from "@/components/ui/movement";
import { resolveSeriesColors } from "@/lib/color";
import { fmtNumber, fmtPoints } from "@/lib/format";

export type LinkedRow = {
  key: number;
  position: number;
  code: string;
  name: string;
  lastName: string;
  teamName: string | null;
  teamColor: string | null;
  teamsCount: number;
  wins: number;
  podiums: number;
  avgFinish: number | null;
  points: number;
  /** Change of position since the previous round (standingsMovement). */
  movement?: number | "new";
  /** Cumulative points after each round. */
  cumulative: number[];
};

const MAX = 10;

/**
 * Drivers' standings linked to the progression chart: ticking a row adds the driver to the chart, the
 * row under the pointer is emphasised in the chart. Selection starts with the top eight.
 */
export function LinkedStandings({ rows, rounds }: { rows: LinkedRow[]; rounds: number[] }) {
  const [selected, setSelected] = useState<number[]>(() => rows.slice(0, 8).map((r) => r.key));
  const [hover, setHover] = useState<number | null>(null);
  const leader = rows[0]?.points ?? 0;

  // Colours are resolved here once, so the line key in the table and the chart always agree.
  const { series, colorOf } = useMemo(() => {
    const picked = rows.filter((r) => selected.includes(r.key));
    const { colors } = resolveSeriesColors(
      picked.map((r) => ({ color: r.teamColor, team: r.teamName ?? r.key })),
      SERIES_COLORS,
    );
    return {
      series: picked.map((r, i) => ({ name: r.lastName, color: colors[i], values: r.cumulative })),
      colorOf: new Map(picked.map((r, i) => [r.key, colors[i]])),
    };
  }, [rows, selected]);
  // The chart runs as tall as the table beside it (about one row per 32 px), within limits.
  const chartHeight = Math.min(720, Math.max(360, rows.length * 32));
  const hoverName = rows.find((r) => r.key === hover && selected.includes(r.key))?.lastName ?? null;

  const toggle = (key: number) =>
    setSelected((s) => (s.includes(key) ? s.filter((k) => k !== key) : s.length >= MAX ? s : [...s, key]));

  return (
    <div className="grid gap-0 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="min-w-0 border-b border-line p-4 xl:sticky xl:top-11 xl:self-start xl:border-b-0">
        <div className="mb-2 flex items-center justify-between text-xs text-fg-3">
          <span>
            Cumulative points, {selected.length} of {rows.length} drivers
          </span>
          <span className="flex gap-3">
            <button type="button" className="link" onClick={() => setSelected(rows.slice(0, 8).map((r) => r.key))}>
              Top 8
            </button>
            <button type="button" className="link" onClick={() => setSelected([])}>
              Clear
            </button>
          </span>
        </div>
        {rounds.length && series.length ? (
          <ProgressionChart ariaLabel="Cumulative points of the selected drivers by round" rounds={rounds} series={series} highlight={hoverName} height={chartHeight} fixedColors />
        ) : (
          <p className="flex items-center justify-center text-[13px] text-fg-3" style={{ height: chartHeight }}>
            {rounds.length ? "Tick drivers in the table to draw them." : "No completed rounds yet."}
          </p>
        )}
        <p className="mt-2 text-xs text-fg-3">Tick a row to add or remove a driver (up to {MAX}); point at a row to pick out its line.</p>
      </div>
      <div className="min-w-0 overflow-x-auto border-line xl:border-l">
        <table className="table-data compact">
          <thead>
            <tr>
              <th className="w-8">
                <span className="sr-only">In chart</span>
              </th>
              <th className="w-16 r">Pos</th>
              <th className="w-10 r" title="Change since the previous round">+/−</th>
              <th>Driver</th>
              <th className="hidden md:table-cell xl:hidden 2xl:table-cell">Team</th>
              <th className="r">Wins</th>
              <th className="r">Podiums</th>
              <th className="r">Avg fin.</th>
              <th className="r">Gap</th>
              <th className="r">Pts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const on = selected.includes(r.key);
              return (
                <tr
                  key={r.key}
                  onMouseEnter={() => setHover(r.key)}
                  onMouseLeave={() => setHover(null)}
                  className={clsx(on && "bg-selected")}
                >
                  <td>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={!on && selected.length >= MAX}
                      onChange={() => toggle(r.key)}
                      onFocus={() => setHover(r.key)}
                      onBlur={() => setHover(null)}
                      aria-label={`Show ${r.name} in the chart`}
                      className="size-3.5 accent-[var(--color-accent)]"
                    />
                  </td>
                  <td className="r">
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: colorOf.get(r.key) ?? "transparent" }} title="Line colour in the chart" />
                      <PositionCell position={r.position} />
                    </span>
                  </td>
                  <td className="r">
                    <MovementCell value={r.movement} />
                  </td>
                  <td>
                    <Link href={`/drivers/${r.key}`} className="flex items-center gap-2 hover:text-accent">
                      {/* A plotted row is keyed by its line colour (next to the position); the team tick shows otherwise. */}
                      {!on && <TeamSwatch color={r.teamColor} />}
                      <span className="font-medium">{r.name}</span>
                      {r.teamsCount > 1 && (
                        <span className="text-[10px] text-fg-3" title="Drove for more than one team this season">
                          ×{r.teamsCount}
                        </span>
                      )}
                    </Link>
                  </td>
                  <td className="hidden text-fg-2 md:table-cell xl:hidden 2xl:table-cell">{r.teamName ?? "—"}</td>
                  <td className="r num">{r.wins}</td>
                  <td className="r num">{r.podiums}</td>
                  <td className="r num text-fg-2">{fmtNumber(r.avgFinish, 1)}</td>
                  <td className="r num text-fg-3">{r.position === 1 ? "—" : `−${fmtPoints(Math.round((leader - r.points) * 10) / 10)}`}</td>
                  <td className="r num font-semibold">{fmtPoints(r.points)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
