import { StatTable, type StatRow } from "@/components/tables/stat-table";
import { EmptyState } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { PIT_STOP_STAGES } from "@/ingestion/canonical";
import { driverName, fmtGap, humanize } from "@/lib/format";
import type { getRaceResults } from "@/services/data";
import type { getRaceExtended } from "@/services/extended";
import type { RaceRow } from "./race-summary";

type Extended = Awaited<ReturnType<typeof getRaceExtended>>;
type Qualifying = Awaited<ReturnType<typeof getRaceResults>>["qualifying"];

/**
 * Qualifying by stage. The gap in each cell is to the best lap of the same stage, because the track changes
 * between stages; a rule marks each cut.
 */
export function QualifyingTable({ id, title, stages, qualifying, grid, shootout = false }: { id: string; title: string; stages: Extended["stages"]; qualifying: Qualifying; grid: RaceRow[]; shootout?: boolean }) {
  const mine = stages.filter((s) => s.s.shootout === shootout);
  const gridOf = new Map(grid.map((r) => [r.driver.id, r.result.gridPosition]));
  if (!mine.length) {
    if (!qualifying.length || shootout) return <Panel level="primary" title={title}><EmptyState title="No qualifying stored">The game keeps qualifying results of the current season only.</EmptyState></Panel>;
    return (
      <StatTable
        id={`${id}-plain`}
        level="primary"
        title={title}
        noun={["driver", "drivers"]}
        source="Lap of each driver's last stage. The save this was read from has no stage detail; import it again to add it."
        columns={[
          { key: "pos", label: "Pos", format: "pos" },
          { key: "driver", label: "Driver" },
          { key: "team", label: "Constructor", mute: true, priority: 3 },
          { key: "lap", label: "Lap", format: "lap" },
          { key: "grid", label: "Grid", format: "int", mute: true },
        ]}
        rows={qualifying.map(({ q, driver, team }) => ({ id: driver.id, href: `/drivers/${driver.id}`, cells: { driver: { v: driverName(driver), color: team.color }, pos: q.position, team: team.name, lap: q.bestLapMs, grid: gridOf.get(driver.id) ?? null } }))}
      />
    );
  }
  const numbers = [...new Set(mine.map((s) => s.s.stage))].sort();
  const best = new Map(numbers.map((n) => [n, Math.min(...mine.filter((s) => s.s.stage === n && s.s.lapMs).map((s) => s.s.lapMs!))]));
  const size = new Map(numbers.map((n) => [n, mine.filter((s) => s.s.stage === n).length]));
  const drivers = [...new Map(mine.map((s) => [s.driver.id, s])).values()].map(({ driver, team }) => {
    const own = mine.filter((s) => s.driver.id === driver.id);
    const last = own.reduce((a, b) => (b.s.stage > a.s.stage ? b : a)).s;
    return { driver, team, own, last };
  });
  drivers.sort((a, b) => b.last.stage - a.last.stage || a.last.position - b.last.position);
  const word = shootout ? "SQ" : "Q";
  const rows: StatRow[] = drivers.map(({ driver, team, own, last }, i) => ({
    id: driver.id,
    href: `/drivers/${driver.id}`,
    className: drivers[i + 1] && drivers[i + 1].last.stage !== last.stage ? "cut" : undefined,
    cells: {
      driver: { v: driverName(driver), color: team.color },
      pos: i + 1,
      team: team.name,
      ...Object.fromEntries(
        numbers.map((n) => {
          const lap = own.find((s) => s.s.stage === n)?.s.lapMs ?? null;
          const isBest = lap != null && lap === best.get(n);
          return [`s${n}`, lap == null ? { v: null, t: own.some((s) => s.s.stage === n) ? "no time" : "—", tone: "mute" } : { v: lap, sub: isBest ? "best" : fmtGap(lap - best.get(n)!), tone: isBest ? "best" : undefined }];
        }),
      ),
      laps: own.reduce((a, s) => a + (s.s.laps ?? 0), 0) || null,
      grid: gridOf.get(driver.id) ?? null,
    },
  }));
  return (
    <StatTable
      id={id}
      level="primary"
      title={title}
      subtitle={numbers.length > 1 ? numbers.slice(0, -1).map((n) => `${size.get(n + 1)} of ${size.get(n)} went through ${word}${n}`).join(", ") : undefined}
      noun={["driver", "drivers"]}
      actions={[{ label: "Compare", href: "/compare/drivers?ids=", min: 2, max: 4 }]}
      source="Stored lap of every stage. Gaps are to the best lap of the same stage: the track changes between stages, so laps of different stages are not compared."
      columns={[
        { key: "pos", label: "Pos", format: "pos" },
        { key: "driver", label: "Driver" },
        { key: "team", label: "Constructor", mute: true, priority: 3 },
        ...numbers.map((n) => ({ key: `s${n}`, label: `${word}${n}`, format: "lap" as const })),
        { key: "laps", label: "Laps", format: "int", mute: true, priority: 3 },
        ...(shootout ? [] : [{ key: "grid", label: "Grid", format: "int" as const, mute: true, priority: 2 as const, title: "Starting position; differs from qualifying after a penalty" }]),
      ]}
      rows={rows}
    />
  );
}

