"use client";

import { useMemo } from "react";
import { championshipOn, results } from "@/lib/core/facts";
import { fmtCell, isoDay, type Core } from "@/lib/core/model";
import { onDark, onLight } from "@/lib/color";
import { fmtDate } from "@/lib/format";
import type { Actions } from "./parts";

/**
 * The championship on the day at which the picture stands. Beside the running career it moves race by race. Without
 * `open` it is a picture only: the names lead nowhere, so they are no buttons.
 */
export function Live({ core, at, light, open, point, brief }: Partial<Pick<Actions, "open" | "point">> & { core: Core; /** Day since 1970. */ at: number; light: boolean; brief?: boolean }) {
  const days = useMemo(() => [...new Set(results(core).map((r) => r.day))], [core]);
  // The table changes only on the day of a race.
  const last = days.findLast((d) => d <= at) ?? null;
  const now = useMemo(() => (last == null ? null : championshipOn(core, last)), [core, last]);
  if (!now) return <div className="core-file"><p className="core-kind">{fmtDate(isoDay(Math.floor(at)))}</p><h2 className="core-title">Before the first race</h2></div>;
  const top = now.drivers.slice(0, brief ? 6 : 12);
  const most = Math.max(1, top[0]?.points ?? 1);
  const team = new Map(results(core).filter((r) => r.seasonId === now.season && r.day <= last!).map((r) => [r.driverId, r.teamId]));
  return (
    <div className="core-live">
      <p className="core-kind">{fmtDate(isoDay(Math.floor(at)))}</p>
      <h2 className="core-title">{core.nodes[now.race].n}</h2>
      {now.winner != null && <p className="core-read">Won by {open ? <button type="button" className="font-semibold text-fg hover:text-accent" onClick={() => open(now.winner!)}>{core.nodes[now.winner].n}</button> : <b className="text-fg">{core.nodes[now.winner].n}</b>}, round {now.round}</p>}
      <ol className="core-race" style={{ height: `${top.length * 1.625}rem` }}>
        {[...top].sort((a, b) => a.key - b.key).map((r) => {
          const c = core.nodes[team.get(r.key) ?? -1]?.c;
          const place = top.indexOf(r);
          const row = (
            <>
              <span className="core-place" data-place={r.position}>{r.position}</span>
              <span className="min-w-0 flex-1 truncate">{core.nodes[r.key].n}</span>
              <span className="core-val">{fmtCell(r.points, "points")}</span>
              <span aria-hidden className="core-bar" style={{ width: `${(r.points / most) * 100}%`, background: light ? onLight(c) : onDark(c) }} />
            </>
          );
          return (
            <li key={r.key} style={{ translate: `0 ${place * 1.625}rem` }}>
              {open ? <button type="button" className="core-row" onClick={() => open(r.key)} onPointerEnter={() => point?.(r.key)} onPointerLeave={() => point?.(null)}>{row}</button> : <span className="core-row">{row}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
