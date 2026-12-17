"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { NAV, isActive } from "./nav";

/** Tabs for a section with several pages (Compare, Data). Render inside <Suspense>. */
export function SubNav({ section }: { section: string }) {
  return <SubNavView section={section} pathname={usePathname()} />;
}

export function SubNavView({ section, pathname }: { section: string; pathname: string }) {
  const item = NAV.find((n) => n.match === section);
  if (!item?.children) return null;
  return (
    <nav aria-label={item.label} className="mb-5 flex gap-1 border-b border-line">
      {item.children.map((c) => {
        const active = isActive(pathname, c.href);
        return (
          <Link
            key={c.href}
            href={c.href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "-mb-px rounded-t border-b-2 px-3 pb-2.5 pt-2 text-[13px] font-medium transition-colors duration-200",
              active ? "border-[var(--section)] text-fg" : "border-transparent text-fg-2 hover:border-line-strong hover:bg-panel/70 hover:text-fg",
            )}
          >
            {c.label}
          </Link>
        );
      })}
    </nav>
  );
}
