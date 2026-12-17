"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Columns3, Download, Rows3, Rows4, Search, X } from "lucide-react";
import clsx from "clsx";
import { compareValues, SortHeader, type SortDir } from "./sortable";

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
  className?: string;
  /** The identifying column cannot be hidden. */
  locked?: boolean;
  defaultHidden?: boolean;
};

export type GridFilter<R> = { key: string; label: string; allLabel: string; value: (r: R) => string | null };
export type GridToggle<R> = { key: string; label: string; test: (r: R) => boolean; defaultOn?: boolean };

type Density = "comfortable" | "compact";
type Prefs = { hidden: string[]; density: Density };

/**
 * Data grid used for the long, browsable lists (drivers, constructors, driver market).
 * Toolbar: search, select filters, toggles, row count, column chooser, row density and CSV export of
 * exactly the rows and columns on screen. Column and density choices are remembered per grid in
 * localStorage. The body scrolls inside the panel so the header stays visible.
 */
export function DataGrid<R>({
  id,
  rows,
  columns,
  rowKey,
  initialSort,
  tiebreak,
  search,
  filters = [],
  toggles = [],
  noun,
  exportName,
  empty = "No rows match these filters.",
  maxHeight = "min(72vh, 960px)",
}: {
  /** Stable id: storage key for preferences and file name stem. */
  id: string;
  rows: R[];
  columns: GridColumn<R>[];
  rowKey: (r: R) => string | number;
  initialSort: { key: string; dir: SortDir };
  tiebreak?: (a: R, b: R) => number;
  search?: { label: string; placeholder: string; text: (r: R) => string };
  filters?: GridFilter<R>[];
  toggles?: GridToggle<R>[];
  noun: [singular: string, plural: string];
  exportName?: string;
  empty?: string;
  maxHeight?: string;
}) {
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [toggleValues, setToggleValues] = useState<Record<string, boolean>>(() => Object.fromEntries(toggles.map((t) => [t.key, t.defaultOn ?? false])));
  const [sort, setSort] = useState(initialSort);
  const [prefs, setPrefs] = usePrefs(`grid:${id}`, { hidden: columns.filter((c) => c.defaultHidden).map((c) => c.key), density: "comfortable" });

  const options = useMemo(
    () => Object.fromEntries(filters.map((f) => [f.key, [...new Set(rows.map(f.value).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b))])),
    [filters, rows],
  );

  const visible = columns.filter((c) => c.locked || !prefs.hidden.includes(c.key));
  const sortCol = columns.find((c) => c.key === sort.key);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = rows.filter(
      (r) =>
        (!q || !search || search.text(r).toLowerCase().includes(q)) &&
        filters.every((f) => !filterValues[f.key] || f.value(r) === filterValues[f.key]) &&
        toggles.every((t) => !toggleValues[t.key] || t.test(r)),
    );
    if (sortCol?.sort) {
      const get = sortCol.sort;
      out.sort((a, b) => compareValues(get(a), get(b), sort.dir) || (tiebreak ? tiebreak(a, b) : 0));
    }
    return out;
  }, [rows, query, search, filters, filterValues, toggles, toggleValues, sortCol, sort.dir, tiebreak]);

  const onSort = (key: string) =>
    setSort((s) => {
      if (s.key === key) return { key, dir: s.dir === "asc" ? "desc" : "asc" };
      const col = columns.find((c) => c.key === key);
      return { key, dir: col?.firstDir ?? (col?.align === "right" ? "desc" : "asc") };
    });

  const activeFilters = (query.trim() ? 1 : 0) + Object.values(filterValues).filter(Boolean).length;
  const reset = () => {
    setQuery("");
    setFilterValues({});
  };

  const exportCsv = () => {
    const cols = visible.filter((c) => c.csv || c.sort);
    const lines = [cols.map((c) => csvCell(c.label)), ...shown.map((r) => cols.map((c) => csvCell((c.csv ?? c.sort)!(r))))].map((l) => l.join(","));
    const blob = new Blob([`\ufeff${lines.join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${exportName ?? id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const control = "field";
  return (
    <div>
      <div
        className="flex flex-wrap items-center gap-2 border-b border-line bg-[linear-gradient(180deg,#fff,#fbfaf9)] px-3 py-2.5"
        role="toolbar"
        aria-label={`${noun[1]} table tools`}
      >
        {search && (
          <label className="relative min-w-48 flex-1 sm:max-w-72">
            <span className="sr-only">{search.label}</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={search.placeholder}
              className={clsx(control, "w-full pl-8 placeholder:text-fg-3")}
            />
          </label>
        )}
        {filters.map((f) => (
          <select
            key={f.key}
            aria-label={f.label}
            value={filterValues[f.key] ?? ""}
            onChange={(e) => setFilterValues((v) => ({ ...v, [f.key]: e.target.value }))}
            className={clsx(control, filterValues[f.key] && "border-accent text-accent")}
          >
            <option value="">{f.allLabel}</option>
            {options[f.key].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ))}
        {toggles.map((t) => (
          <label key={t.key} className="inline-flex h-8 cursor-pointer items-center gap-2 px-1 text-[13px] text-fg-2">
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
          <button type="button" onClick={reset} className="inline-flex h-8 items-center gap-1 rounded px-2 text-[13px] text-accent hover:bg-accent-dim">
            <X className="size-3.5" aria-hidden /> Clear
          </button>
        )}
        <div className="ml-auto flex items-center gap-1">
          <span className="mr-2 text-xs text-fg-3 num" aria-live="polite">
            {shown.length === rows.length ? `${rows.length} ${rows.length === 1 ? noun[0] : noun[1]}` : `${shown.length} of ${rows.length} ${noun[1]}`}
          </span>
          <ColumnMenu
            columns={columns}
            hidden={prefs.hidden}
            onChange={(hidden) => setPrefs({ ...prefs, hidden })}
            onReset={() => setPrefs({ ...prefs, hidden: columns.filter((c) => c.defaultHidden).map((c) => c.key) })}
          />
          <IconButton
            label={prefs.density === "compact" ? "Comfortable rows" : "Compact rows"}
            onClick={() => setPrefs({ ...prefs, density: prefs.density === "compact" ? "comfortable" : "compact" })}
          >
            {prefs.density === "compact" ? <Rows3 className="size-4" /> : <Rows4 className="size-4" />}
          </IconButton>
          <IconButton label="Download the rows shown as CSV" onClick={exportCsv} disabled={!shown.length}>
            <Download className="size-4" />
          </IconButton>
        </div>
      </div>
      <div className="overflow-auto" style={{ maxHeight }}>
        <table className={clsx("table-data", prefs.density === "compact" && "compact")}>
          <thead>
            <tr>
              {visible.map((c) =>
                c.sort ? (
                  <SortHeader key={c.key} label={c.label} k={c.key} sort={sort} onSort={onSort} align={c.align} title={c.title} />
                ) : (
                  <th key={c.key} className={clsx(c.align === "right" && "r")} title={c.title}>
                    {c.label}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={rowKey(r)}>
                {visible.map((c) => (
                  <td key={c.key} className={clsx(c.align === "right" && "r", c.className)}>
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={visible.length} className="py-10 text-center text-fg-3">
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
    </div>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="inline-flex size-8 items-center justify-center rounded text-fg-2 hover:bg-elevated hover:text-fg disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function ColumnMenu<R>({
  columns,
  hidden,
  onChange,
  onReset,
}: {
  columns: GridColumn<R>[];
  hidden: string[];
  onChange: (h: string[]) => void;
  onReset: () => void;
}) {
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
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={menuId}
        title="Choose columns"
        aria-label="Choose columns"
        className={clsx("inline-flex size-8 items-center justify-center rounded text-fg-2 hover:bg-elevated hover:text-fg", open && "bg-elevated text-fg")}
      >
        <Columns3 className="size-4" />
      </button>
      {open && (
        <div
          id={menuId}
          className="menu-pop absolute right-0 top-9 z-20 w-56 rounded-md border border-line bg-panel p-1 shadow-[var(--shadow-raised)]"
          role="group"
          aria-label="Visible columns"
        >
          <p className="px-2 pb-1 pt-1.5 text-xs font-semibold text-fg-2">Columns</p>
          {hideable.map((c) => {
            const on = !hidden.includes(c.key);
            return (
              <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] hover:bg-elevated">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => onChange(on ? [...hidden, c.key] : hidden.filter((k) => k !== c.key))}
                  className="size-3.5 accent-[var(--color-accent)]"
                />
                {c.label}
              </label>
            );
          })}
          <div className="mt-1 border-t border-line pt-1">
            <button type="button" onClick={onReset} className="w-full rounded px-2 py-1.5 text-left text-[13px] text-accent hover:bg-elevated">
              Reset to default
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function csvCell(v: Primitive): string {
  if (v == null) return "";
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

const PREFS_EVENT = "fusion:prefs";
/** Fallback when localStorage is unavailable (private mode, disabled storage). */
const memory = new Map<string, string>();
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(PREFS_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(PREFS_EVENT, cb);
  };
};

/** Preferences in localStorage, read without a hydration mismatch (server snapshot = defaults). */
function usePrefs(key: string, fallback: Prefs): [Prefs, (p: Prefs) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key) ?? memory.get(key) ?? null;
      } catch {
        return memory.get(key) ?? null;
      }
    },
    () => null,
  );
  const fallbackJson = JSON.stringify(fallback);
  const value = useMemo<Prefs>(() => {
    const base = JSON.parse(fallbackJson) as Prefs;
    if (!raw) return base;
    try {
      const p = JSON.parse(raw) as Partial<Prefs>;
      return {
        hidden: Array.isArray(p.hidden) ? p.hidden.filter((k): k is string => typeof k === "string") : base.hidden,
        density: p.density === "compact" ? "compact" : "comfortable",
      };
    } catch {
      return base;
    }
  }, [raw, fallbackJson]);
  const set = (p: Prefs) => {
    const json = JSON.stringify(p);
    memory.set(key, json);
    try {
      localStorage.setItem(key, json);
    } catch {
      // storage disabled: the in-memory copy lasts until the page is reloaded
    }
    window.dispatchEvent(new Event(PREFS_EVENT));
  };
  return [value, set];
}
