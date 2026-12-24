"use client";

import clsx from "clsx";
import { useMemo } from "react";
import { championshipOn, results } from "@/lib/core/facts";
import { fmtCell, isoDay, type Core } from "@/lib/core/model";
import { onDark, onLight } from "@/lib/color";
import { fmtDate } from "@/lib/format";
import { useStored } from "@/lib/use-stored";
import type { Actions } from "./parts";

const KINDS = [["driver", "Drivers"], ["team", "Constructors"]] as const;
type Kind = (typeof KINDS)[number][0];
const parseKind = (raw: unknown, usual: Kind): Kind => (raw === "driver" || raw === "team" ? raw : usual);

/**
 * The championship on the day at which the picture stands, everyone in it. Beside the running career it moves race by race.
 * Without `open` the names lead nowhere, so they are no buttons. `brief`: smaller lines, for a table that lies on the picture.
 */
export function Live({ core, at, light, open, point, brief }: Partial<Pick<Actions, "open" | "point">> & { core: Core; /** Day since 1970. */ at: number; light: boolean; brief?: boolean }) {
  const [kind, setKind] = useStored<Kind>("core:live", "driver", parseKind);
  const days = useMemo(() => [...new Set(results(core).map((r) => r.day))], [core]);
  // The table changes only on the day of a race.
  const last = days.findLast((d) => d <= at) ?? null;
  const now = useMemo(() => (last == null ? null : championshipOn(core, last)), [core, last]);
  if (!now) return <div className="core-file"><p className="core-kind">{fmtDate(isoDay(Math.floor(at)))}</p><h2 className="core-title">Before the first race</h2></div>;
  const list = kind === "driver" ? now.drivers : now.teams;
  const most = Math.max(1, list[0]?.points ?? 1);
  const season = results(core).filter((r) => r.seasonId === now.season && r.day <= last!);
  const team = new Map(season.map((r) => [r.driverId, r.teamId]));
  const scored = Map.groupBy(season.filter((r) => r.raceId === now.race && r.points > 0), (r) => (kind === "driver" ? r.driverId : r.teamId));
  return (
    <div className={clsx("core-live", brief && "is-brief")}>
      <p className="core-kind">{fmtDate(isoDay(Math.floor(at)))}</p>
      <h2 className="core-title">{core.nodes[now.race].n}</h2>
      {now.winner != null && <p className="core-read">Won by {open ? <button type="button" className="font-semibold text-fg hover:text-accent" onClick={() => open(now.winner!)}>{core.nodes[now.winner].n}</button> : <b className="text-fg">{core.nodes[now.winner].n}</b>}</p>}
      <div className="core-choice mt-2" role="group" aria-label="Championship">{KINDS.map(([v, l]) => <button key={v} type="button" aria-pressed={v === kind} onClick={() => setKind(v)}>{l}</button>)}</div>
      <ol key={kind} className="core-race" style={{ height: `calc(${list.length} * var(--line))` }}>
        {[...list].sort((a, b) => a.key - b.key).map((r) => {
          const c = core.nodes[kind === "team" ? r.key : (team.get(r.key) ?? -1)]?.c;
          const won = scored.get(r.key)?.reduce((a, q) => a + q.points, 0);
          const row = (
            <>
              <span className="core-place" data-place={r.position}>{r.position}</span>
              <span className="min-w-0 flex-1 truncate">{core.nodes[r.key].n}</span>
              {won != null && <span className="core-gain" title="Points on this weekend">+{fmtCell(won, "points")}</span>}
              <span className="core-val">{fmtCell(r.points, "points")}</span>
              <span aria-hidden className="core-bar" style={{ width: `${(r.points / most) * 100}%`, background: light ? onLight(c) : onDark(c) }} />
            </>
          );
          return (
            <li key={r.key} style={{ translate: `0 calc(${list.indexOf(r)} * var(--line))` }}>
              {open ? <button type="button" className="core-row" onClick={() => open(r.key)} onPointerEnter={() => point?.(r.key)} onPointerLeave={() => point?.(null)}>{row}</button> : <span className="core-row">{row}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
