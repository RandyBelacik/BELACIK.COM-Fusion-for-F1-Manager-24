import Link from "next/link";
import type { CSSProperties } from "react";
import { CarSide } from "@/components/car/car-drawing";
import { onDark } from "@/lib/color";
import { fmtPoints } from "@/lib/format";

/** Every constructor with its livery colour on the car, in the order of the table below. The shape is the same for all: a save holds none. */
export function Garage({ teams }: { teams: { id: number; name: string; color: string | null; lineup: string[]; points: number }[] }) {
  return (
    <ol className="garage mb-6" aria-label="Constructors by points">
      {teams.map((t, i) => (
        <li key={t.id}>
          <Link href={`/teams/${t.id}`} className="garage-bay" style={{ "--slab": onDark(t.color) } as CSSProperties}>
            <span className="flex items-baseline justify-between gap-2">
              <span className="display truncate text-[15px] font-bold leading-5">{t.name}</span>
              <span className="num text-xs text-fg-3">{i + 1}</span>
            </span>
            <svg viewBox="10 -200 1140 204" className="car car-side my-1 w-full" style={{ "--car-base": onDark(t.color) } as CSSProperties} aria-hidden>
              <CarSide />
            </svg>
            <span className="flex items-baseline justify-between gap-2 text-xs text-fg-2">
              <span className="truncate">{t.lineup.join(", ")}</span>
              <span className="num shrink-0 font-semibold text-fg">{fmtPoints(t.points)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
