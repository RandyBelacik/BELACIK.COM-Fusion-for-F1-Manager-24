import Link from "next/link";
import clsx from "clsx";
import { TeamSwatch } from "@/components/ui/misc";
import { placesChanged } from "@/lib/analytics";
import { onLight } from "@/lib/color";
import { driverCode, driverName, fmtPoints } from "@/lib/format";
import type { getRaceResults } from "@/services/data";

/** Podium steps and key facts of one race; shared by the overview and the race page. */

type PodiumRow = NonNullable<Awaited<ReturnType<typeof getRaceResults>>>["results"][number];

export function Podium({ rows }: { rows: PodiumRow[] }) {
  const byPos = (p: number) => rows.find((r) => r.result.finishPosition === p);
  const steps = [
    { pos: 1, row: byPos(1), h: "h-24", tint: "m-p1" },
    { pos: 2, row: byPos(2), h: "h-16", tint: "m-p2" },
    { pos: 3, row: byPos(3), h: "h-12", tint: "m-p3" },
  ];
  return (
    <ol className="grid grid-cols-3 items-end gap-2 pt-2" aria-label="Podium">
      {steps.map(({ pos, row, h, tint }) => (
        <li key={pos} className="flex min-w-0 flex-col items-center text-center" style={{ order: pos === 1 ? 2 : pos === 2 ? 1 : 3 }}>
          {row ? (
            <>
              <span className="font-mono text-[11px] text-fg-3">{driverCode(row.driver)}</span>
              <Link href={`/drivers/${row.driver.id}`} className="mt-0.5 block max-w-full truncate text-sm font-bold hover:text-accent">
                {row.driver.lastName}
              </Link>
              <span className="block max-w-full truncate text-[11px] text-fg-3">{row.team.name}</span>
              <span className="num mt-1 text-xs text-fg-2">
                {fmtPoints(row.result.points)} pts{row.result.gridPosition ? `, from P${row.result.gridPosition}` : ""}
              </span>
            </>
          ) : (
            <span className="text-fg-3">—</span>
          )}
          <div
            className={clsx("mt-2 flex w-full items-start justify-center rounded-t-md border-t-4 pt-1.5", h, tint)}
            style={{ borderTopColor: onLight(row?.team.color ?? null) }}
          >
            <span className="num text-lg font-extrabold text-fg/80">{pos}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function RaceFacts({ results }: { results: Awaited<ReturnType<typeof getRaceResults>> | undefined }) {
  if (!results) return null;
  const main = results.results.filter((r) => r.result.session === "race");
  const pole = results.qualifying.find((q) => q.q.position === 1);
  const fastest = main.find((r) => r.result.fastestLap);
  const gainer = main
    .filter((r) => r.result.finishPosition != null && r.result.gridPosition != null)
    .map((r) => ({ ...r, gain: r.result.gridPosition! - r.result.finishPosition! }))
    .sort((a, b) => b.gain - a.gain)[0];
  const facts = [
    { label: "Pole position", who: pole && { driver: pole.driver, team: pole.team }, note: undefined },
    { label: "Fastest lap", who: fastest && { driver: fastest.driver, team: fastest.team }, note: undefined },
    {
      label: "Most places gained",
      who: gainer && gainer.gain > 0 ? { driver: gainer.driver, team: gainer.team } : undefined,
      note: gainer && gainer.gain > 0 ? `+${gainer.gain}, P${gainer.result.gridPosition} to P${gainer.result.finishPosition}` : undefined,
    },
  ];
  return (
    <dl className="mt-5 divide-y divide-line border-t border-line">
      {facts.map((f) => (
        <div key={f.label} className="flex items-center justify-between gap-3 py-2 text-[13px]">
          <dt className="text-fg-3">{f.label}</dt>
          <dd className="flex min-w-0 items-center gap-2 text-right">
            {f.who ? (
              <>
                <TeamSwatch color={f.who.team.color} />
                <Link href={`/drivers/${f.who.driver.id}`} className="truncate font-medium hover:text-accent">
                  {driverName(f.who.driver)}
                </Link>
                {f.note && <span className="num shrink-0 text-xs text-fg-3">{f.note}</span>}
              </>
            ) : (
              <span className="text-fg-3">—</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Headline numbers of one main race. Missing data stays "—". */
export function RaceNumbers({ rows }: { rows: PodiumRow[] }) {
  const main = rows.filter((r) => r.result.session === "race");
  const classified = main.filter((r) => r.result.finishPosition != null).length;
  const retired = main.filter((r) => ["dnf", "dsq", "dns"].includes(r.result.status)).length;
  const winner = main.find((r) => r.result.finishPosition === 1);
  const laps = winner?.result.lapsCompleted ?? null;
  const moved = placesChanged(main.map((r) => r.result));
  const items = [
    { label: "Classified", value: main.length ? `${classified}/${main.length}` : "—" },
    { label: "Retirements", value: main.length ? String(retired) : "—" },
    { label: "Race laps", value: laps != null ? String(laps) : "—" },
    { label: "Winner started", value: winner?.result.gridPosition != null ? `P${winner.result.gridPosition}` : "—" },
    { label: "Places changed", value: moved != null ? String(moved) : "—", title: "Sum of |grid − finish| over classified finishers" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-5 lg:grid-cols-1">
      {items.map((i) => (
        <div key={i.label} className="flex items-baseline justify-between gap-3 bg-panel px-3.5 py-2.5 sm:block lg:flex" title={i.title}>
          <dt className="text-xs text-fg-3">{i.label}</dt>
          <dd className="num text-lg font-bold tracking-[-0.02em]">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