export function PracticeTable({ practice, rain }: { practice: Extended["practice"]; rain: boolean | null }) {
  const sessions = [...new Set(practice.map((p) => p.p.session))].sort();
  const best = new Map(sessions.map((n) => [n, Math.min(...practice.filter((p) => p.p.session === n && p.p.bestLapMs).map((p) => p.p.bestLapMs!))]));
  const drivers = [...new Map(practice.map((p) => [p.driver.id, p])).values()].map(({ driver, team }) => {
    const own = practice.filter((p) => p.driver.id === driver.id);
    const laps = own.flatMap((p) => (p.p.bestLapMs ? [p.p.bestLapMs] : []));
    return { driver, team, own, best: laps.length ? Math.min(...laps) : null };
  });
  drivers.sort((a, b) => (a.best ?? Infinity) - (b.best ?? Infinity));
  return (
    <StatTable
      id="race-practice"
      level="primary"
      title="Practice"
      subtitle={rain ? "Rain is recorded for practice" : undefined}
      noun={["driver", "drivers"]}
      source="Stored best lap and laps run per session. Fuel load and programme are not in the save, so practice times do not show the true order."
      columns={[
        { key: "driver", label: "Driver" },
        { key: "team", label: "Constructor", mute: true, priority: 3 },
        { key: "best", label: "Best of all", format: "lap", better: "low" },
        ...sessions.flatMap((n) => [
          { key: `p${n}`, label: `FP${n}`, format: "lap" as const, better: "low" as const },
          { key: `l${n}`, label: "Laps", format: "int" as const, mute: true, priority: 3 as const },
        ]),
        { key: "total", label: "All laps", format: "int", mute: true, priority: 2 },
      ]}
      rows={drivers.map(({ driver, team, own, best: b }) => ({
        id: driver.id,
        href: `/drivers/${driver.id}`,
        cells: {
          driver: { v: driverName(driver), color: team.color },
          team: team.name,
          best: b,
          ...Object.fromEntries(
            sessions.flatMap((n) => {
              const p = own.find((x) => x.p.session === n)?.p;
              return [
                [`p${n}`, p?.bestLapMs ? { v: p.bestLapMs, title: `${fmtGap(p.bestLapMs - best.get(n)!)} s to the best of the session` } : null],
                [`l${n}`, p?.laps ?? null],
              ];
            }),
          ),
          total: own.reduce((a, p) => a + (p.p.laps ?? 0), 0) || null,
        },
      }))}
    />
  );
}

export function PitStopTable({ stops, stages, awards }: { stops: Extended["stops"]; stages: Extended["stopStages"]; awards: Extended["awards"] }) {
  const used = PIT_STOP_STAGES.filter((st) => stages.some((s) => s.stage === st && s.durationMs > 0));
  const byStop = new Map<number, Map<string, number>>();
  for (const s of stages) (byStop.get(s.pitStopId) ?? byStop.set(s.pitStopId, new Map()).get(s.pitStopId)!).set(s.stage, s.durationMs);
  const slowest = Math.max(1, ...stops.map((s) => s.s.durationMs));
  const award = new Map(awards.map((a) => [`${a.a.driverId}:${a.a.timeMs}`, a.a]));
  return (
    <StatTable
      id="race-stops"
      level="primary"
      title="Pit stops"
      noun={["stop", "stops"]}
      sort={{ key: "time", dir: "asc" }}
      source="Stored stage times. Stationary time is the sum of the stages and already contains the incident delay. The time of each stage is in the column menu."
      columns={[
        { key: "driver", label: "Driver" },
        { key: "team", label: "Constructor", mute: true, priority: 3 },
        { key: "stop", label: "Stop", format: "int", mute: true },
        { key: "lap", label: "Lap", format: "int", mute: true, firstDir: "asc" },
        { key: "time", label: "Stationary, s", format: "sec2", better: "low" },
        { key: "delay", label: "Incident, s", format: "sec2", priority: 2 },
        { key: "wing", label: "Wing change", priority: 3 },
        { key: "award", label: "Award pts", format: "points", title: "Points of the game's fastest pit stop award", priority: 3 },
        ...used.map((st) => ({ key: st, label: `${humanize(st)}, s`, format: "sec3" as const, better: "low" as const, hidden: true })),
      ]}
      rows={stops.map(({ s, driver, team }) => ({
        id: s.id,
        href: `/drivers/${driver.id}`,
        cells: {
          driver: { v: driverName(driver), color: team.color },
          team: { v: team.name, href: `/teams/${team.id}` },
          stop: s.stop,
          lap: s.lap,
          time: { v: s.durationMs, bar: s.durationMs / slowest },
          delay: s.incidentDelayMs ? { v: s.incidentDelayMs, tone: "neg" } : null,
          wing: (byStop.get(s.id)?.get("wing_replacement") ?? 0) > 0 ? "Yes" : null,
          award: award.get(`${driver.id}:${s.durationMs}`)?.points ?? null,
          ...Object.fromEntries(used.map((st) => [st, byStop.get(s.id)?.get(st) || null])),
        },
      }))}
    />
  );
}
