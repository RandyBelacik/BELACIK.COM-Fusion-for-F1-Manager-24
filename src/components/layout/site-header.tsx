"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import clsx from "clsx";
import { NAV, isActive } from "./nav";
import { Wordmark } from "./wordmark";

/** Reads the current route to highlight the active item. Render inside <Suspense>. */
export function SiteHeader() {
  return <SiteHeaderView pathname={usePathname()} />;
}

/** Same header without route awareness: the prerendered fallback. */
export function SiteHeaderView({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur supports-[backdrop-filter]:bg-bg/75">
      <div className="mx-auto flex h-12 max-w-[1440px] items-center gap-8 px-4 md:px-6">
        <Link href="/dashboard" className="shrink-0" aria-label="BELACIK.COM Fusion, overview">
          <Wordmark />
        </Link>
        <nav aria-label="Primary" className="hidden h-full md:block">
          <ul className="flex h-full items-stretch gap-1">
            {NAV.map((item) => {
              const active = isActive(pathname, item.match);
              return (
                <li key={item.href} className="flex">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={clsx(
                      "relative flex items-center px-2.5 text-[13px] transition-colors",
                      active ? "text-fg" : "text-fg-2 hover:text-fg",
                    )}
                  >
                    {item.label}
                    {active && <span className="absolute inset-x-2.5 -bottom-px h-0.5 bg-accent" aria-hidden />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close navigation" : "Open navigation"}
          className="ml-auto rounded p-1.5 text-fg-2 hover:bg-elevated hover:text-fg md:hidden"
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Primary" className="border-t border-line px-2 py-2 md:hidden">
          <ul>
            {NAV.flatMap((item) => (item.children ? item.children.map((c) => ({ ...c, label: `${item.label}: ${c.label}`, match: c.href })) : [item])).map((item) => {
              const active = isActive(pathname, item.match);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={clsx("block rounded px-2 py-2 text-sm", active ? "bg-elevated text-fg" : "text-fg-2")}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
}
