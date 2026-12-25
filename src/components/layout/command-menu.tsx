"use client";

import { useRouter } from "next/navigation";
import { seek, seekable, seen } from "@/components/core/seek";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AppWindow, Atom, CarFront, CalendarDays, CornerDownLeft, Flag, History, Keyboard, LayoutGrid, Search, Shield, User, type LucideIcon } from "lucide-react";
import clsx from "clsx";
import type { SearchItem } from "@/services/data";
import { ALL_GROUPS } from "./nav";
import { parseView } from "@/lib/context";
import { CAR_PARTS } from "./car-parts";
import { readRecent, type RecentVisit } from "./record-visit";

type Item = { kind: SearchItem["kind"] | "page" | "action" | "recent" | "ask" | "window"; label: string; detail: string; href?: string; action?: "help"; keywords: string; career?: number; id?: number; icon?: LucideIcon; /** Listed only for a search that matches it. */ whenAsked?: boolean };

const GROUPS: { kind: Item["kind"]; label: string }[] = [
  { kind: "recent", label: "Recently viewed" },
  { kind: "page", label: "Pages" },
  { kind: "season", label: "Seasons" },
  { kind: "race", label: "Races" },
  { kind: "driver", label: "Drivers" },
  { kind: "team", label: "Constructors" },
  { kind: "window", label: "Windows in the Core" },
  { kind: "ask", label: "Ask the Core" },
  { kind: "action", label: "Help" },
];
const ICON = { recent: History, page: LayoutGrid, season: CalendarDays, race: Flag, driver: User, team: Shield, action: Keyboard, ask: Atom, window: AppWindow } as const;

const PAGES: Item[] = [
  ...ALL_GROUPS.flatMap((n) => n.children.map((c) => ({ label: `${n.label}: ${c.label}`, href: c.href, detail: c.description ?? c.href, words: c.keywords ?? "", icon: c.icon }))),
  ...CAR_PARTS.map((p) => ({ label: `Car engineering: ${p.label}`, href: `/car?part=${p.id}`, detail: "Values, rank and meaning of the part", words: "car part value", icon: CarFront, whenAsked: true })),
  { label: "Documentation", href: "/docs", words: "help guide save location where how" },
  { label: "Documentation: Methodology", href: "/docs/methodology", words: "formulas definitions metrics how calculated" },
  { label: "Documentation: Data reference", href: "/docs/data", words: "fields available missing limits lap times telemetry" },
  { label: "About the project", href: "/about" },
  { label: "Product home", href: "/" },
].map((p: { label: string; href: string; detail?: string; words?: string; icon?: LucideIcon; whenAsked?: boolean }) => ({ kind: "page" as const, label: p.label, href: p.href, detail: p.detail ?? p.href, keywords: `${p.label} ${p.words ?? ""}`, icon: p.icon, whenAsked: p.whenAsked }));

/** "g" followed by a key jumps to a section (shown in the shortcuts dialog). */
export const GO_KEYS: Record<string, { href: string; label: string }> = {
  f: { href: "/core", label: "The Core" },
  o: { href: "/dashboard", label: "Overview" },
  s: { href: "/seasons", label: "Seasons" },
  r: { href: "/races", label: "Calendar and results" },
  d: { href: "/drivers", label: "Drivers" },
  t: { href: "/teams", label: "Constructors" },
  a: { href: "/analysis", label: "Analysis workspace" },
  q: { href: "/qualifying", label: "Qualifying" },
  p: { href: "/paddock/market", label: "Operations" },
  c: { href: "/compare/drivers", label: "Compare drivers" },
  e: { href: "/data/explorer", label: "Data explorer" },
  i: { href: "/data/import", label: "Import a save" },
  h: { href: "/docs", label: "Documentation" },
};

const OPEN_SHORTCUTS = "fusion:shortcuts";
const PER_GROUP = 6;

function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

/**
 * Global search and keyboard shortcuts. Ctrl/⌘+K or "/" opens a search over pages, seasons, races,
 * drivers and constructors of the current workspace; "?" lists the shortcuts.
 */
