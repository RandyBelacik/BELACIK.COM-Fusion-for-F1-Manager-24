"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { ALL_GROUPS, isActive } from "./nav";

/** Tabs for a navigation group with several pages. Render inside <Suspense>. */
export function SubNav({ group }: { group: string }) {
  return <SubNavView group={group} pathname={usePathname()} />;
}

export function SubNavView({ group, pathname }: { group: string; pathname: string }) {
  const item = ALL_GROUPS.find((n) => n.id === group);
  if (!item?.children) return null;
  return (
    <nav aria-label={item.label} className="-mt-2 mb-5 flex gap-1 overflow-x-auto border-b border-line md:-mt-4">
      {item.children.map((c) => {
        const active = isActive(pathname, c.href);
        return (
          <Link
            key={c.href}
            href={c.href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "-mb-px shrink-0 border-b-2 px-3 pb-2 pt-1.5 text-[13px] font-medium transition-colors duration-150",
              active ? "border-fg text-fg" : "border-transparent text-fg-2 hover:border-line-strong hover:text-fg",
            )}
          >
            {c.label}
          </Link>
        );
      })}
    </nav>
  );
}
