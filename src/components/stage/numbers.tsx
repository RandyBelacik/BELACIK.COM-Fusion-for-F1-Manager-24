import type { ReactNode } from "react";
import "./stage-people.css";

/** The figures of a person or a constructor in its opening, as large as a name. Missing values are left out by the caller. */
export function Numbers({ items }: { items: { label: string; value: ReactNode }[] }) {
  if (!items.length) return null;
  return (
    <dl className="stage-numbers">
      {items.map((m) => (
        <div key={m.label}>
          <dt>{m.label}</dt>
          <dd>{m.value}</dd>
        </div>
      ))}
    </dl>
  );
}