export function CommandMenu({ to = (href) => href }: { to?: (href: string) => string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<SearchItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<RecentVisit[]>([]);
  /** The windows of the Core, loaded with the first search. */
  const [windows, setWindows] = useState<Item[]>([]);
  /** What the Core answers to the line as it stands, found in the browser while the user types. */
  const [answer, setAnswer] = useState<{ line: string; title: string; detail: string; /** The window that answers a question in everyday words. */ open?: string } | null>(null);
  const line = query.trim();
  const stored = !!index?.some((i) => i.kind === "season");
  useEffect(() => {
    if (line.length < 3 || !stored) return;
    let gone = false;
    const t = setTimeout(async () => {
      const { season, career } = parseView(new URLSearchParams(to("/teams").split("?")[1]).get("season"));
      const [a, sc, open] = await Promise.all([import("@/components/core/graph"), import("@/lib/core/ask"), import("@/lib/core/meant"), import("@/lib/core/screens")])
        .then(async ([{ graphFor }, { ask }, { meant }, { readScreen, screenOf }]) => {
          const core = await graphFor(career ?? index?.find((i) => i.kind === "season" && i.id === season)?.career ?? null);
          const a = ask(core, line, true);
          // As in the console: the line of a window first, everyday words last.
          const l = readScreen(core, line) ? line : a.kind === "miss" ? meant(core, line) : null;
          const spec = l ? readScreen(core, l) : null;
          return [a, spec && screenOf(core, spec), l] as const;
        })
        // Without the records the row still leads to the Core, which says what is wrong.
        .catch(() => []);
      if (gone || !a) return;
      const works = a.kind !== "miss" && a.kind !== "node";
      if (sc?.views.length) setAnswer({ line, title: sc.title, detail: sc.sub ?? "Window of the Core", open: open! });
      else setAnswer(works ? { line, title: a.value && a.kind !== "path" ? `${a.title}: ${a.value}` : a.title, detail: a.lead ?? (a.rows[0] ? [a.rows[0].label, a.rows[0].value].filter(Boolean).join(", ") : a.read) } : null);
    }, 220);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [line, stored, index, to]);

  const openSearch = useCallback(() => {
    setQuery("");
    setActive(0);
    setRecent(readRecent());
    dialog.current?.showModal();
    input.current?.focus();
    void import("@/lib/core/screens").then(({ DESKS, SCREENS }) => setWindows([
      ...DESKS.map((d) => ({ kind: "window" as const, label: d.label, detail: d.about, href: `/core?open=${encodeURIComponent(d.id)}`, keywords: `${d.label} ${d.about} windows` })),
      ...SCREENS.filter((s) => !s.free).map((s) => ({ kind: "window" as const, label: s.label, detail: s.about, href: `/core?open=${encodeURIComponent(s.words[0])}`, keywords: `${s.words.join(" ")} ${s.about} window` })),
    ]), () => undefined);
    fetch("/api/search", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { items: SearchItem[] }) => {
        setIndex(d.items);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);
  const openHelp = useCallback(() => {
    dialog.current?.close();
    help.current?.showModal();
  }, []);

  useEffect(() => {
    let pendingG = 0;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else openSearch();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || dialog.current?.open || help.current?.open) return;
      if (e.key === "/") {
        e.preventDefault();
        openSearch();
      } else if (e.key === "?") {
        e.preventDefault();
        openHelp();
      } else if (e.key === "g") {
        pendingG = Date.now();
      } else if (pendingG && Date.now() - pendingG < 1200 && GO_KEYS[e.key]) {
        pendingG = 0;
        router.push(to(GO_KEYS[e.key].href));
      } else {
        pendingG = 0;
      }
    };
    const onHelp = () => openHelp();
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SHORTCUTS, onHelp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_SHORTCUTS, onHelp);
    };
  }, [openSearch, openHelp, router, to]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);
    // Recent visits are kept in this browser; only those that still exist in this workspace are offered.
    const known = new Set((index ?? []).map((i) => i.href));
    const recentItems: Item[] = terms.length
      ? []
      : recent.filter((r) => known.has(r.href)).map((r) => ({ kind: "recent", label: r.label, detail: r.detail, href: r.href, keywords: r.label }));
    const all: Item[] = [
      ...recentItems,
      ...PAGES,
      ...(index ?? []),
      ...windows,
      { kind: "action", label: "Keyboard shortcuts", detail: "?", keywords: "keyboard shortcuts help", action: "help" },
    ];
    // Two careers often share names: the career and the season in view come first among equal matches.
    const { season, career: whole } = parseView(new URLSearchParams(to("/teams").split("?")[1]).get("season"));
    const career = whole ?? index?.find((i) => i.kind === "season" && i.id === season)?.career;
    const near = (it: Item) => (career != null && it.career === career ? 0.5 : 0) + (it.kind === "season" && it.id === season ? 0.25 : 0);
    const score = (it: Item) => {
      if (!terms.length) return (it.kind === "page" && !it.whenAsked) || it.kind === "action" || it.kind === "recent" ? 1 : 0;
      const label = it.label.toLowerCase();
      const words = `${label} ${it.keywords.toLowerCase()}`.split(/[\s,]+/);
      if (!terms.every((t) => label.includes(t) || words.some((w) => w.startsWith(t)))) return 0;
      return near(it) + terms.reduce((n, t) => n + (words.some((w) => w.startsWith(t)) ? 3 : 1), 0) + (label === q ? 6 : label.startsWith(q) ? 3 : label.includes(q) ? 1 : 0);
    };
    const found = GROUPS.map((g) => {
      const scored = all
        .filter((it) => it.kind === g.kind)
        .map((it) => ({ it, s: score(it) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s);
      return { ...g, best: scored[0]?.s ?? 0, items: scored.slice(0, terms.length ? PER_GROUP : 20).map((x) => x.it) };
    }).filter((g) => g.items.length);
    if (!terms.length) return found;
    // While searching, the group with the best match comes first. Whatever was typed can be asked; when nothing matches, that is all.
    const answered = answer?.line === line ? answer : null;
    const asked: { kind: Item["kind"]; label: string; best: number; items: Item[] } = { kind: "ask", label: "Ask the Core", best: 0, items: [{ kind: "ask", label: answered?.title ?? line, detail: answered?.detail ?? "Answered from the records of the career", href: answered?.open ? `/core?open=${encodeURIComponent(answered.open)}` : `/core?ask=${encodeURIComponent(line)}`, keywords: "" }] };
    // The answer to a question goes first, unless a name was typed in full. One word is more often a page or a name.
    const sorted = found.sort((a, b) => b.best - a.best);
    const named = sorted.some((g) => g.items.some((it) => it.label.toLowerCase().includes(q)));
    return answered && terms.length > 1 && !named ? [asked, ...sorted] : [...sorted, asked];
  }, [query, index, recent, windows, to, answer, line]);

  const flat = groups.flatMap((g) => g.items);
  const offsets = groups.map((_, gi) => groups.slice(0, gi).reduce((sum, g) => sum + g.items.length, 0));
  const current = Math.min(active, Math.max(flat.length - 1, 0));

  // On the page of the Core every hit is shown in it while the list is read, and things open there; their file leads on to the page.
  const pointed = flat[current];
  const inCore = (it: Item | undefined) => !!it && it.id != null && it.career != null && it.career === seekable() && ["driver", "team", "race", "season"].includes(it.kind);
  const shown = !line || !pointed ? null : pointed.id != null && seen(pointed.career) && ["driver", "team", "race", "season"].includes(pointed.kind) ? pointed.label : pointed.kind === "ask" ? line : null;
  useEffect(() => seek(shown, input.current?.parentElement), [shown]);

  const choose = (it: Item | undefined) => {
    if (!it) return;
    if (it.action === "help") return openHelp();
    dialog.current?.close();
    if (it.href) router.push(to(inCore(it) ? `/core?node=${it.kind}:${it.id}` : it.href));
  };

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = flat.length;
      if (!n) return;
      const next = (current + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
      setActive(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(flat[current]);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openSearch}
        className="bar-item flex h-7 items-center gap-2 px-2 text-[0.8125rem] text-fg-2 max-sm:w-9 max-sm:justify-center"
      >
        <Search className="size-4 text-fg-3" strokeWidth={1.75} aria-hidden />
        <span className="max-sm:sr-only">Search or ask</span>
        <kbd aria-hidden className="hidden font-mono text-[0.6875rem] text-fg-3 lg:inline">Ctrl K</kbd>
      </button>

      <dialog
        ref={dialog}
        aria-label="Search"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        onClose={() => seek(null)}
        className="search-box mx-auto mt-[11vh] w-[min(46rem,calc(100vw-2rem))] p-0 text-fg"
      >
        <div className="flex items-center gap-3 border-b border-line px-5">
          <Search className="size-4 shrink-0 text-fg-3" aria-hidden />
          <input
            ref={input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKey}
            placeholder="Find anything, or ask: fastest pit stop"
            className="search-line h-[4.25rem] w-full min-w-0 bg-transparent outline-none placeholder:text-fg-3"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={flat.length ? `${listId}-${current}` : undefined}
            aria-autocomplete="list"
          />
          <kbd className="shrink-0 rounded border border-line-strong px-1.5 text-[0.6875rem] text-fg-3">Esc</kbd>
        </div>
        <div id={listId} role="listbox" aria-label="Results" className="max-h-[min(62vh,36rem)] overflow-y-auto px-2 py-2">
          {groups.map((g, gi) => (
            <div key={g.kind} role="group" aria-label={g.label} className="pb-1">
              <p className="px-3 pb-1 pt-3 text-xs text-fg-3">{g.label}</p>
              {g.items.map((it, ii) => {
                const i = offsets[gi] + ii;
                const Icon = it.icon ?? ICON[it.kind];
                return (
                  <div
                    key={`${it.kind}-${it.label}-${it.href ?? ""}`}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === current}
                    onMouseMove={() => i !== current && setActive(i)}
                    onClick={() => choose(it)}
                    className={clsx("search-hit relative flex cursor-pointer items-center gap-3 px-3 py-2.5 text-[0.875rem]", i === current && "is-at")}
                  >
                    <Icon className={clsx("size-4 shrink-0", i === current ? "text-accent" : "text-fg-3")} aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-medium">{it.label}</span>
                    <span className="max-w-[45%] shrink-0 truncate text-xs text-fg-3">{it.detail}{line && inCore(it) ? ", in the Core" : ""}</span>
                    {i === current && <CornerDownLeft className="size-3.5 shrink-0 text-fg-3" aria-hidden />}
                  </div>
                );
              })}
            </div>
          ))}
          {!flat.length && (
            <p className="px-3 py-8 text-center text-[0.8125rem] text-fg-3">
              {failed ? "Search is unavailable right now." : index ? `Nothing matches “${query}”.` : "Loading…"}
            </p>
          )}
        </div>
        <div className="flex items-center gap-4 border-t border-line px-3 py-2 text-xs text-fg-3">
          <span>
            <Kbd>↑</Kbd> <Kbd>↓</Kbd> move
          </span>
          <span>
            <Kbd>Enter</Kbd> open
          </span>
          <span className="ml-auto">
            <Kbd>?</Kbd> all shortcuts
          </span>
        </div>
      </dialog>

      <dialog
        ref={help}
        aria-labelledby={`${listId}-help`}
        onClick={(e) => e.target === help.current && help.current?.close()}
        className="mx-auto mt-[12vh] w-[min(480px,calc(100vw-2rem))] rounded-md border border-line bg-panel p-0 text-fg backdrop:bg-black/40"
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 id={`${listId}-help`} className="text-sm font-semibold">
            Keyboard shortcuts
          </h2>
          <form method="dialog">
            <button className="rounded px-2 py-1 text-[0.8125rem] text-accent hover:bg-elevated">Close</button>
          </form>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 px-4 py-4 text-[0.8125rem]">
          <dt>
            <Kbd>Ctrl</Kbd> <Kbd>K</Kbd> or <Kbd>/</Kbd>
          </dt>
          <dd className="text-fg-2">Search</dd>
          <dt>
            <Kbd>?</Kbd>
          </dt>
          <dd className="text-fg-2">This list</dd>
          <dt>
            <Kbd>.</Kbd>
          </dt>
          <dd className="text-fg-2">The page as windows in the Core</dd>
          <dt>
            <Kbd>[</Kbd> <Kbd>]</Kbd>
          </dt>
          <dd className="text-fg-2">Season before, season after</dd>
          <dt>
            <Kbd>m</Kbd>
          </dt>
          <dd className="text-fg-2">Mute the site, or let it be heard</dd>
          <dt>
            <Kbd>Ctrl</Kbd> <Kbd>b</Kbd>
          </dt>
          <dd className="text-fg-2">Names in the menu, or only the signs</dd>
          {Object.entries(GO_KEYS).map(([k, v]) => (
            <div key={k} className="contents">
              <dt>
                <Kbd>g</Kbd> then <Kbd>{k}</Kbd>
              </dt>
              <dd className="text-fg-2">{v.label}</dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-line px-4 py-3 text-xs text-fg-3">On macOS use ⌘ instead of Ctrl. Shortcuts are ignored while you type in a field.</p>
      </dialog>
    </>
  );
}

/** Footer entry point for the shortcuts dialog. */
export function ShortcutsButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_SHORTCUTS))} className={className}>
      Shortcuts
    </button>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="inline-block min-w-5 rounded border border-line-strong bg-elevated px-1 text-center font-sans text-[0.6875rem] text-fg-2">{children}</kbd>;
}
