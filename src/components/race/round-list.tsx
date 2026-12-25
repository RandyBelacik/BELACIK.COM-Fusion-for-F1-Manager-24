import "@/components/stage/stage-a.css";
import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Badge } from "@/components/ui/badge";
import { teamColor } from "@/lib/color";
import { RING } from "@/lib/tracks";

export type Round = {
  id: number;
  round: number;
  name: string;
  circuit: string | null;
  /** Outline of the circuit in a square of 200. Null: nobody has it. */
  path: string | null;
  date: string | null;
  sprint: boolean;
  state: "run" | "next" | "coming";
  winner: { name: string; team: string | null; color: string | null } | null;
  /** How it was won: from where, and by how much. */
  how: string | null;
};

/** The rounds of a season as a list to read: the circuit, the race, and who won it. */
export function RoundList({ rounds }: { rounds: Round[] }) {
  return (
    <ol aria-label="Rounds of the season" className="stops">
      {rounds.map((r) => (
        <li key={r.id}>
          <Link href={`/races/${r.id}`} className={clsx("stop", `is-${r.state}`)} style={{ "--slab": r.state === "run" ? teamColor(r.winner?.color) : r.state === "next" ? "var(--color-accent)" : "var(--color-control)" } as CSSProperties}>
            <span className="num text-[0.8125rem] text-fg-3">{r.round}</span>
            <svg aria-hidden viewBox="-14 -14 228 228" className={clsx(!r.path && "is-ring")}><path d={r.path ?? RING} className="stop-glow" /><path d={r.path ?? RING} /></svg>
            <span className="min-w-0">
              <span className="stop-name">{r.name.replace(/ Grand Prix$/, "")}{/ Grand Prix$/.test(r.name) && <span className="max-sm:hidden"> Grand Prix</span>}</span>
              <span className="block truncate text-xs text-fg-3">
                {r.date}{r.circuit && <span className={clsx(r.date && "max-sm:hidden")}>{r.date && ", "}{r.circuit}</span>}
                {r.sprint && <Badge className="ml-2">Sprint</Badge>}
              </span>
            </span>
            <span className="stop-won">
              {r.winner ? <b title={r.winner.team ?? undefined}>{r.winner.name}</b> : r.state === "next" ? <b>Next</b> : r.state === "run" ? <b>—</b> : null}
              {r.how && <span className="num block text-xs text-fg-3 max-sm:hidden">{r.how}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
