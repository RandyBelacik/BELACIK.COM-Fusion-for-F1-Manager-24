import { FitBox } from "@/components/ui/fit-box";
import Link from "next/link";
import clsx from "clsx";
import type { QualifyingFact, ResultFact } from "@/lib/analytics";
import { fmtPoints } from "@/lib/format";
import { TeamSwatch } from "@/components/ui/misc";

type Race = { id: number; round: number; name: string; completed: boolean; hasSprint: boolean };
type Row = { key: number; points: number; name: string; driver: { id: number }; team?: { color: string | null } };

const STATUS_LABEL = { dnf: "Ret", dsq: "DSQ", dns: "DNS" } as const;

/**
 * Season results grid in the style of encyclopaedia season tables: one row per driver (in standing
 * order), one column per round. Cell = main-race result; bold = pole, italic = fastest lap, small
 * number = sprint finish when it scored. Colours follow the outcome, not the team.
 */
export function ResultsMatrix({ rows, races, results, qualifying }: { rows: Row[]; races: Race[]; results: ResultFact[]; qualifying: QualifyingFact[] }) {
  const main = new Map<string, ResultFact>();
  const sprint = new Map<string, ResultFact>();
  for (const r of results) (r.session === "race" ? main : sprint).set(`${r.raceId}:${r.driverId}`, r);
  const poles = new Set(qualifying.filter((q) => q.position === 1).map((q) => `${q.raceId}:${q.driverId}`));

  return (
    <div>
      {/* relative: keeps the visually hidden cell descriptions inside the scroll area. */}
      <FitBox className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Results by round">
        <table className="matrix text-[0.75rem]">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-[2] text-left">
                Driver
              </th>
              {races.map((race) => (
                <th key={race.id} scope="col" title={race.name} className={clsx(!race.completed && "text-fg-3")}>
                  <Link href={`/races/${race.id}`} className="hover:text-accent">
                    {race.round}
                  </Link>
                  {race.hasSprint && <span className="block text-[0.625rem] font-medium text-fg-3">S</span>}
                </th>
              ))}
              <th scope="col" className="text-right">
                Pts
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.key}>
                <th scope="row" className="sticky left-0 z-[1] bg-panel text-left font-medium">
                  <Link href={`/drivers/${row.driver.id}`} className="flex min-h-6 items-center gap-2 hover:text-accent">
                    <span className="num w-5 text-right text-fg-3">{i + 1}</span>
                    <TeamSwatch color={row.team?.color ?? null} />
                    <span className="truncate">{row.name}</span>
                  </Link>
                </th>
                {races.map((race) => {
                  const k = `${race.id}:${row.driver.id}`;
                  const r = main.get(k);
                  const s = sprint.get(k);
                  if (!r)
                    return (
                      <td
                        key={race.id}
                        className={clsx(!race.completed && "bg-bg")}
                        title={race.completed ? `${race.name}: did not take part` : `${race.name}: not run yet`}
                      />
                    );
                  const pole = poles.has(k);
                  const label = r.finishPosition ?? STATUS_LABEL[r.status as keyof typeof STATUS_LABEL] ?? "—";
                  const describe = [
                    race.name,
                    r.finishPosition ? `P${r.finishPosition}` : label === "Ret" ? "retired" : label,
                    pole && "pole",
                    r.fastestLap && "fastest lap",
                    s?.finishPosition && s.points > 0 && `sprint P${s.finishPosition}`,
                  ]
                    .filter(Boolean)
                    .join(", ");
                  return (
                    <td key={race.id} title={describe} className={clsx(cellTone(r), pole && "font-bold", r.fastestLap && "italic")}>
                      <span className="sr-only">{describe}</span>
                      <span aria-hidden>
                        {label}
                        {s?.finishPosition && s.points > 0 ? <sup className="ml-px text-[0.625rem] font-normal not-italic">{s.finishPosition}</sup> : null}
                      </span>
                    </td>
                  );
                })}
                <td className="num text-right font-semibold">{fmtPoints(row.points)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </FitBox>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line px-[var(--inset,0.75rem)] py-2 text-xs text-fg-2" aria-label="Legend">
        <Legend tone="m-p1" label="Winner" />
        <Legend tone="m-p2" label="Second" />
        <Legend tone="m-p3" label="Third" />
        <Legend tone="m-pts" label="Points" />
        <Legend tone="" label="Classified, no points" />
        <Legend tone="m-ret" label="Retired, disqualified or did not start" />
        <li>
          <b>Bold</b> pole position
        </li>
        <li>
          <i>Italic</i> fastest lap
        </li>
        <li>
          Small number: sprint finish in the points (S marks a sprint weekend)
        </li>
      </ul>
    </div>
  );
}

function cellTone(r: ResultFact) {
  if (r.status !== "finished") return "m-ret";
  if (r.finishPosition === 1) return "m-p1";
  if (r.finishPosition === 2) return "m-p2";
  if (r.finishPosition === 3) return "m-p3";
  return r.points > 0 ? "m-pts" : "";
}

function Legend({ tone, label }: { tone: string; label: string }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <span className={clsx("inline-block size-3 rounded-sm border border-line-strong", tone)} aria-hidden />
      {label}
    </li>
  );
}
