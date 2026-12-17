"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import clsx from "clsx";
import { CommandMenu } from "./command-menu";
import { NAV, isActive, sectionColor } from "./nav";
import { Wordmark } from "./wordmark";

/** Reads the current route to highlight the active item. Render inside <Suspense>. */
export function SiteHeader() {
  return <SiteHeaderView pathname={usePathname()} />;
}

/** Thin moving line under a navigation item while its page loads. */
function PendingHint() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={clsx("pending-line", pending && "is-pending")} />;
}

/** Same header without route awareness: the prerendered fallback. */
export function SiteHeaderView({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 bg-[linear-gradient(180deg,#38332f,#2b2724)] text-white shadow-[0_1px_0_rgb(0_0_0/0.25),0_8px_24px_-16px_rgb(0_0_0/0.5)]">
      {pathname && <style>{`:root{--section:${sectionColor(pathname)}}`}</style>}
      <div aria-hidden className="h-[2px] bg-[linear-gradient(90deg,var(--color-brand),#d7790f_45%,var(--color-accent))]" />
      <div className="mx-auto flex h-[54px] max-w-[1440px] items-center gap-6 px-4 md:px-6">
        <Link href="/dashboard" className="shrink-0" aria-label="BELACIK.COM Fusion, overview">
          <Wordmark tone="dark" />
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
                      "group relative flex items-center px-3 text-[13px] font-medium transition-colors duration-200",
                      active ? "text-white" : "text-white/70 hover:bg-white/[0.06] hover:text-white",
                    )}
                  >
                    {item.label}
                    <span
                      aria-hidden
                      className={clsx(
                        "absolute inset-x-3 bottom-0 h-[3px] rounded-t-sm bg-brand transition-transform duration-300 ease-[var(--ease-out)]",
                        active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-50 group-hover:bg-white/40",
                      )}
                    />
                    <PendingHint />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <CommandMenu />
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close navigation" : "Open navigation"}
            className="rounded p-1.5 text-white/80 hover:bg-band-2 hover:text-white md:hidden"
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Primary" className="border-t border-white/10 px-2 py-2 md:hidden">
          <ul>
            {NAV.flatMap((item) =>
              item.children
                ? item.children.map((c) => ({
                    ...c,
                    label: `${item.label}: ${c.label}`,
                    match: c.href,
                  }))
                : [item],
            ).map((item) => {
              const active = isActive(pathname, item.match);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={clsx("block rounded px-2 py-2 text-sm", active ? "bg-band-2 text-white" : "text-white/75")}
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
