import Link from "next/link";
import clsx from "clsx";
import { TeamSwatch } from "@/components/ui/misc";
import { Stat, StatStrip } from "@/components/ui/stat";
import { placesChanged } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { driverName, fmtPoints } from "@/lib/format";
import type { getRaceResults } from "@/services/data";

/** Podium steps and key facts of one race; shared by the overview and the race page. */

type PodiumRow = NonNullable<Awaited<ReturnType<typeof getRaceResults>>>["results"][number];

/** The top three of a race as a short classification: position, team rule, driver, points and grid slot. */
export function Podium({ rows }: { rows: PodiumRow[] }) {
  const byPos = (p: number) => rows.find((r) => r.result.finishPosition === p);
  return (
    <ol className="divide-y divide-line" aria-label="Podium">
      {[1, 2, 3].map((pos) => {
        const row = byPos(pos);
        return (
          <li key={pos} className="flex items-center gap-3 py-2.5">
            <span className={clsx("display num grid size-8 shrink-0 place-items-center rounded-sm text-[20px] font-semibold leading-none text-bg", pos === 1 ? "bg-gold" : pos === 2 ? "bg-silver" : "bg-bronze")}>{pos}</span>
            {row ? (
              <>
                <span aria-hidden className="h-8 w-[3px] shrink-0 rounded-full" style={{ background: teamColor(row.team.color) }} />
                <span className="min-w-0 flex-1">
                  <Link href={`/drivers/${row.driver.id}`} className="block truncate text-sm font-semibold hover:text-accent">
                    {row.driver.lastName}
                  </Link>
                  <span className="block truncate text-xs text-fg-3">{row.team.name}</span>
                </span>
                <span className="text-right">
                  <span className="num block text-[13px] font-medium">{fmtPoints(row.result.points)} pts</span>
                  <span className="num block text-xs text-fg-3">{row.result.gridPosition ? `from P${row.result.gridPosition}` : "\u00a0"}</span>
                </span>
              </>
            ) : (
              <span className="text-fg-3">—</span>
            )}
          </li>
        );
      })}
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
    <dl className="mt-3 divide-y divide-line border-t border-line">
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
    <StatStrip cols={5}>
      {items.map((i) => (
        <Stat key={i.label} label={i.label} value={<span title={i.title}>{i.value}</span>} />
      ))}
    </StatStrip>
  );
}
