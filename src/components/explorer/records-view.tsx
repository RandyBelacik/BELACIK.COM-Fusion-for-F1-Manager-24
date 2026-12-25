"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import clsx from "clsx";
import type { RawTable } from "@/ingestion/browser/explorer-protocol";
import type { RawFilter, RawRows, RawRowsQuery, RawValue } from "@/ingestion/raw/explorer";
import { columnEntry } from "@/ingestion/registry";
import { downloadCsv } from "@/lib/csv";
import { converted, isNumeric, rawText } from "./format";
import { searchIds, withNames } from "./name-match";
import { StatusMark } from "./status";
import { labelOf, type Explorer } from "./use-explorer";

const PAGE = 100;
const OPS: { op: RawFilter["op"]; label: string; bare?: boolean }[] = [
  { op: "eq", label: "is" },
  { op: "ne", label: "is not" },
  { op: "gt", label: "greater than" },
  { op: "lt", label: "less than" },
  { op: "contains", label: "contains" },
  { op: "null", label: "is null", bare: true },
  { op: "notnull", label: "is not null", bare: true },
];

export type SelectedRow = { columns: string[]; values: RawValue[]; id: number | null };

/** Rows of one raw table: stored values first, with names and converted units beside them. */
export function RecordsView({ x, table, labels, selected, onSelect, onField }: { x: Explorer; table: RawTable; labels: Record<string, Record<string, string>>; selected: SelectedRow | null; onSelect: (r: SelectedRow | null) => void; onField: (name: string) => void }) {
  const { loc, go, worker, save, registry } = x;
  const [sort, setSort] = useState<{ column: string; dir: "asc" | "desc" } | null>(null);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState(loc.search);
  // The address follows the field after a pause in typing, and the field follows the address (back button, bookmark).
  const [seen, setSeen] = useState(loc.search);
  if (seen !== loc.search) {
    setSeen(loc.search);
    setSearch(loc.search);
  }
  useEffect(() => {
    if (search === loc.search) return;
    const timer = setTimeout(() => go({ search }, "replace"), 300);
    return () => clearTimeout(timer);
  }, [search, loc.search, go]);
  const [data, setData] = useState<RawRows | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reg = registry[table.name];
  // Names are matched here, because the save stores ids; the query then asks for the values and those ids.
  const queryKey = JSON.stringify({ search, filters: withNames(labels, loc.filters), searchIds: search ? searchIds(labels, search) : [] });

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      worker()
        .call("rows", { state: loc.state, query: { table: table.name, limit: PAGE, offset: page * PAGE, sort, ...(JSON.parse(queryKey) as Pick<RawRowsQuery, "search" | "filters" | "searchIds">) } })
        .then(
          (r) => {
            if (!live) return;
            setData(r);
            setError(null);
          },
          (e: Error) => live && setError(e.message),
        );
    }, 80);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [worker, save?.sha256, loc.state, table.name, page, sort, queryKey]);

  const setFilters = (filters: RawFilter[]) => {
    setPage(0);
    go({ filters });
  };
  const exportRows = async () => {
    const all: RawValue[][] = [];
    for (let offset = 0; offset < 100_000; offset += 500) {
      const r = await worker().call("rows", { state: loc.state, query: { table: table.name, limit: 500, offset, sort, ...(JSON.parse(queryKey) as Pick<RawRowsQuery, "search" | "filters" | "searchIds">) } });
      all.push(...r.rows);
      if (all.length >= r.total) break;
    }
    downloadCsv(table.name, table.columns.map((c) => c.name), all);
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
          aria-label="Search the values of this table"
          placeholder="Value or name"
          className="field field-sm w-44"
        />
        <FilterForm key={table.name} table={table} onAdd={(f) => setFilters([...loc.filters, f])} />
        {loc.filters.map((f, i) => (
          <span key={i} className="inline-flex h-7 items-center gap-1.5 rounded-sm border border-accent/50 bg-accent-dim pl-2 pr-1 text-xs text-fg">
            <span className="font-mono text-[0.6875rem]">{f.column}</span>
            <span className="text-fg-3">{OPS.find((o) => o.op === f.op)?.label}</span>
            {f.value !== undefined && f.op !== "null" && f.op !== "notnull" && (
              <span className="num">
                {rawText(f.value)} <span className="text-fg-3">{labelOf(labels, f.column, f.value)}</span>
              </span>
            )}
            <button type="button" aria-label={`Remove the filter on ${f.column}`} onClick={() => setFilters(loc.filters.filter((_, j) => j !== i))} className="rounded-sm p-0.5 text-fg-3 hover:bg-elevated hover:text-fg">
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        <div className="ml-auto flex items-center gap-1 text-xs text-fg-3">
          <span className="num mr-1" aria-live="polite">
            {data ? (data.total ? `${(page * PAGE + 1).toLocaleString("en-GB")}–${Math.min(data.total, (page + 1) * PAGE).toLocaleString("en-GB")} of ${data.total.toLocaleString("en-GB")}` : "No rows") : "…"}
          </span>
          <button type="button" aria-label="Previous rows" disabled={page === 0} onClick={() => setPage(page - 1)} className="icon-btn">
            <ChevronLeft className="size-4" />
          </button>
          <button type="button" aria-label="Next rows" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} className="icon-btn">
            <ChevronRight className="size-4" />
          </button>
          <button type="button" aria-label="Download these rows as CSV" title="Download these rows as CSV" disabled={!data?.total} onClick={() => void exportRows()} className="icon-btn">
            <Download className="size-4" />
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="border-b border-line px-3 py-2 text-xs text-neg">
          {error}
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-auto" tabIndex={0} role="region" aria-label={`Rows of ${table.name}`}>
        <table className="table-data compact raw-table">
          <thead>
            <tr>
              {table.columns.map((c) => {
                const on = sort?.column === c.name;
                const Icon = sort?.dir === "asc" ? ArrowUp : ArrowDown;
                return (
                  <th key={c.name} aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={clsx(isNumeric(c.type) && "r", loc.field === c.name && "text-accent!")}>
                    <span className="inline-flex items-center gap-1.5">
                      <StatusMark status={columnEntry(reg, c.name).status} />
                      <button type="button" title={columnEntry(reg, c.name).meaning ?? "Show this field"} onClick={() => onField(c.name)} className="font-mono text-[0.6875rem] hover:underline">
                        {c.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Sort by ${c.name}`}
                        onClick={() => {
                          setPage(0);
                          setSort(on && sort.dir === "asc" ? null : { column: c.name, dir: on ? "asc" : "desc" });
                        }}
                        className={clsx("rounded-sm p-0.5 hover:bg-line", on ? "text-accent" : "text-fg-3 opacity-50 hover:opacity-100")}
                      >
                        <Icon className="size-3" />
                      </button>
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((r, i) => {
              const on = selected != null && selected.values.length === r.length && selected.values.every((v, j) => v === r[j]);
              return (
                <tr
                  key={`${page}-${data.ids[i] ?? i}`}
                  aria-selected={on}
                  tabIndex={0}
                  onClick={() => onSelect(on ? null : { columns: data.columns, values: r, id: data.ids[i] })}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    onSelect(on ? null : { columns: data.columns, values: r, id: data.ids[i] });
                  }}
                  className="cursor-pointer"
                >
                  {r.map((v, j) => {
                    const c = table.columns[j];
                    const name = labelOf(labels, c.name, v) ?? converted(v, columnEntry(reg, c.name).unit);
                    return (
                      <td key={c.name} className={clsx(typeof v === "number" && "r")}>
                        {v === null ? (
                          <span className="italic text-fg-3">null</span>
                        ) : (
                          <span className="inline-flex max-w-80 items-baseline gap-1.5">
                            <span className="num truncate" title={rawText(v)}>
                              {rawText(v) || <span className="italic text-fg-3">empty text</span>}
                            </span>
                            {name && <span className="truncate text-fg-3">{name}</span>}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        {data && !data.total && <p className="px-4 py-10 text-center text-[0.8125rem] text-fg-3">{table.rows ? "No row matches these conditions." : "This table exists in the save but holds no rows."}</p>}
      </div>
    </div>
  );
}

function FilterForm({ table, onAdd }: { table: RawTable; onAdd: (f: RawFilter) => void }) {
  const [column, setColumn] = useState(table.columns[0]?.name ?? "");
  const [op, setOp] = useState<RawFilter["op"]>("eq");
  const [value, setValue] = useState("");
  const bare = OPS.find((o) => o.op === op)?.bare;
  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (!bare && value === "") return;
        const n = Number(value);
        onAdd({ column, op, ...(bare ? {} : { value: op !== "contains" && value.trim() !== "" && !Number.isNaN(n) ? n : value }) });
        setValue("");
      }}
    >
      <select aria-label="Field to filter" value={column} onChange={(e) => setColumn(e.target.value)} className="field field-sm max-w-36 font-mono">
        {table.columns.map((c) => (
          <option key={c.name}>{c.name}</option>
        ))}
      </select>
      <select aria-label="Condition" value={op} onChange={(e) => setOp(e.target.value as RawFilter["op"])} className="field field-sm">
        {OPS.map((o) => (
          <option key={o.op} value={o.op}>
            {o.label}
          </option>
        ))}
      </select>
      {!bare && <input aria-label="Value" value={value} onChange={(e) => setValue(e.target.value)} className="field field-sm w-24" />}
      <button type="submit" className="h-7 rounded border border-line-strong bg-elevated px-2 text-xs font-medium text-fg hover:border-control">
        Filter
      </button>
    </form>
  );
}
