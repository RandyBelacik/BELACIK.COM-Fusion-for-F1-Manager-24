import Link from "next/link";
import type { CSSProperties } from "react";
import { teamColor } from "@/lib/color";
import { fmtPercent } from "@/lib/format";
import "./stage-pieces.css";

export type WornCar = { key: string; team: string; car: number; color: string | null; href: string; parts: { name: string; condition: number }[] };
/** Below this a part is lit as worn. It is a line for the eye; the save names no limit. */
const LOW = 0.25;

/** Every fitted part of the field as a cell that empties: what is left of it stands lit, side by side for both cars of a constructor. */
export function Wear({ cars }: { cars: WornCar[] }) {
  const all = cars.flatMap((c) => c.parts.map((p) => ({ ...p, c })));
  if (!all.length) return null;
  const worst = all.reduce((a, b) => (b.condition < a.condition ? b : a));
  const teams = [...Map.groupBy(cars, (c) => c.team).values()];
  const low = all.filter((p) => p.condition < LOW).length;
  return (
    <section className="fitted" aria-label="Condition of every fitted part">
      <Link href={worst.c.href} className="fitted-worst" style={{ "--c": teamColor(worst.c.color) } as CSSProperties}>
        <b>{fmtPercent(worst.condition, 0)}</b>
        <span>left of the {worst.name.toLowerCase()} on {worst.c.team} {worst.c.car}, the most worn part of the field</span>
      </Link>
      <ol style={{ "--n": teams.length } as CSSProperties}>
        {teams.map((own) => (
          <li key={own[0].team} style={{ "--c": teamColor(own[0].color) } as CSSProperties}>
            <Link href={own[0].href} prefetch={false}>
              <span className="fitted-cars">
                {own.map((c) => (
                  <span key={c.key} role="img" aria-label={`${c.team} ${c.car}: ${c.parts.map((p) => `${p.name} ${fmtPercent(p.condition, 0)}`).join(", ")}`}>
                    {c.parts.map((p) => <i key={p.name} title={`${c.team} ${c.car}, ${p.name}: ${fmtPercent(p.condition, 0)}`} data-low={p.condition < LOW || undefined} style={{ "--v": p.condition } as CSSProperties} />)}
                  </span>
                ))}
              </span>
              <small>{own[0].team}</small>
            </Link>
          </li>
        ))}
      </ol>
      <p>One cell for each part, filled as far as it is still good, car 1 and car 2 of each constructor side by side. In red: less than {fmtPercent(LOW, 0)} left, {low} of {all.length}. The order of the cells is that of the columns below.</p>
    </section>
  );
}
