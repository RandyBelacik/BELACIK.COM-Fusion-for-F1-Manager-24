"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import clsx from "clsx";
import type { RawTable } from "@/ingestion/browser/explorer-protocol";
import { tablesRead } from "@/ingestion/registry/lineage";
import { DOMAINS, FIELD_STATUSES, STATUS_LABEL, type Domain, type FieldStatus, type Registry } from "@/ingestion/registry/types";
import { StatusMark } from "./status";

type Scope = "all" | "used" | "unused" | "empty" | FieldStatus;
/** American spelling and everyday words for terms the meanings write differently. */
const SPELLING: Record<string, string> = { tire: "tyre", tires: "tyre", tyres: "tyre", color: "colour", money: "balance", wage: "salary", wages: "salary", drivers: "driver", teams: "team", sponsors: "sponsor" };
type Hit = { table: RawTable; fields: string[] };

/** Every table of the open save grouped by subject. The search covers table names, field names and meanings. */
export function TableTree({ tables, registry, selected, onSelect }: { tables: RawTable[]; registry: Registry; selected: string | null; onSelect: (table: string, field?: string) => void }) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const q = useDeferredValue(query.trim().toLowerCase());
  const used = useMemo(() => tablesRead(), []);

  const groups = useMemo(() => {
    const words = q.split(/\s+/).filter(Boolean).map((w) => SPELLING[w] ?? w);
    const match = (text: string) => words.every((w) => text.toLowerCase().includes(w));
    const out = new Map<Domain | "other", Hit[]>();
    for (const t of tables) {
      const reg = registry[t.name];
      if (scope === "empty" ? t.rows > 0 : scope !== "all" && t.rows === 0) continue;
      if (scope === "used" && !used.has(t.name)) continue;
      if (scope === "unused" && used.has(t.name)) continue;
      if ((FIELD_STATUSES as readonly string[]).includes(scope) && !t.columns.some((c) => (reg?.columns[c.name]?.status ?? "not_investigated") === scope)) continue;
      let fields: string[] = [];
      if (words.length) {
        const own = match(`${t.name} ${reg?.summary ?? ""}`);
        fields = t.columns.filter((c) => match(`${t.name} ${c.name} ${reg?.columns[c.name]?.meaning ?? ""}`)).map((c) => c.name);
        if (!own && !fields.length) continue;
        if (own && fields.length === t.columns.length) fields = [];
      }
      const d = reg?.domain ?? "other";
      (out.get(d) ?? out.set(d, []).get(d)!).push({ table: t, fields });
    }
    const order = [...Object.keys(DOMAINS), "other"];
    return [...out].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  }, [tables, registry, q, scope, used]);

  const shown = groups.reduce((n, [, h]) => n + h.length, 0);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 border-b border-line p-3">
        <label className="relative block">
          <span className="sr-only">Search tables and fields</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Table, field or meaning" className="field w-full pl-8" />
        </label>
        <div className="flex items-center gap-2">
          <select aria-label="Show tables" value={scope} onChange={(e) => setScope(e.target.value as Scope)} className="field field-sm min-w-0 flex-1">
            <option value="all">All tables</option>
            <option value="used">Read by Fusion</option>
            <option value="unused">Has data, not read by Fusion</option>
            <option value="empty">Empty in this save</option>
            {FIELD_STATUSES.map((s) => (
              <option key={s} value={s}>
                Has {STATUS_LABEL[s].toLowerCase()} fields
              </option>
            ))}
          </select>
          <span className="num shrink-0 text-xs text-fg-3" aria-live="polite">
            {shown} of {tables.length}
          </span>
        </div>
      </div>
      <nav aria-label="Save tables" className="min-h-0 flex-1 overflow-y-auto py-1">
        {groups.map(([domain, hits]) => {
          const open = q !== "" || !closed.has(domain);
          return (
            <section key={domain}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setClosed((c) => (c.has(domain) ? new Set([...c].filter((x) => x !== domain)) : new Set([...c, domain])))}
                className="flex h-7 w-full items-center gap-1.5 px-2 text-left text-xs font-medium text-fg-2 hover:text-fg"
              >
                <ChevronRight className={clsx("size-3.5 text-fg-3", open && "rotate-90")} aria-hidden />
                {domain === "other" ? "Not described yet" : DOMAINS[domain]}
                <span className="num ml-auto pr-1 font-normal text-fg-3">{hits.length}</span>
              </button>
              {open && (
                <ul>
                  {hits.map(({ table: t, fields }) => (
                    <li key={t.name}>
                      <button
                        type="button"
                        aria-current={t.name === selected || undefined}
                        onClick={() => onSelect(t.name)}
                        title={registry[t.name]?.summary}
                        className={clsx(
                          "relative flex h-7 w-full items-center gap-2 pl-7 pr-3 text-left text-xs",
                          t.name === selected ? "bg-selected text-fg" : t.rows ? "text-fg-2 hover:bg-elevated hover:text-fg" : "text-fg-3 hover:bg-elevated",
                        )}
                      >
                        {t.name === selected && <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-accent" />}
                        <StatusMark status={registry[t.name]?.status ?? "not_investigated"} />
                        <span className="truncate font-mono text-[0.6875rem]">{t.name}</span>
                        <span className="num ml-auto shrink-0 text-[0.6875rem] text-fg-3">{t.rows ? t.rows.toLocaleString("en-GB") : "empty"}</span>
                      </button>
                      {fields.slice(0, 8).map((f) => (
                        <button key={f} type="button" onClick={() => onSelect(t.name, f)} className="flex h-6 w-full items-center gap-2 pl-12 pr-3 text-left font-mono text-[0.6875rem] text-accent hover:bg-elevated">
                          <span className="truncate">{f}</span>
                        </button>
                      ))}
                      {fields.length > 8 && <p className="pl-12 text-[0.6875rem] text-fg-3">and {fields.length - 8} more fields</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
        {!shown && <p className="px-3 py-8 text-center text-xs text-fg-3">No table or field matches. This searches names and meanings, not stored values.</p>}
      </nav>
    </div>
  );
}
