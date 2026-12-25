"use client";

import type { SealRace } from "@/lib/seal";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Atom, Menu, PanelLeftClose, Volume2, VolumeX, X } from "lucide-react";
import clsx from "clsx";
import { CommandMenu, ShortcutsButton } from "./command-menu";
import { APP_NAV, DATA_NAV, type NavGroup, type NavLink, groupFor, isActive } from "./nav";
import { Wordmark } from "./wordmark";
import { useEntityCrumb } from "./entity-crumb";
import { APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance } from "@/lib/appearance";
import { parseView } from "@/lib/context";
import { coreHref } from "@/lib/core/place";
import { useHeard } from "@/lib/heard";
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
        className={clsx("rail-item", muted && "is-quiet")}
      >
        <span aria-hidden className="rail-spot">
          {here && <span className="rail-here" />}
          <Icon className="rail-icon" strokeWidth={1.75} />
        </span>
        <span className="rail-word truncate">{link.label}</span>
        <PendingHint />
      </Link>
    </li>
  );
}

function RailGroup({ group, pathname, onNavigate, muted, to }: { group: NavGroup; pathname: string; onNavigate?: () => void; muted?: boolean; to?: ToHref }) {
  const here = group.children.some((c) => isActive(pathname, c.href));
  return (
    <div className="rail-group" data-here={here || undefined}>
      {group.children.length > 1 && (
        <>
          <div className="rail-word rail-title">
            {group.label}
            {muted && <span className="mono text-[0.6875rem] font-normal text-fg-3">Needs a real save</span>}
          </div>
          <span aria-hidden className="rail-side">{group.label}</span>
        </>
      )}
      <ul className="rail-strand">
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
      <nav aria-label="Application" className="rail-list flex-1 overflow-y-auto overflow-x-hidden px-2 pb-2 pt-3">
        {APP_NAV.map((g) => (
          <RailGroup key={g.id} group={g} pathname={pathname} onNavigate={onNavigate} muted={g.id === "operations" && !ops} to={to} />
        ))}
        <RailGroup group={DATA_NAV} pathname={pathname} onNavigate={onNavigate} />
      </nav>
      <div className="rail-word rail-foot">
        <Link href="/docs" prefetch={false} onClick={onNavigate}>Documentation</Link>
        <Link href="/" prefetch={false} onClick={onNavigate}>Product home</Link>
        <span className="num">Build {version}</span>
        <ShortcutsButton className="text-left hover:text-fg" />
      </div>
    </>
  );
}

/** The menu opens a moment after the pointer has come to rest on it, and closes a moment after it has left it for good: by where the pointer is, not by what lies under it, so that a change of page does not close it. */
function useRail() {
  const rail = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    let [is, wants]: [boolean, boolean] = [false, false];
    let t: ReturnType<typeof setTimeout> | undefined;
    const want = (on: boolean, after: number) => {
      if (on === wants) return;
      wants = on;
      clearTimeout(t);
      if (on !== is) t = setTimeout(() => { is = on; setOpen(on); }, after);
    };
    const keyed = () => el.contains(document.activeElement) && !!document.activeElement?.matches(":focus-visible");
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !el.offsetWidth) return;
      const inside = e.clientX <= (is ? el.firstElementChild!.getBoundingClientRect().right + 12 : el.offsetWidth);
      // A picture that is being turned or a line that is being dragged may pass over it.
      if (inside && !is && e.buttons) return;
      want(inside || keyed(), inside ? 90 : 220);
    };
    const left = (e: PointerEvent) => { if (!e.relatedTarget && e.clientX > 0) want(keyed(), 220); };
    const focus = () => { if (keyed()) want(true, 0); };
    const blur = (e: FocusEvent) => { if (!el.contains(e.relatedTarget as Node | null) && !el.matches(":hover")) want(false, 0); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && is && el.contains(document.activeElement)) { (document.activeElement as HTMLElement).blur(); want(false, 0); } };
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerout", left);
    el.addEventListener("focusin", focus);
    el.addEventListener("focusout", blur);
    el.addEventListener("keydown", key);
    return () => { clearTimeout(t); window.removeEventListener("pointermove", move); document.removeEventListener("pointerout", left); el.removeEventListener("focusin", focus); el.removeEventListener("focusout", blur); el.removeEventListener("keydown", key); };
  }, []);
  return [rail, open] as const;
}

/** Desktop rail: a point for every page on a strand for every group, with signs and words while the pointer or the keyboard is on it. The words can be kept, except beside the Core. */
export function AppRail({ ops }: { ops?: boolean }) {
  return <AppRailView pathname={usePathname()} ops={ops} to={useSeasonHref()} />;
}

export function AppRailView({ pathname, ops, to }: { pathname: string; ops?: boolean; to?: ToHref }) {
  const [look, setLook] = useStored(APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance);
  const wide = look.rail === "wide";
  const core = pathname === "/core";
  const [rail, open] = useRail();
  return (
    <aside ref={rail} aria-label="Menu" data-open={open || undefined} className="rail" data-core={core || undefined}>
      <div className="rail-in">
        <div className="flex h-11 shrink-0 items-center overflow-hidden">
          {core ? <span aria-hidden className="grid h-11 w-[3.1875rem] shrink-0 place-items-center text-fg-3"><Menu className="size-4.5" strokeWidth={1.75} /></span> : (
            <button type="button" aria-pressed={wide} aria-label="Keep the menu open" title={wide ? "Show only the points" : "Keep the menu open"} onClick={() => setLook({ ...look, rail: wide ? "slim" : "wide" })} className="grid h-11 w-[3.1875rem] shrink-0 place-items-center text-fg-2 hover:text-accent">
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

/** Mutes the whole site or lets it be heard, by the button or by the key M. */
function Mute() {
  const [on, set] = useHeard();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key.toLowerCase() !== "m" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || el?.isContentEditable || el?.matches?.("input:not([type=range]), textarea, select")) return;
      set(!on);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on, set]);
  const Sign = on ? Volume2 : VolumeX;
  return <button type="button" aria-pressed={!on} aria-label="Mute the site" title={on ? "Mute the site (M)" : "The site is muted. Let it be heard (M)"} onClick={() => set(!on)} className="bar-item grid size-7 shrink-0 place-items-center text-fg-2"><Sign aria-hidden className={clsx("size-4", on && "text-accent")} strokeWidth={1.75} /></button>;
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
          <Mute />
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
