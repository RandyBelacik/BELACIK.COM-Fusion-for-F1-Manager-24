"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Columns3, Download, Rows3, Rows4, Search, X } from "lucide-react";
import clsx from "clsx";
import { PanelHeading, type PanelLevel } from "@/components/ui/panel";
import { downloadCsv } from "@/lib/csv";
import { useFits } from "@/lib/use-fits";
import { useStored } from "@/lib/use-stored";
import { compareValues, SortHeader, type Sort, type SortDir } from "./sortable";

type Primitive = string | number | boolean | null | undefined;

export type GridColumn<R> = {
  key: string;
  label: string;
  align?: "left" | "right";
  /** Header tooltip, e.g. how a metric is defined. */
  title?: string;
  /** Value used for sorting; omit to make the column unsortable. */
  sort?: (r: R) => Primitive;
  /** Direction of the first click (text ascending, numbers descending by default). */
  firstDir?: SortDir;
  /** Value written to the CSV export; defaults to `sort`. */
  csv?: (r: R) => Primitive;
  render: (r: R) => ReactNode;
  className?: string | ((r: R) => string | undefined);
  /** The identifying column cannot be hidden. */
  locked?: boolean;
  defaultHidden?: boolean;
  /** An amount from zero up: while the table is sorted by it, a line of light under each row is as long as its value. */
  beam?: boolean;
  /** 1 always visible, 2 and 3 go first when the table gets narrow. */
  priority?: 1 | 2 | 3;
};

export type GridFilter<R> = { key: string; label: string; allLabel: string; value: (r: R) => string | null };
export type GridToggle<R> = { key: string; label: string; test: (r: R) => boolean; defaultOn?: boolean };
/** Rows can be ticked and sent on: `href` receives the ticked ids joined by commas. */
export type GridAction = { label: string; href: string; min?: number; max?: number };

type Density = "default" | "comfortable" | "compact";
type Prefs = { hidden: string[]; widths: Record<string, number> };

const parsePrefs = (raw: unknown, base: Prefs): Prefs => {
  const p = (raw ?? {}) as Partial<Prefs>;
  return {
    hidden: Array.isArray(p.hidden) ? p.hidden.filter((k): k is string => typeof k === "string") : base.hidden,
    widths: p.widths && typeof p.widths === "object" ? Object.fromEntries(Object.entries(p.widths).filter(([, v]) => typeof v === "number" && v >= 40 && v <= 900)) : {},
  };
};
const DENSITIES: Density[] = ["default", "comfortable", "compact"];
const parseDensity = (raw: unknown): Density => DENSITIES.find((d) => d === raw) ?? "default";

/**
 * Every table with tools: sorting (third click restores the original order), search, filters, column chooser and
 * widths, row density, row selection with actions, and CSV export of exactly the rows and columns on screen.
 * Column choices are remembered per table, density for all tables. Keyboard on the focused table: arrows move,
 * Enter opens, x ticks.
 */
