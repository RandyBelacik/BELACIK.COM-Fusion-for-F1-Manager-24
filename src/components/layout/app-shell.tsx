"use client";

import type { SealRace } from "@/lib/seal";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Atom, BookOpen, Home, Menu, PanelLeftClose, X } from "lucide-react";
import clsx from "clsx";
import { CommandMenu, ShortcutsButton } from "./command-menu";
import { APP_NAV, DATA_NAV, type NavGroup, type NavLink, groupFor, isActive } from "./nav";
import { Wordmark } from "./wordmark";
import { useEntityCrumb } from "./entity-crumb";
import { APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance } from "@/lib/appearance";
import { parseView } from "@/lib/context";
import { coreHref } from "@/lib/core/place";
import { useStored } from "@/lib/use-stored";
import { useSeasonHref, useShownView } from "./season-in-view";
import { ContextBar, type ContextSeason } from "./context-bar";

type SeasonContext = { seasons: ContextSeason[]; current: string; /** The seal of each career, by its id. */ seals?: Record<number, SealRace[]> };

/*
 * Application chrome: a persistent left rail listing every page (one level per group, like Grafana or
 * DataGrip) and a 44 px top bar with breadcrumbs and search. Route-aware parts read usePathname, so render
 * them inside <Suspense>; the *View variants take the pathname and serve as prerendered fallbacks.
 */

/** Adds the season in view to a link; the prerendered fallback has none. */
type ToHref = (href: string) => string;
const same: ToHref = (href) => href;

function PendingHint() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={clsx("pending-line", pending && "is-pending")} />;
}

function RailItem({ link, pathname, onNavigate, muted, to = same }: { link: NavLink; pathname: string; onNavigate?: () => void; muted?: boolean; to?: ToHref }) {
  const here = isActive(pathname, link.href);
  const Icon = link.icon;
  // Twenty pages stand in the rail: each is fetched ahead once the pointer or the focus reaches its link, not all at once.
  const [near, setNear] = useState(false);
  return (
    <li className={link.past ? "past-only" : undefined}>
      <Link
        prefetch={near ? null : false}
        onPointerEnter={() => setNear(true)}
        onFocus={() => setNear(true)}
        href={to(link.href)}
        onClick={onNavigate}
        aria-current={here ? "page" : undefined}
        title={link.description ? `${link.label}: ${link.description}` : link.label}
        className={clsx(
          "relative flex h-9 items-center gap-2.5 lg:h-7 [@media(max-height:960px)]:lg:h-6.5 rounded-sm px-2.5 text-[0.8125rem] transition-colors duration-100",
          here ? "font-semibold text-fg" : muted ? "text-fg-3 hover:bg-elevated/60 hover:text-fg-2" : "text-fg-2 hover:bg-elevated/60 hover:text-fg",
        )}
      >
        {here && <span aria-hidden className="rail-here" />}
        <Icon aria-hidden className={clsx("size-4 shrink-0", here ? "text-accent" : "text-fg-3", muted && !here && "opacity-50")} strokeWidth={1.75} />
        <span className="rail-word truncate">{link.label}</span>
        <PendingHint />
      </Link>
    </li>
  );
}

function RailGroup({ group, pathname, onNavigate, muted, to }: { group: NavGroup; pathname: string; onNavigate?: () => void; muted?: boolean; to?: ToHref }) {
  return (
    <div className="rail-group mt-2 first:mt-0">
      {group.children.length > 1 && (
        <div className="rail-word flex h-6 items-center justify-between gap-2 px-2.5 mono text-[0.6875rem] text-fg-3">
          {group.label}
          {muted && <span className="font-normal">Needs a real save</span>}
        </div>
      )}
      <ul>
        {group.children.map((c) => (
          <RailItem key={c.href} link={c} pathname={pathname} onNavigate={onNavigate} muted={muted} to={to} />
        ))}
      </ul>
    </div>
  );
}

/** `ops`: whether any career in the workspace holds operations data; without it that group is shown muted. */
function RailNav({ pathname, onNavigate, ops = true, to }: { pathname: string; onNavigate?: () => void; ops?: boolean; to?: ToHref }) {
  const version = process.env.NEXT_PUBLIC_BUILD_VERSION || "0.1.dev";
  return (
    <>
      <nav aria-label="Application" className="rail-list flex-1 overflow-y-auto overflow-x-hidden px-2 py-2">
        {APP_NAV.map((g) => (
          <RailGroup key={g.id} group={g} pathname={pathname} onNavigate={onNavigate} muted={g.id === "operations" && !ops} to={to} />
        ))}
        <RailGroup group={DATA_NAV} pathname={pathname} onNavigate={onNavigate} />
      </nav>
      <div className="border-t border-line px-2 py-2">
        <ul>
          <RailItem link={{ href: "/docs", label: "Documentation", icon: BookOpen }} pathname={pathname} onNavigate={onNavigate} />
          <RailItem link={{ href: "/", label: "Product home", icon: Home }} pathname={pathname} onNavigate={onNavigate} />
        </ul>
        <div className="rail-word flex items-center justify-between whitespace-nowrap px-2.5 pb-1 pt-2 text-xs text-fg-3">
          <span className="num">Build {version}</span>
          <ShortcutsButton className="hover:text-fg" />
        </div>
      </div>
    </>
  );
}

