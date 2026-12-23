import Link from "next/link";

export type OutlineItem = { id: string; label: string; tables: number; fields: number; /** Share of the fields that an import reads, 0 to 1. */ read: number };

const shade = (read: number) => (read === 0 ? undefined : `var(--color-heat-${Math.min(5, Math.max(1, Math.ceil(read * 5)))})`);

/** What a save holds, before one is open: every subject as an area as large as its number of fields. */
export function SaveOutline({ items }: { items: OutlineItem[] }) {
  const sum = (k: "tables" | "fields") => items.reduce((n, i) => n + i[k], 0).toLocaleString("en-GB");
  return (
    <section aria-labelledby="outline">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pb-2">
        <h2 id="outline" className="display text-[19px]">
          Inside a save: {sum("tables")} tables, {sum("fields")} fields
        </h2>
        <p className="flex items-center gap-2 text-xs text-fg-3">
          Read by an import: none
          <span aria-hidden className="flex h-2.5 w-24 border border-line-strong">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="flex-1" style={{ background: i ? `var(--color-heat-${i})` : "var(--color-panel)" }} />
            ))}
          </span>
          all
        </p>
      </div>
      <ul className="flex flex-wrap gap-[3px]">
        {items.map((i) => (
          <li key={i.id} className="flex min-h-24 min-w-36 flex-col justify-between bg-panel p-2.5" style={{ flex: `${i.fields} 1 ${Math.round(80 + Math.sqrt(i.fields) * 11)}px`, background: shade(i.read) }}>
            <span className="text-[13px] font-semibold leading-4">{i.label}</span>
            <span className="num text-xs text-fg">
              <b className="display block text-[22px] font-bold leading-6 text-fg">{i.fields}</b>
              {i.tables} {i.tables === 1 ? "table" : "tables"}, {Math.round(i.read * 100)} % read
            </span>
          </li>
        ))}
      </ul>
      <p className="pt-2 text-xs text-fg-3">
        Counted from every field seen so far, in the saves of two careers.{" "}
        <Link href="/data/coverage" className="link">
          Field coverage of your career
        </Link>
      </p>
    </section>
  );
}
