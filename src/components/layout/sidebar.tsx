"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import clsx from "clsx";
import { NAV } from "./nav";

function Mark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5">
      <rect x="1" y="1" width="22" height="22" rx="4" fill="none" stroke="currentColor" strokeOpacity=".35" />
      <path d="M5 16 L10 8 L14 13 L19 6" fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="19" cy="6" r="1.6" fill="var(--color-cyan)" />
    </svg>
  );
}

/** Reads the current route to highlight the active item. Render inside <Suspense>. */
export function Sidebar() {
  return <SidebarView pathname={usePathname()} />;
}

/** Same sidebar without route awareness: the prerendered fallback. */
export function SidebarView({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-line bg-bg-2/95 px-4 backdrop-blur md:hidden">
        <Link href="/dashboard" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
          <Mark /> Motorsport Lens
        </Link>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="primary-nav"
          aria-label={open ? "Close navigation" : "Open navigation"}
          className="rounded p-1.5 text-fg-2 hover:bg-elevated hover:text-fg"
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      <aside
        id="primary-nav"
        className={clsx(
          "z-20 w-full shrink-0 border-r border-line bg-bg-2 md:sticky md:top-0 md:flex md:h-dvh md:w-[232px] md:flex-col",
          open ? "flex flex-col" : "hidden",
        )}
      >
        <Link href="/dashboard" className="hidden h-14 items-center gap-2.5 border-b border-line px-4 md:flex">
          <Mark />
          <span className="flex flex-col leading-none">
            <span className="text-[13px] font-semibold tracking-tight">Motorsport Lens</span>
            <span className="mt-1 font-mono text-[10px] tracking-wider text-fg-3">ANALYTICS PLATFORM</span>
          </span>
        </Link>
        <nav aria-label="Primary" className="flex-1 overflow-y-auto px-2 py-3">
          {NAV.map((section) => (
            <div key={section.title} className="mb-4">
              <div className="eyebrow px-2 pb-1.5">{section.title}</div>
              <ul className="space-y-px">
                {section.items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={clsx(
                          "group relative flex items-center gap-2.5 rounded px-2 py-1.5 text-[13px] transition-colors",
                          active ? "bg-elevated text-fg" : "text-fg-2 hover:bg-panel hover:text-fg",
                        )}
                      >
                        {active && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent" aria-hidden />}
                        <Icon className={clsx("size-4", active ? "text-accent" : "text-fg-3 group-hover:text-fg-2")} strokeWidth={1.75} />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-line px-4 py-3 font-mono text-[10px] leading-4 text-fg-3">
          v0.1 · F1 Manager 24 adapter
        </div>
      </aside>
    </>
  );
}
