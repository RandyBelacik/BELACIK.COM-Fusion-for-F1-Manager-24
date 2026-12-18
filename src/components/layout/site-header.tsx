"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import clsx from "clsx";
import { CommandMenu } from "./command-menu";
import { APP_NAV, DATA_NAV, DOCS_LINK, type NavGroup, isActive } from "./nav";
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

const groupActive = (g: NavGroup, pathname: string) => g.match.some((m) => isActive(pathname, m));

const topItem = (active: boolean) =>
  clsx(
    "relative flex h-full items-center gap-1 px-3 text-[13px] font-medium transition-colors duration-150",
    active ? "text-white" : "text-white/70 hover:text-white",
  );
const ActiveBar = ({ on }: { on: boolean }) => (on ? <span aria-hidden className="absolute inset-x-3 bottom-0 h-[2px] bg-brand" /> : null);

/** A top-bar group that opens a menu of its pages on click (keyboard: Enter/Space, Escape closes). */
function GroupMenu({ group, pathname, align = "left" }: { group: NavGroup; pathname: string; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLLIElement>(null);
  const active = groupActive(group, pathname);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        root.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <li ref={root} className="relative flex">
      <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((v) => !v)} className={topItem(active)}>
        {group.label}
        <ChevronDown aria-hidden className={clsx("size-3.5 opacity-60 transition-transform", open && "rotate-180")} strokeWidth={1.75} />
        <ActiveBar on={active} />
      </button>
      {open && (
        <div
          className={clsx(
            "menu-pop absolute top-full z-40 mt-px w-80 rounded border border-line bg-panel py-1.5 text-fg shadow-[var(--shadow-raised)]",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          <ul>
            {group.children?.map((c) => {
              const here = isActive(pathname, c.href);
              const Icon = c.icon;
              return (
                <li key={c.href}>
                  <Link
                    href={c.href}
                    onClick={() => setOpen(false)}
                    aria-current={here ? "page" : undefined}
                    className={clsx(
                      "flex gap-3 border-l-2 px-3.5 py-2 hover:bg-elevated",
                      here ? "border-brand bg-elevated/60" : "border-transparent",
                    )}
                  >
                    <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-2" strokeWidth={1.75} />
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium">{c.label}</span>
                      {c.description && <span className="block text-xs text-fg-3">{c.description}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </li>
  );
}

/** Same header without route awareness: the prerendered fallback. */
export function SiteHeaderView({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const DocsIcon = DOCS_LINK.icon;

  return (
    <header className="sticky top-0 z-30 border-b border-[#3a3632] bg-band text-white">
      <div className="mx-auto flex h-[52px] max-w-[1440px] items-center gap-6 px-4 md:px-6">
        <Link href="/dashboard" className="shrink-0" aria-label="BELACIK.COM Fusion, overview">
          <Wordmark tone="dark" compact />
        </Link>
        <nav aria-label="Primary" className="hidden h-full md:block">
          <ul className="flex h-full items-stretch">
            {APP_NAV.map((g) =>
              g.children ? (
                <GroupMenu key={g.id} group={g} pathname={pathname} />
              ) : (
                <li key={g.id} className="flex">
                  <Link href={g.href!} aria-current={groupActive(g, pathname) ? "page" : undefined} className={topItem(groupActive(g, pathname))}>
                    {g.label}
                    <ActiveBar on={groupActive(g, pathname)} />
                    <PendingHint />
                  </Link>
                </li>
              ),
            )}
          </ul>
        </nav>
        <div className="ml-auto flex h-full items-center gap-1">
          <ul className="hidden h-full items-stretch md:flex">
            <GroupMenu group={DATA_NAV} pathname={pathname} align="right" />
            <li className="flex">
              <Link href={DOCS_LINK.href} className={topItem(false)}>
                <DocsIcon aria-hidden className="size-4" strokeWidth={1.75} />
                {DOCS_LINK.label}
              </Link>
            </li>
          </ul>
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
        <nav id="mobile-nav" aria-label="Primary" className="max-h-[calc(100dvh-52px)] overflow-y-auto border-t border-white/10 px-2 pb-3 md:hidden">
          {[...APP_NAV, DATA_NAV].map((g) => (
            <div key={g.id} className="pt-3">
              {g.children && <div className="px-2 pb-1 text-xs text-white/50">{g.label}</div>}
              <ul>
                {(g.children ?? [{ href: g.href!, label: g.label }]).map((c) => {
                  const here = isActive(pathname, c.href);
                  return (
                    <li key={c.href}>
                      <Link
                        href={c.href}
                        onClick={() => setOpen(false)}
                        aria-current={here ? "page" : undefined}
                        className={clsx("block border-l-2 px-2 py-2 text-sm", here ? "border-brand text-white" : "border-transparent text-white/75")}
                      >
                        {c.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <Link href={DOCS_LINK.href} onClick={() => setOpen(false)} className="mt-3 block border-t border-white/10 px-2 pt-3 text-sm text-white/75">
            Documentation
          </Link>
        </nav>
      )}
    </header>
  );
}
