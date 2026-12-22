import clsx from "clsx";
import Link from "next/link";

export type TabItem = { id: string; label: string; count?: number };

/** The chosen tab id, or the first one when the address names none or an unknown one. */
export function pickTab<T extends TabItem>(items: T[], requested: string | string[] | undefined): T["id"] {
  const id = Array.isArray(requested) ? requested[0] : requested;
  return items.find((t) => t.id === id)?.id ?? items[0].id;
}

/** Views of one entity. Each tab is a link, so a view can be shared, opened in a new tab and reached with Back. */
export function Tabs({ items, current, href, label }: { items: TabItem[]; current: string; href: (id: string) => string; label: string }) {
  return (
    <nav aria-label={label} className="no-print -mx-1 flex gap-1 overflow-x-auto border-b border-line">
      {items.map((t) => {
        const on = t.id === current;
        return (
          <Link
            key={t.id}
            href={href(t.id)}
            scroll={false}
            aria-current={on ? "page" : undefined}
            className={clsx("-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-[13px]", on ? "border-accent font-medium text-fg" : "border-transparent text-fg-2 hover:border-line-strong hover:text-fg")}
          >
            {t.label}
            {t.count != null && <span className="num ml-1.5 text-xs text-fg-3">{t.count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
