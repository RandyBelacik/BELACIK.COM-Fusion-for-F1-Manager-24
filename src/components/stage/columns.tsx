import type { CSSProperties } from "react";
import "./stage-people.css";

/** One value out of a shared scale, with the same value of everybody else. */
export type Column = { key: string; label: string; value: number; field: number[]; median: number | null; note?: string };

/** Values on one scale as tall columns of light: the figure on top, everybody else as fine lines beside it, their median as a bar across. */
export function Columns({ items, min, max, color, others }: { items: Column[]; min: number; max: number; color: string; /** Who the lines beside a column are, for the text of it. */ others: string }) {
  const at = (v: number) => Math.max(0, Math.min(1, (v - min) / (max - min || 1)));
  return (
    <ol className="columns" style={{ "--c": color, "--count": items.length } as CSSProperties}>
      {items.map((c) => (
        <li key={c.key} style={{ "--v": at(c.value) } as CSSProperties}>
          <span className="sr-only">{`${c.label}: ${c.value}${c.median == null ? "" : `, median of ${others} ${c.median}`}`}</span>
          <span aria-hidden className="column">
            <i />
            {c.field.map((v, i) => <u key={i} style={{ "--v": at(v) } as CSSProperties} />)}
            {c.median != null && <s style={{ "--v": at(c.median) } as CSSProperties} />}
            <b>{c.value}</b>
          </span>
          <span aria-hidden className="column-name">{c.label}{c.note && <small>{c.note}</small>}</span>
        </li>
      ))}
    </ol>
  );
}
