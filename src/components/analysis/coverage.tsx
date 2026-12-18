import { Panel } from "@/components/ui/panel";
import type { SeasonCoverage } from "@/services/extended";

/**
 * Data-quality panel: how many completed rounds of the season hold each kind of data. Green = every
 * round, amber = some, empty = none in this save.
 */
export function CoveragePanel({ coverage, rounds, title = "Data coverage" }: { coverage: SeasonCoverage; rounds: number; title?: string }) {
  const rows = [
    { label: "Race results", n: rounds },
    { label: "Grid positions", n: coverage.grid },
    { label: "Qualifying lap times", n: coverage.qualiLaps },
    { label: "Pit stops", n: coverage.pitStops },
    { label: "Practice sessions", n: coverage.practice },
  ];
  const of = Math.max(coverage.completed, rounds);
  return (
    <Panel title={title} subtitle="Completed rounds holding each kind of data">
      <ul className="space-y-2.5">
        {rows.map((r) => (
          <li key={r.label}>
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-fg-2">{r.label}</span>
              <span className="num font-semibold">
                {r.n}
                <span className="font-normal text-fg-3"> / {of}</span>
              </span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-elevated" aria-hidden>
              <div className="bar-grow h-full rounded-full" style={{ width: `${of ? (r.n / of) * 100 : 0}%`, background: r.n === of ? "#317a45" : r.n ? "#d7790f" : "transparent" }} />
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

