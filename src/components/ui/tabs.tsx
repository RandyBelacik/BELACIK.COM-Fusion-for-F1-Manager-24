import clsx from "clsx";
import Link from "next/link";
import { ViewTransition } from "react";

export type TabItem = { id: string; label: string; count?: number; /** Leads to the time before the career, and is hidden with it. */ past?: boolean; title?: string };

/** The chosen tab id, or the first one when the address names none or an unknown one. */
export function pickTab<T extends TabItem>(items: T[], requested: string | string[] | undefined): T["id"] {
  const id = Array.isArray(requested) ? requested[0] : requested;
  return items.find((t) => t.id === id)?.id ?? items[0].id;
}

/** One choice out of a few that changes the page. Links, so that it is part of the address like the tab beside it. */
export function SegmentLinks({ items, current, href, label }: { items: TabItem[]; current: string; href: (id: string) => string; label: string }) {
  return (
    <nav aria-label={label} className="seg no-print">
      {items.map((t) => (
        <Link key={t.id} href={href(t.id)} scroll={false} title={t.title} className={t.past ? "past-only" : undefined} aria-current={t.id === current ? "page" : undefined}>
          {t.label}
          {t.count != null && <span className="num ml-1.5 text-xs opacity-85">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** Views of one entity. Each tab is a link, so a view can be shared, opened in a new tab and reached with Back. */
export function Tabs({ items, current, href, label }: { items: TabItem[]; current: string; href: (id: string) => string; label: string }) {
  return (
    <nav aria-label={label} className="tabs no-print">
      {items.map((t) => {
        const on = t.id === current;
        return (
          <Link key={t.id} href={href(t.id)} scroll={false} aria-current={on ? "page" : undefined} className={clsx("tab", on && "is-on")}>
            {on && (
              <ViewTransition name="tab-plate" share="slide" default="none">
                <span aria-hidden className="tab-plate" />
              </ViewTransition>
            )}
            <span className="relative">
              {t.label}
              {t.count != null && <span className="num ml-1.5 text-xs opacity-85">{t.count}</span>}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