/** Desktop rail: icons, with the words while the pointer or the keyboard is on it. The words can be kept, except beside the Core. */
export function AppRail({ ops }: { ops?: boolean }) {
  return <AppRailView pathname={usePathname()} ops={ops} to={useSeasonHref()} />;
}

export function AppRailView({ pathname, ops, to }: { pathname: string; ops?: boolean; to?: ToHref }) {
  const [look, setLook] = useStored(APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance);
  const wide = look.rail === "wide";
  const core = pathname === "/core";
  return (
    <aside aria-label="Menu" className="rail" data-core={core || undefined}>
      <div className="rail-in">
        <div className="flex h-11 shrink-0 items-center overflow-hidden border-b border-line">
          {core ? <span aria-hidden className="grid h-11 w-[3.1875rem] shrink-0 place-items-center text-fg-3"><Menu className="size-4.5" strokeWidth={1.75} /></span> : (
            <button type="button" aria-pressed={wide} aria-label="Keep the menu open" title={wide ? "Show only the icons" : "Keep the menu open"} onClick={() => setLook({ ...look, rail: wide ? "slim" : "wide" })} className="grid h-11 w-[3.1875rem] shrink-0 place-items-center text-fg-2 hover:text-accent">
              {wide ? <PanelLeftClose aria-hidden className="size-4.5" strokeWidth={1.75} /> : <Menu aria-hidden className="size-4.5" strokeWidth={1.75} />}
            </button>
          )}
          <Link href="/core" tabIndex={-1} aria-hidden className="rail-word shrink-0"><Wordmark compact /></Link>
        </div>
        <RailNav pathname={pathname} ops={ops} to={to} />
      </div>
    </aside>
  );
}

/** Breadcrumbs derived from the navigation model: group, then page; detail routes link back to their list. */
function Crumbs({ pathname, to = same }: { pathname: string; to?: ToHref }) {
  const group = groupFor(pathname);
  const page = group?.children.find((c) => isActive(pathname, c.href));
  const entity = useEntityCrumb(pathname);
  const crumbs: { label: string; href?: string }[] = [];
  if (group && page) crumbs.push({ label: group.label }, { label: page.label, href: pathname === page.href ? undefined : page.href });
  if (entity && crumbs.length) crumbs.push({ label: entity });
  if (!crumbs.length) return null;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="mono flex min-w-0 items-center text-xs">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex min-w-0 items-center">
              {i > 0 && (
                <span aria-hidden className="px-2 text-fg-3">
                  /
                </span>
              )}
              {c.href ? (
                <Link href={to(c.href)} className="truncate text-fg-2 hover:text-fg hover:underline">
                  {c.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={clsx("truncate", last ? "text-fg" : "text-fg-3")}>
                  {c.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** From the page to the same thing as windows in the Core, by the button or by the full stop. */
function InTheCore({ pathname, seasons, to }: { pathname: string; seasons: ContextSeason[]; to: ToHref }) {
  const router = useRouter();
  const { season, every } = parseView(useShownView());
  const year = seasons.find((s) => s.id === season)?.year ?? null;
  const href = seasons.length ? coreHref(pathname, year, every) : null;
  const link = href && to(href);
  useEffect(() => {
    if (!link) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== "." || e.ctrlKey || e.metaKey || e.altKey || el?.isContentEditable || el?.matches?.("input, textarea, select") || document.querySelector("dialog[open]")) return;
      router.push(link);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [link, router]);
  if (!link) return null;
  return (
    <Link href={link} prefetch={false} title="This page as windows in the Core (.)" className="bar-item flex h-7 shrink-0 items-center gap-1.5 px-2 text-[0.8125rem] text-fg-2">
      <Atom aria-hidden className="size-4 text-accent" strokeWidth={1.75} /><span className="max-lg:sr-only">In the Core</span>
    </Link>
  );
}

/** Top bar: breadcrumbs, search and (below lg) the navigation sheet. */
export function AppTopBar({ ops, context }: { ops?: boolean; context?: SeasonContext }) {
  return <AppTopBarView pathname={usePathname()} ops={ops} context={context} to={useSeasonHref()} />;
}

export function AppTopBarView({ pathname, ops, context, to }: { pathname: string; ops?: boolean; context?: SeasonContext; to?: ToHref }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="app-bar sticky top-0 z-30" data-open={open || undefined}>
      <div className="flex h-11 items-center gap-2 px-3 sm:gap-3 lg:px-6">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close navigation" : "Open navigation"}
          className="rounded-sm p-1.5 text-fg-2 hover:bg-elevated hover:text-fg lg:hidden"
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
        <Link href="/core" className="bar-mark shrink-0">
          <Wordmark compact />
        </Link>
        <div className="hidden min-w-0 flex-1 md:block">
          <Crumbs pathname={pathname} to={to} />
        </div>
        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
          {context && to && <InTheCore pathname={pathname} seasons={context.seasons} to={to} />}
          {context && context.seasons.length > 0 && <ContextBar seasons={context.seasons} current={context.current} seals={context.seals} />}
          <CommandMenu to={to} />
        </div>
      </div>
      {open && (
        <div id="mobile-nav" className="flex max-h-[calc(100dvh-2.75rem)] flex-col overflow-y-auto overscroll-contain border-t border-line bg-band lg:hidden [&>nav]:flex-none [&>nav]:overflow-visible">
          <RailNav pathname={pathname} onNavigate={() => setOpen(false)} ops={ops} to={to} />
        </div>
      )}
    </header>
  );
}
