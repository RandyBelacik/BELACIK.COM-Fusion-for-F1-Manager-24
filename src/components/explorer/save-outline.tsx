import Link from "next/link";

export type OutlineItem = { id: string; label: string; tables: number; fields: number; /** Share of the fields that an import reads, 0 to 1. */ read: number };

/** What a save holds, before one is open: every subject with its number of fields, and how much of it an import reads. */
export function SaveOutline({ items }: { items: OutlineItem[] }) {
  const sum = (k: "tables" | "fields") => items.reduce((n, i) => n + i[k], 0).toLocaleString("en-GB");
  return (
    <section aria-labelledby="outline" className="leaf">
      <h2 id="outline" className="leaf-title">Inside a save<small>{sum("tables")} tables, {sum("fields")} fields. The lit part of a line is what an import reads.</small></h2>
      <ul className="outline-list">
        {items.map((i) => (
          <li key={i.id}>
            <i aria-hidden style={{ width: `${i.read * 100}%` }} />
            <span>{i.label}</span>
            <b>{i.fields}</b>
            <small>{i.tables} {i.tables === 1 ? "table" : "tables"}, {Math.round(i.read * 100)}% read</small>
          </li>
        ))}
      </ul>
      <p className="pt-6 text-xs text-fg-3">
        Counted from every field seen so far, in the saves of two careers.{" "}
        <Link href="/data/coverage" className="link">
          Field coverage of your career
        </Link>
      </p>
    </section>
  );
}
