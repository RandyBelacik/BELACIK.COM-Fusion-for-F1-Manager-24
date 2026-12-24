import Link from "next/link";
import type { CSSProperties } from "react";
import { teamColor } from "@/lib/color";
import "./stage-pieces.css";

/** A place in a table on two dates, and what was scored in between. */
export type Slope = { id: number; name: string; href: string; color: string | null; from: number; to: number; gained: number; own?: boolean };

/** The table on two dates, a line of light from the place of the first to that of the second; the broader the line, the more points in between. */
export function Slopes({ list, dates, label }: { list: Slope[]; dates: [string, string]; label: string }) {
  if (list.length < 2) return null;
  const rows = Math.max(...list.map((s) => Math.max(s.from, s.to)));
  const most = Math.max(1, ...list.map((s) => s.gained));
  const y = (place: number) => (place - 0.5) * 10;
  return (
    <section className="slopes" aria-label={label} style={{ "--rows": rows } as CSSProperties}>
      <p aria-hidden><span>{dates[0]}</span><span>{dates[1]}</span></p>
      <div>
        <ol className="slopes-was" aria-hidden>
          {list.toSorted((a, b) => a.from - b.from).map((s) => <li key={s.id} style={{ gridRow: s.from }}><b>{s.from}</b><span>{s.name}</span></li>)}
        </ol>
        <svg aria-hidden viewBox={`0 0 100 ${rows * 10}`} preserveAspectRatio="none">
          {list.map((s) => (
            <path key={s.id} className={s.from === s.to ? undefined : "is-moved"} d={`M0 ${y(s.from)}C45 ${y(s.from)} 55 ${y(s.to)} 100 ${y(s.to)}`} style={{ "--c": teamColor(s.color), strokeWidth: `${2 + (s.gained / most) * 16}px` } as CSSProperties} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <ol className="slopes-now">
          {list.toSorted((a, b) => a.to - b.to).map((s) => (
            <li key={s.id} style={{ gridRow: s.to, "--c": teamColor(s.color) } as CSSProperties} className={s.own ? "is-own" : undefined}>
              <b aria-hidden>{s.to}</b>
              <Link href={s.href}>{s.name}<span className="sr-only">{`: P${s.from} to P${s.to}, ${s.gained} points in between`}</span></Link>
              <span aria-hidden className={s.to < s.from ? "is-up" : s.to > s.from ? "is-down" : undefined}>{s.to === s.from ? "" : s.to < s.from ? `+${s.from - s.to}` : `−${s.to - s.from}`}</span>
              <em aria-hidden>+{s.gained}</em>
            </li>
          ))}
        </ol>
      </div>
      <small>The broader a line, the more points were scored between the two dates.</small>
    </section>
  );
}
