import Link from "next/link";
import type { CSSProperties } from "react";
import { teamColor } from "@/lib/color";
import "./stage-pieces.css";

export type Weekend = { key: string; code: string; name: string; href: string | null; /** Points of the weekend, null before it has been run. */ points: number | null; /** All points up to and with it. */ total: number };

/** The points of every weekend as columns of light, and the sum of them rising behind. */
export function Weekends({ list, color, label }: { list: Weekend[]; color: string | null; label: string }) {
  const run = list.filter((w) => w.points != null);
  if (!run.length) return null;
  const most = Math.max(1, ...run.map((w) => w.points!));
  const sum = Math.max(1, run.at(-1)!.total);
  const n = list.length;
  const line = run.map((w, i) => `${((i + 0.5) / n) * 100} ${100 - (w.total / sum) * 100}`);
  const best = run.findLast((w) => w.points === most);
  return (
    <section className="weekends" aria-label={label} style={{ "--c": teamColor(color), "--count": n } as CSSProperties}>
      <div className="weekends-room">
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="is-ground" d={`M${((0.5 / n) * 100)} 100L${line.join("L")}L${((run.length - 0.5) / n) * 100} 100Z`} />
          <path className="is-line" d={`M${line.join("L")}`} vectorEffect="non-scaling-stroke" />
        </svg>
        <ol>
          {list.map((w) => {
            const says = w.points == null ? `${w.name}, still to come` : `${w.name}: ${w.points} points, ${w.total} in all`;
            const inside = <><span className="sr-only">{says}</span>{w.points != null && <span aria-hidden className="weekends-bar" style={{ "--v": w.points / most } as CSSProperties}><b>{w.points}</b><i /></span>}<small aria-hidden>{w.code}</small></>;
            return <li key={w.key} className={w === best ? "is-best" : w.points ? undefined : "is-none"}>{w.href ? <Link href={w.href} title={says} prefetch={false}>{inside}</Link> : <span title={says}>{inside}</span>}</li>;
          })}
        </ol>
      </div>
      <p>Columns: points of the weekend. Line: the sum of them, up to {run.at(-1)!.total}.</p>
    </section>
  );
}
