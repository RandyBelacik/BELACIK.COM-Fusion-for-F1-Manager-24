import clsx from "clsx";
import type { CSSProperties } from "react";
import { teamColor } from "@/lib/color";
import { seasonLoops, type Loop } from "@/lib/core/field";
import type { SeasonOverview } from "@/services/views";

const R = 92;
const HOLE = 7;
const TILT = 0.36;
const n = (x: number) => Math.round(x * 100) / 100;

/** A circle that stands on the ring, seen from above at an angle: a unit circle under a matrix. */
function matrix({ at, size }: Loop) {
  const a = Math.PI * (0.5 + 2 * at);
  const r = R * size;
  // Seen exactly from the side a loop has no width, and SVG would leave it out.
  const side = Math.cos(a);
  const [x, y] = [Math.abs(side) < 0.02 ? 0.02 : side, Math.sin(a) * Math.sin(TILT)];
  return `matrix(${n(r * x)} ${n(r * y)} 0 ${n(-r * Math.cos(TILT))} ${n((HOLE + r) * x)} ${n((HOLE + r) * y)})`;
}

/** The field of a driver, constructor, race or season in the head of its page. `reads` says what a loop is. */
export function FieldFigure({ loops, label, reads }: { loops: Loop[]; label: string; reads: string }) {
  if (!loops.length) return null;
  const colors = [...Map.groupBy([...loops].sort((a, b) => Number(a.strong) - Number(b.strong)), (l) => l.color)];
  return (
    <figure className="core-ring no-print">
      <svg viewBox="-200 -112 400 224" role="img" aria-label={`${label}. ${reads}`}>
        {colors.map(([color, list]) => (
          <g key={color ?? ""} style={{ "--loop": color ? teamColor(color) : "var(--color-fg-3)" } as CSSProperties}>
            {list.map((l) => (
              <circle key={l.key} r="1" transform={matrix(l)} className={clsx(l.strong && "is-strong", l.out && "is-out")}>
                <title>{l.title}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      <figcaption>{reads}</figcaption>
    </figure>
  );
}

export function SeasonRing({ ov, year }: { ov: SeasonOverview; year: number | string }) {
  const loops = seasonLoops(ov.results, ov.raceList.map((r) => r.race.round), (d) => ov.short.get(d) ?? "", (t) => ov.teamsById.get(t)?.color ?? null);
  return <FieldFigure loops={loops} label={`Podiums of ${year}`} reads="Around the ring the rounds of the calendar. Three loops a round: the podium, the winner outermost, in the colour of the constructor." />;
}
