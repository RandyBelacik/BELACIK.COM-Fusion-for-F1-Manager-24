"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { FolderOpen, PanelLeft } from "lucide-react";
import clsx from "clsx";
import { buttonClass } from "@/components/ui/misc";
import { fmtDate } from "@/lib/format";
import { tablesRead } from "@/ingestion/registry/lineage";
import { DOMAINS, SCOPE_LABEL, type Domain } from "@/ingestion/registry/types";
import { ChangesView } from "./changes-view";
import { FieldsView } from "./fields-view";
import { FieldInspector, RecordInspector } from "./inspector";
import { RecordsView, type SelectedRow } from "./records-view";
import { SaveOutline, type OutlineItem } from "./save-outline";
import { SavePicker } from "./save-picker";
import { SqlView } from "./sql-view";
import { StatusMark } from "./status";
import { TableTree } from "./table-tree";
import { useColumnLabels, useExplorer, type Explorer, type ExplorerTab } from "./use-explorer";

const DEV_KEY = "fusion:developer";
const DEV_EVENT = "fusion:developer-changed";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(DEV_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(DEV_EVENT, cb);
  };
};
const readDev = () => {
  try {
    return localStorage.getItem(DEV_KEY) === "1";
  } catch {
    return false;
  }
};

export function Explorer({ imported, outline }: { imported: Record<string, number>; outline: OutlineItem[] }) {
  const x = useExplorer(imported);
  const { loc, go, save, tables, registry } = x;
  const developer = useSyncExternalStore(subscribe, readDev, () => false);
  const [picking, setPicking] = useState(false);
  // Undecided: shown beside the records on wide screens, hidden on narrow ones.
  const [tree, setTree] = useState<boolean | null>(null);
  const [row, setRow] = useState<{ key: string; row: SelectedRow } | null>(null);
  const table = tables.find((t) => t.name === loc.table);
  const labels = useColumnLabels(x, table);
  // The address names the opened record by its row id. A table without row ids keeps its record in memory only.
  const rowKey = `${save?.sha256}|${loc.state}|${loc.table}`;
  const held = row?.key === rowKey ? row.row : null;
  const selected = held && held.id === loc.record ? held : null;
  const { worker } = x;
  const missing = table && loc.record != null && held?.id !== loc.record ? loc.record : null;
  useEffect(() => {
    if (missing == null || !loc.table) return;
    let live = true;
    worker()
      .call("rows", { state: loc.state, query: { table: loc.table, rowid: missing } })
      .then((r) => live && r.rows[0] && setRow({ key: rowKey, row: { columns: r.columns, values: r.rows[0], id: missing } }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [worker, missing, loc.state, loc.table, rowKey]);

  if (!save || picking) {
    return (
      <div className="space-y-6">
        <div className="panel">
          <SavePicker x={x} onClose={() => setPicking(false)} />
        </div>
        <SaveOutline items={outline} />
      </div>
    );
  }
  const tab: ExplorerTab = loc.tab === "sql" && !developer ? "records" : loc.tab;
  const tabs: { id: ExplorerTab; label: string }[] = [
    { id: "records", label: "Records" },
    { id: "fields", label: "Fields" },
    { id: "changes", label: "Changes" },
    ...(developer ? [{ id: "sql" as const, label: "SQL" }] : []),
  ];
  const reg = table ? registry[table.name] : undefined;
  const select = (name: string, field?: string) => {
    if (!window.matchMedia("(min-width: 64rem)").matches) setTree(false);
    go({ table: name, field: field ?? null, tab: tab === "sql" ? "records" : tab });
  };
  const inspecting = table && (loc.field && table.columns.some((c) => c.name === loc.field) ? "field" : selected ? "record" : null);
  return (
    <div className="flex h-[calc(100dvh-9.5rem)] min-h-[560px] flex-col overflow-hidden rounded border border-line bg-panel">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-bg-2 px-3 py-2">
        <button type="button" className="icon-btn" aria-label="List of tables" title="Show or hide the list of tables" aria-expanded={tree ?? undefined} onClick={() => setTree((v) => !(v ?? window.matchMedia("(min-width: 64rem)").matches))}>
          <PanelLeft className="size-4" />
        </button>
        <button type="button" onClick={() => setPicking(true)} className="flex min-w-0 items-center gap-2 text-[13px] font-medium hover:underline" title="Open another save">
          <FolderOpen className="size-4 shrink-0 text-fg-3" aria-hidden />
          <span className="max-w-56 truncate">{save.filename}</span>
        </button>
        <label className="flex items-center gap-2 text-xs text-fg-3">
          State
          <select value={loc.state} onChange={(e) => go({ state: Number(e.target.value) })} className="field field-sm num">
            {save.states.map((s) => (
              <option key={s.index} value={s.index}>
                {s.date ? fmtDate(s.date) : `Database ${s.index + 1}`} ({s.rows.toLocaleString("en-GB")} rows)
              </option>
            ))}
          </select>
        </label>
        {!save.stored && <span className="text-xs text-warn">Not kept: reopen the file after leaving this page</span>}
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-fg-2" title="Adds declared types and a read-only SQL console">
          <input
            type="checkbox"
            checked={developer}
            className="size-3.5 accent-[var(--color-accent)]"
            onChange={(e) => {
              try {
                localStorage.setItem(DEV_KEY, e.target.checked ? "1" : "0");
              } catch {
                // storage disabled: the mode cannot be remembered
              }
              window.dispatchEvent(new Event(DEV_EVENT));
            }}
          />
          Developer mode
        </label>
      </div>
      <div className="relative flex min-h-0 flex-1">
        <div className={clsx("w-72 shrink-0 border-r border-line bg-panel", tree === false ? "hidden" : tree ? "max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-20 max-lg:shadow-[var(--shadow-raised)]" : "max-lg:hidden")}>
          <TableTree tables={tables} registry={registry} selected={loc.table} onSelect={select} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          {table ? (
            <>
              <div className="border-b border-line px-3 pt-2.5">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <h2 className="font-mono text-[15px] font-medium">{table.name}</h2>
                  <StatusMark status={reg?.status ?? "not_investigated"} />
                  <span className="text-xs text-fg-3">
                    {reg ? `${DOMAINS[reg.domain]}, ${SCOPE_LABEL[reg.scope].toLowerCase()}, ${reg.grain}` : "Not described yet"}
                  </span>
                </div>
                {reg?.summary && <p className="mt-0.5 text-[13px] text-fg-2">{reg.summary}</p>}
                {reg?.note && <p className="mt-0.5 text-xs text-fg-3">{reg.note}</p>}
                {reg?.personal && <p className="mt-0.5 text-xs text-warn">May hold text you typed in the game, such as your name.</p>}
                <Tabs tabs={tabs} value={tab} onChange={(t) => go({ tab: t })} />
              </div>
              <div className="min-h-0 flex-1" role="tabpanel" aria-label={tabs.find((t) => t.id === tab)?.label}>
                {tab === "records" && (
                  <RecordsView
                    key={`${save.sha256}|${loc.state}|${table.name}`}
                    x={x}
                    table={table}
                    labels={labels}
                    selected={selected}
                    onSelect={(r) => {
                      setRow(r && { key: rowKey, row: r });
                      if ((r?.id ?? null) !== loc.record || loc.field) go({ record: r?.id ?? null, field: null });
                    }}
                    onField={(f) => go({ field: f })}
                  />
                )}
                {tab === "fields" && <FieldsView x={x} table={table} developer={developer} onField={(f) => go({ field: f })} />}
                {tab === "changes" && <ChangesView x={x} table={table} labels={labels} />}
                {tab === "sql" && <SqlView x={x} table={table.name} />}
              </div>
            </>
          ) : (
            <Start x={x} onSelect={select} />
          )}
        </div>
        {inspecting && table && (
          <div className="w-80 shrink-0 border-l border-line bg-panel max-xl:absolute max-xl:inset-y-0 max-xl:right-0 max-xl:z-20 max-xl:shadow-[var(--shadow-raised)]">
            {inspecting === "field" ? (
              <FieldInspector x={x} table={table} labels={labels} field={loc.field!} onClose={() => go({ field: null })} />
            ) : (
              <RecordInspector x={x} table={table} labels={labels} row={selected!} onClose={() => {
                setRow(null);
                if (loc.record != null) go({ record: null });
              }} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Tabs({ tabs, value, onChange }: { tabs: { id: ExplorerTab; label: string }[]; value: ExplorerTab; onChange: (t: ExplorerTab) => void }) {
  return (
    <div role="tablist" aria-label="Views of this table" className="mt-1.5 flex gap-4">
      {tabs.map((t, i) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === value}
          tabIndex={t.id === value ? 0 : -1}
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => {
            const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!d) return;
            const next = tabs[(i + d + tabs.length) % tabs.length];
            onChange(next.id);
            (e.currentTarget.parentElement?.children[tabs.indexOf(next)] as HTMLElement | undefined)?.focus();
          }}
          className={clsx("-mb-px border-b-2 pb-1.5 text-[13px]", t.id === value ? "border-accent font-medium text-fg" : "border-transparent text-fg-3 hover:text-fg")}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Shown before a table is chosen: what the file holds, by subject. */
function Start({ x, onSelect }: { x: Explorer; onSelect: (table: string) => void }) {
  const { tables, registry, save } = x;
  const groups = useMemo(() => {
    const used = tablesRead();
    const m = new Map<Domain | "other", { tables: number; rows: number; fields: number; read: number; largest?: { name: string; rows: number } }>();
    for (const t of tables) {
      const d = registry[t.name]?.domain ?? "other";
      const g = m.get(d) ?? m.set(d, { tables: 0, rows: 0, fields: 0, read: 0 }).get(d)!;
      g.tables++;
      g.rows += t.rows;
      g.fields += t.columns.length;
      if (used.has(t.name)) g.read++;
      if (t.rows > (g.largest?.rows ?? 0)) g.largest = { name: t.name, rows: t.rows };
    }
    const order = [...Object.keys(DOMAINS), "other"];
    return [...m].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  }, [tables, registry]);
  return (
    <div className="h-full overflow-auto p-4">
      <h2 className="text-[15px] font-semibold">What this save holds</h2>
      <p className="mt-1 max-w-2xl text-[13px] leading-5 text-fg-2">
        {tables.length} tables with {tables.reduce((n, t) => n + t.columns.length, 0).toLocaleString("en-GB")} fields and {tables.reduce((n, t) => n + t.rows, 0).toLocaleString("en-GB")} rows in this state.
        {save && save.states.length > 1 && ` The file contains ${save.states.length} dated states of the career; switch between them above, or compare them under Changes.`}
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="table-data compact max-w-4xl">
          <thead>
            <tr>
              <th>Subject</th>
              <th className="r">Tables</th>
              <th className="r">Read by Fusion</th>
              <th className="r">Fields</th>
              <th className="r">Rows</th>
              <th>Largest table</th>
            </tr>
          </thead>
          <tbody>
            {groups.map(([d, g]) => (
              <tr key={d}>
                <td>{d === "other" ? "Not described yet" : DOMAINS[d]}</td>
                <td className="r num">{g.tables}</td>
                <td className="r num text-fg-2">{g.read}</td>
                <td className="r num text-fg-2">{g.fields.toLocaleString("en-GB")}</td>
                <td className="r num text-fg-2">{g.rows.toLocaleString("en-GB")}</td>
                <td>
                  {g.largest && (
                    <button type="button" onClick={() => onSelect(g.largest!.name)} className="font-mono text-[11px] text-accent hover:underline">
                      {g.largest.name}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className={`${buttonClass("secondary", "sm")} mt-4`} onClick={() => onSelect("Races_Results")}>
        Start with race results
      </button>
    </div>
  );
}