export function DataGrid<R>({
  id,
  rows,
  columns,
  rowKey,
  rowHref,
  rowClass,
  tint,
  initialSort = null,
  tiebreak,
  search,
  filters = [],
  toggles = [],
  actions = [],
  noun,
  exportName,
  empty = "No rows match these filters.",
  maxHeight,
  heading,
  level = "secondary",
  source,
  pinFirst,
  label,
}: {
  /** Stable id: storage key for preferences and file name stem. */
  id: string;
  rows: R[];
  columns: GridColumn<R>[];
  rowKey: (r: R) => string | number;
  /** Where a row leads; the link itself is rendered by the identifying column with class `row-main`. */
  rowHref?: (r: R) => string | undefined;
  rowClass?: (r: R) => string | undefined;
  /** Colour of the constructor of a row. */
  tint?: (r: R) => string | null;
  initialSort?: Sort;
  tiebreak?: (a: R, b: R) => number;
  search?: { label: string; placeholder: string; text: (r: R) => string };
  filters?: GridFilter<R>[];
  toggles?: GridToggle<R>[];
  actions?: GridAction[];
  noun: [singular: string, plural: string];
  exportName?: string;
  empty?: string;
  /** Scrolls inside the panel so the header stays visible; only for long lists. */
  maxHeight?: string;
  heading?: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode };
  level?: PanelLevel;
  source?: ReactNode;
  /** Keep the first column in view while the table scrolls sideways. */
  pinFirst?: boolean;
  /** Accessible name when there is no heading. */
  label?: string;
}) {
  const router = useRouter();
  const box = useFits<HTMLDivElement>(!!maxHeight);
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [toggleValues, setToggleValues] = useState<Record<string, boolean>>(() => Object.fromEntries(toggles.map((t) => [t.key, t.defaultOn ?? false])));
  const [sort, setSort] = useState<Sort>(initialSort);
  const [picked, setPicked] = useState<(string | number)[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ key: string; width: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [prefs, setPrefs] = useStored<Prefs>(`grid:${id}`, { hidden: columns.filter((c) => c.defaultHidden).map((c) => c.key), widths: {} }, parsePrefs);
  const [density, setDensity] = useStored<Density>("grid:density", "default", parseDensity);

  const options = useMemo(
    () => Object.fromEntries(filters.map((f) => [f.key, [...new Set(rows.map(f.value).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b))])),
    [filters, rows],
  );
  const visible = columns.filter((c) => c.locked || !prefs.hidden.includes(c.key));
  const sortCol = columns.find((c) => c.key === sort?.key);
  const sortDir = sort?.dir;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = rows.filter(
      (r) =>
        (!q || !search || search.text(r).toLowerCase().includes(q)) &&
        filters.every((f) => !filterValues[f.key] || f.value(r) === filterValues[f.key]) &&
        toggles.every((t) => !toggleValues[t.key] || t.test(r)),
    );
    if (sortCol?.sort && sortDir) {
      const get = sortCol.sort;
      out.sort((a, b) => compareValues(get(a), get(b), sortDir) || (tiebreak ? tiebreak(a, b) : 0));
    }
    return out;
  }, [rows, query, search, filters, filterValues, toggles, toggleValues, sortCol, sortDir, tiebreak]);

  // The amount the table is sorted by, or already stands in the order of, as light under the rows.
  const amount = useMemo(() => {
    for (const c of sortCol ? [sortCol] : visible.toReversed()) {
      if (!c.beam || !c.sort) continue;
      const values = shown.map(c.sort);
      const known = values.filter((v) => typeof v === "number");
      if (known.length < 2 || known.some((v) => v !== known[0]) === false || values.some((v) => v != null && typeof v !== "number")) continue;
      if (!sortCol && (typeof values[0] !== "number" || known.some((v, i) => i > 0 && v > known[i - 1]))) continue;
      return { key: c.key, of: c.sort, most: Math.max(...known.map(Math.abs)) };
    }
    return null;
  }, [shown, visible, sortCol]);
  const beamOf = (r: R, i: number) => {
    const v = amount ? (amount.of(r) as number | null) : null;
    // Too short to be read as a length: it would only stand behind the place like a fault.
    return v && Math.abs(v) >= amount!.most * 0.05 ? ({ "--beam": Math.abs(v) / amount!.most, "--beam-i": Math.min(i, 24), "--beam-hue": v < 0 ? "var(--color-neg)" : (tint?.(r) ?? "var(--color-data)") } as CSSProperties) : undefined;
  };

  const onSort = (key: string) =>
    setSort((s) => {
      const col = columns.find((c) => c.key === key);
      const first = col?.firstDir ?? (col?.align === "right" ? "desc" : "asc");
      if (s?.key !== key) return { key, dir: first };
      return s.dir === first ? { key, dir: first === "asc" ? "desc" : "asc" } : initialSort?.key === key ? { key, dir: first } : initialSort;
    });

  const activeFilters = (query.trim() ? 1 : 0) + Object.values(filterValues).filter(Boolean).length;
  const reset = () => {
    setQuery("");
    setFilterValues({});
  };
  const toggle = (key: string | number) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  const table = () => {
    const cols = visible.filter((c) => c.csv || c.sort);
    const chosen = picked.length ? shown.filter((r) => picked.includes(rowKey(r))) : shown;
    return { header: cols.map((c) => c.label), body: chosen.map((r) => cols.map((c) => (c.csv ?? c.sort)!(r))) };
  };
  const exportCsv = () => {
    const t = table();
    downloadCsv(exportName ?? id, t.header, t.body);
  };
  const copy = async () => {
    const t = table();
    await navigator.clipboard.writeText([t.header, ...t.body].map((r) => r.map((v) => (v == null ? "" : String(v))).join("\t")).join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const widthStyle = (key: string): CSSProperties | undefined => {
    const w = drag?.key === key ? drag.width : prefs.widths[key];
    return w ? { width: w, minWidth: w, maxWidth: w, overflow: "hidden", textOverflow: "ellipsis" } : undefined;
  };
  const setWidth = (key: string, width: number | null) => {
    const widths = { ...prefs.widths };
    if (width == null) delete widths[key];
    else widths[key] = Math.max(40, Math.min(900, Math.round(width)));
    setPrefs({ ...prefs, widths });
  };
  const resizer = (c: GridColumn<R>) => (
    <span
      className="resizer"
      aria-hidden
      title="Drag to change the width, double-click to reset"
      onDoubleClick={() => setWidth(c.key, null)}
      onPointerDown={(e) => {
        e.preventDefault();
        const el = e.currentTarget;
        const start = el.parentElement!.getBoundingClientRect().width;
        const x = e.clientX;
        el.setPointerCapture(e.pointerId);
        const at = (ev: PointerEvent) => Math.max(40, Math.min(900, start + ev.clientX - x));
        const move = (ev: PointerEvent) => setDrag({ key: c.key, width: at(ev) });
        const up = (ev: PointerEvent) => {
          el.removeEventListener("pointermove", move);
          if (Math.abs(ev.clientX - x) > 2) setWidth(c.key, at(ev));
          setDrag(null);
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up, { once: true });
      }}
    />
  );
  const cellClass = (c: GridColumn<R>, r?: R) =>
    clsx(c.align === "right" && "r", c.priority === 2 && "p2", c.priority === 3 && "p3", r !== undefined && (typeof c.className === "function" ? c.className(r) : c.className));

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || !shown.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = active == null ? 0 : Math.max(0, Math.min(shown.length - 1, active + (e.key === "ArrowDown" ? 1 : -1)));
      setActive(next);
      e.currentTarget.querySelectorAll("tbody tr")[next]?.scrollIntoView({ block: "nearest" });
    } else if (active != null && shown[active]) {
      const href = rowHref?.(shown[active]);
      if (e.key === "Enter" && href) router.push(href);
      if (e.key === "x" && actions.length) toggle(rowKey(shown[active]));
    }
  };

  const hasFilters = Boolean(search || filters.length || toggles.length);
  const count = shown.length === rows.length ? `${rows.length} ${rows.length === 1 ? noun[0] : noun[1]}` : `${shown.length} of ${rows.length} ${noun[1]}`;
  const tools = (
    <div className="no-print flex items-center gap-0.5">
      {columns.length > 3 && (
        <ColumnMenu
          columns={columns}
          hidden={prefs.hidden}
          onChange={(hidden) => setPrefs({ ...prefs, hidden })}
          onReset={() => setPrefs({ hidden: columns.filter((c) => c.defaultHidden).map((c) => c.key), widths: {} })}
        />
      )}
      {hasFilters && (
        <button
          type="button"
          className="icon-btn"
          onClick={() => setDensity(DENSITIES[(DENSITIES.indexOf(density) + 1) % DENSITIES.length])}
          title={`Row height: ${density}`}
          aria-label={`Row height: ${density}. Change`}
        >
          {density === "comfortable" ? <Rows3 className="size-4" /> : <Rows4 className="size-4" />}
        </button>
      )}
      <button type="button" className="icon-btn" onClick={exportCsv} disabled={!shown.length} title="Download the rows shown as CSV" aria-label="Download the rows shown as CSV">
        <Download className="size-4" />
      </button>
    </div>
  );

  return (
    <section className={clsx("min-w-0", level === "primary" && "panel-primary", level === "secondary" && heading && "panel-secondary")}>
      {heading && (
        <PanelHeading
          title={heading.title}
          subtitle={heading.subtitle}
         
          actions={
            <>
              {heading.actions}
              {!hasFilters && tools}
            </>
          }
        />
      )}
      {hasFilters && (
        <div className="flex flex-wrap items-center gap-2 px-[var(--inset,0.75rem)] py-2" role="toolbar" aria-label={`${noun[1]} table tools`}>
          {search && (
            <label className="relative min-w-40 flex-1 sm:max-w-64">
              <span className="sr-only">{search.label}</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" aria-hidden />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={search.placeholder} className="field field-sm w-full pl-8 placeholder:text-fg-3" />
            </label>
          )}
          {filters.map((f) => (
            <select
              key={f.key}
              aria-label={f.label}
              value={filterValues[f.key] ?? ""}
              onChange={(e) => setFilterValues((v) => ({ ...v, [f.key]: e.target.value }))}
              className={clsx("field field-sm max-w-52", filterValues[f.key] && "border-accent text-accent")}
            >
              <option value="">{f.allLabel}</option>
              {options[f.key].map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          ))}
          {toggles.map((t) => (
            <label key={t.key} className="inline-flex h-7 cursor-pointer items-center gap-2 px-1 text-[0.8125rem] text-fg-2">
              <input
                type="checkbox"
                checked={toggleValues[t.key] ?? false}
                onChange={(e) => setToggleValues((v) => ({ ...v, [t.key]: e.target.checked }))}
                className="size-3.5 accent-[var(--color-accent)]"
              />
              {t.label}
            </label>
          ))}
          {activeFilters > 0 && (
            <button type="button" onClick={reset} className="inline-flex h-7 items-center gap-1 rounded px-2 text-[0.8125rem] text-accent hover:bg-accent-dim">
              <X className="size-3.5" aria-hidden /> Clear
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <span className="num text-xs text-fg-3" aria-live="polite">
              {count}
            </span>
            {tools}
          </div>
        </div>
      )}
      {picked.length > 0 && (
        <div className="no-print flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-line bg-selected px-3 py-1.5 text-[0.8125rem]" role="toolbar" aria-label="Selected rows">
          <span className="num font-medium">{picked.length} selected</span>
          {actions.map((a) => {
            const ok = picked.length >= (a.min ?? 1) && picked.length <= (a.max ?? Infinity);
            return ok ? (
              <Link key={a.label} href={`${a.href}${picked.join(",")}`} className="link">
                {a.label}
              </Link>
            ) : (
              <span key={a.label} className="text-fg-3">
                {a.label} ({picked.length < (a.min ?? 1) ? `tick at least ${a.min}` : `${a.max} at most`})
              </span>
            );
          })}
          <button type="button" className="link" onClick={copy}>
            {copied ? "Copied" : "Copy"}
          </button>
          <button type="button" className="link" onClick={exportCsv}>
            CSV
          </button>
          <button type="button" className="link ml-auto" onClick={() => setPicked([])}>
            Clear
          </button>
        </div>
      )}
      <div
        ref={box}
        data-scroll
        className="cq relative overflow-auto focus-visible:-outline-offset-2"
        style={maxHeight ? { maxHeight } : undefined}
        tabIndex={0}
        role="region"
        aria-label={label ?? (typeof heading?.title === "string" ? heading.title : `${noun[1]} table`)}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
      >
        <table className={clsx("table-data", amount && "beams", density !== "default" && density, pinFirst && "pin-first")}>
          <thead>
            <tr>
              {actions.length > 0 && (
                <th scope="col" className="w-8 pr-0!">
                  <span className="sr-only">Select</span>
                </th>
              )}
              {visible.map((c) =>
                c.sort ? (
                  <SortHeader key={c.key} label={c.label} k={c.key} sort={sort} onSort={onSort} align={c.align} title={c.title} className={clsx(cellClass(c), amount?.key === c.key && "carried")} style={widthStyle(c.key)}>
                    {resizer(c)}
                  </SortHeader>
                ) : (
                  <th key={c.key} scope="col" className={cellClass(c)} title={c.title} style={widthStyle(c.key)}>
                    {c.label}
                    {resizer(c)}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => {
              const key = rowKey(r);
              const on = picked.includes(key);
              return (
                <tr key={key} aria-selected={actions.length ? on : undefined} data-active={i === active || undefined} style={beamOf(r, i)} className={clsx(rowHref?.(r) && "row-link", rowClass?.(r))}>
                  {actions.length > 0 && (
                    <td className="w-8 pr-0!">
                      <label className="-my-1 -ml-1 grid size-6 cursor-pointer place-items-center"><input type="checkbox" checked={on} onChange={() => toggle(key)} aria-label="Select row" className="block size-3.5 accent-[var(--color-accent)]" /></label>
                    </td>
                  )}
                  {visible.map((c) => (
                    <td key={c.key} className={clsx(cellClass(c, r), amount?.key === c.key && "carried")} style={widthStyle(c.key)}>
                      {c.render(r)}
                    </td>
                  ))}
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={visible.length + (actions.length ? 1 : 0)} className="py-4 text-fg-3">
                  {empty}{" "}
                  {activeFilters > 0 && (
                    <button type="button" onClick={reset} className="link">
                      Clear search and filters
                    </button>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {source && <p className="px-[var(--inset,0.75rem)] pb-2 pt-1.5 text-[0.6875rem] leading-4 text-fg-3">{source}</p>}
    </section>
  );
}

function ColumnMenu<R>({ columns, hidden, onChange, onReset }: { columns: GridColumn<R>[]; hidden: string[]; onChange: (h: string[]) => void; onReset: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const hideable = columns.filter((c) => !c.locked);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={menuId} title="Choose columns" aria-label="Choose columns" className={clsx("icon-btn", open && "bg-elevated text-fg")}>
        <Columns3 className="size-4" />
      </button>
      {open && (
        <div id={menuId} className="menu-pop absolute right-0 top-8 z-20 max-h-80 w-56 overflow-y-auto rounded border border-line-strong bg-panel p-1 shadow-[var(--shadow-raised)]" role="group" aria-label="Visible columns">
          {hideable.map((c) => {
            const on = !hidden.includes(c.key);
            return (
              <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-[0.8125rem] hover:bg-elevated">
                <input type="checkbox" checked={on} onChange={() => onChange(on ? [...hidden, c.key] : hidden.filter((k) => k !== c.key))} className="size-3.5 accent-[var(--color-accent)]" />
                {c.label}
              </label>
            );
          })}
          <button type="button" onClick={onReset} className="mt-1 w-full border-t border-line px-2 py-1.5 text-left text-[0.8125rem] text-accent hover:bg-elevated">
            Reset columns and widths
          </button>
        </div>
      )}
    </div>
  );
}
