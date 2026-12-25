"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, X } from "lucide-react";
import type { RawTable } from "@/ingestion/browser/explorer-protocol";
import type { RawColumnStats, RawRelation, RawValue } from "@/ingestion/raw/explorer";
import { columnEntry } from "@/ingestion/registry";
import { LINEAGE_PAGES, lineageOf } from "@/ingestion/registry/lineage";
import { STATUS_HINT } from "@/ingestion/registry/types";
import { converted, rawText } from "./format";
import type { SelectedRow } from "./records-view";
import { StatusMark } from "./status";
import { labelOf, type Explorer } from "./use-explorer";

type Props = { x: Explorer; table: RawTable; labels: Record<string, Record<string, string>> };

function Head({ kind, title, onClose }: { kind: string; title: string; onClose: () => void }) {
  return (
    <div className="flex items-start gap-2 border-b border-line px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-xs text-fg-3">{kind}</div>
        <h2 className="break-all font-mono text-[0.8125rem] font-medium">{title}</h2>
      </div>
      <button type="button" className="icon-btn" aria-label="Close details" onClick={onClose}>
        <X className="size-4" />
      </button>
    </div>
  );
}
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-b border-line px-3 py-3 last:border-b-0">
    <h3 className="mb-1.5 text-xs font-medium text-fg-3">{title}</h3>
    {children}
  </section>
);

/** The page of a driver, constructor or race that a stored id stands for, if this save was imported. */
function pageOf(x: Explorer, table: RawTable, column: string, v: RawValue): { href: string; kind: string } | null {
  if (!x.pages || v === null) return null;
  const own = table.columns.find((c) => c.name === column)?.pk === 1 && table.columns.filter((c) => c.pk > 0).length === 1;
  const fk = table.foreignKeys.find((k) => k.from === column);
  const [target, key] = fk ? [fk.table, fk.to] : (columnEntry(x.registry[table.name], column).ref?.split(".") ?? (own ? [table.name, column] : [""]));
  // Staff_Enum_* tables hold names of codes, not people.
  const kind = target.startsWith("Staff_") && (key === "StaffID" || key === "DriverID") ? "drivers" : target === "Teams" ? "teams" : target === "Races" ? "races" : null;
  const id = kind && x.pages[kind][String(v)];
  return id ? { href: `/${kind}/${id}`, kind: { drivers: "Driver", teams: "Constructor", races: "Race" }[kind] } : null;
}

/** One record: every field with its stored value, what it means, and links to the records it points to. */
export function RecordInspector({ x, table, labels, row, onClose }: Props & { row: SelectedRow; onClose: () => void }) {
  const { worker, loc, go, registry, save } = x;
  const reg = registry[table.name];
  const [refs, setRefs] = useState<{ key: string; list: RawRelation[] } | null>(null);
  const keys = table.columns.filter((c) => c.pk > 0);
  const single = keys.length === 1 ? keys[0] : undefined;
  const id = single ? row.values[row.columns.indexOf(single.name)] : null;
  const key = `${loc.state}|${table.name}|${id}`;
  const column = single?.name;
  useEffect(() => {
    if (!column || id == null) return;
    let live = true;
    worker()
      .call("referencedBy", { state: loc.state, table: table.name, column, value: id })
      .then((list) => live && setRefs({ key, list }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [worker, loc.state, table.name, column, id, key]);
  const related = refs?.key === key ? refs.list : [];
  const title = keys.length ? keys.map((k) => rawText(row.values[row.columns.indexOf(k.name)])).join(" / ") : row.id != null ? `row ${row.id}` : "row";
  const name = single ? (labelOf(labels, single.name, id) ?? null) : null;
  const pages = [...new Map(row.columns.flatMap((c, i) => ((p) => (p ? [[p.href, { ...p, name: labelOf(labels, c, row.values[i]) }] as const] : []))(pageOf(x, table, c, row.values[i])))).values()];
  return (
    <aside aria-label="Record details" className="flex h-full min-h-0 flex-col">
      <Head kind={`Record in ${table.name}`} title={name ? `${title} ${name}` : title} onClose={onClose} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {pages.length > 0 && (
          <Section title="Open in Fusion">
            <ul className="space-y-0.5 text-[0.8125rem]">
              {pages.map((p) => (
                <li key={p.href} className="flex items-baseline justify-between gap-3">
                  <span className="text-xs text-fg-3">{p.kind}</span>
                  <Link href={p.href} className="link min-w-0 truncate">
                    {p.name ?? "Open"}
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <dl>
          {row.columns.map((c, i) => {
            const v = row.values[i];
            const e = columnEntry(reg, c);
            const fk = table.foreignKeys.find((k) => k.from === c);
            const text = labelOf(labels, c, v) ?? converted(v, e.unit);
            return (
              <div key={c} className="border-b border-line px-3 py-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="flex min-w-0 items-center gap-1.5">
                    <StatusMark status={e.status} />
                    <button type="button" onClick={() => go({ field: c })} className="truncate font-mono text-[0.6875rem] text-fg-2 hover:text-fg hover:underline">
                      {c}
                    </button>
                  </dt>
                  <dd className="num max-w-[60%] break-words text-right text-[0.8125rem]">
                    {v === null ? <span className="italic text-fg-3">null</span> : rawText(v) || <span className="italic text-fg-3">empty text</span>}
                    {text && <span className={`ml-1.5 text-fg-3 ${text.length < 16 ? "whitespace-nowrap" : ""}`}>{text}</span>}
                    {fk && v !== null && (
                      <button
                        type="button"
                        aria-label={`Open the ${fk.table} record`}
                        title={`Open the ${fk.table} record`}
                        onClick={() => go({ table: fk.table, tab: "records", filters: [{ column: fk.to, op: "eq", value: v }] })}
                        className="ml-1 inline-flex translate-y-0.5 rounded-sm text-accent hover:bg-elevated"
                      >
                        <ArrowUpRight className="size-3.5" />
                      </button>
                    )}
                  </dd>
                </div>
                {e.meaning && <p className="pl-3.5 text-[0.6875rem] leading-4 text-fg-3">{e.meaning}</p>}
              </div>
            );
          })}
        </dl>
        {related.length > 0 && (
          <Section title="Records that refer to this one">
            <ul>
              {related.map((r) => (
                <li key={`${r.table}.${r.column}`}>
                  <button
                    type="button"
                    onClick={() => go({ table: r.table, tab: "records", filters: [{ column: r.column, op: "eq", value: r.value }] })}
                    className="flex w-full items-baseline justify-between gap-3 rounded-sm px-1 py-0.5 text-left font-mono text-[0.6875rem] text-accent hover:bg-elevated"
                  >
                    <span className="truncate">
                      {r.table}.{r.column}
                    </span>
                    <span className="num text-fg-3">{r.rows.toLocaleString("en-GB")}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <Section title="Where this row comes from">
          <dl className="grid grid-cols-[5.5rem_1fr] gap-y-1 text-xs">
            <dt className="text-fg-3">File</dt>
            <dd className="break-all">{save?.filename}</dd>
            <dt className="text-fg-3">State</dt>
            <dd className="num">
              {save?.states[loc.state]?.date ?? "undated"} (database {loc.state + 1} of {save?.states.length})
            </dd>
            <dt className="text-fg-3">Row id</dt>
            <dd className="num">{row.id ?? "none"}</dd>
          </dl>
        </Section>
      </div>
    </aside>
  );
}

/** One field: meaning, values with their frequency, and the way from the save to a page in Fusion. */
export function FieldInspector({ x, table, labels, field, onClose }: Props & { field: string; onClose: () => void }) {
  const { worker, loc, go, registry } = x;
  const reg = registry[table.name];
  const e = columnEntry(reg, field);
  const col = table.columns.find((c) => c.name === field);
  const fk = table.foreignKeys.find((k) => k.from === field);
  const lineage = lineageOf(table.name, field);
  const key = `${loc.state}|${table.name}|${field}`;
  const [stats, setStats] = useState<{ key: string; s: RawColumnStats } | null>(null);
  useEffect(() => {
    let live = true;
    worker()
      .call("stats", { state: loc.state, table: table.name, column: field })
      .then((s) => live && setStats({ key, s }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [worker, loc.state, table.name, field, key]);
  const s = stats?.key === key ? stats.s : null;
  const most = s?.top[0]?.count ?? 1;
  const both = (v: RawValue) => {
    const t = labelOf(labels, field, v) ?? converted(v, e.unit);
    return `${rawText(v)}${t ? ` (${t})` : ""}`;
  };
  return (
    <aside aria-label="Field details" className="flex h-full min-h-0 flex-col">
      <Head kind={`Field of ${table.name}`} title={field} onClose={onClose} />
      <div className="min-h-0 flex-1 overflow-y-auto text-[0.8125rem]">
        <Section title="Meaning">
          <p>{e.meaning ?? "Not established."}</p>
          <p className="mt-2 text-xs text-fg-2">
            <StatusMark status={e.status} label />
          </p>
          <p className="mt-0.5 text-xs text-fg-3">{STATUS_HINT[e.status]}</p>
        </Section>
        <Section title="Definition">
          <dl className="grid grid-cols-[5.5rem_1fr] gap-y-1 text-xs">
            <dt className="text-fg-3">Type</dt>
            <dd className="font-mono text-[0.6875rem]">{col?.type || "not declared"}</dd>
            <dt className="text-fg-3">Unit</dt>
            <dd>{e.unit ?? "none known"}</dd>
            {(fk || e.ref || e.enum) && (
              <>
                <dt className="text-fg-3">Refers to</dt>
                <dd>
                  <button type="button" className="break-all text-left font-mono text-[0.6875rem] text-accent hover:underline" onClick={() => go({ table: fk?.table ?? e.ref?.split(".")[0] ?? e.enum!, tab: "records" })}>
                    {fk ? `${fk.table}.${fk.to}` : (e.ref ?? e.enum)}
                  </button>
                  {!fk && <span className="ml-1 text-fg-3">(not declared in the save)</span>}
                </dd>
              </>
            )}
          </dl>
        </Section>
        <Section title="Values in this state">
          {!s ? (
            <p className="text-xs text-fg-3">Counting…</p>
          ) : (
            <>
              <dl className="grid grid-cols-[5.5rem_1fr] gap-y-1 text-xs">
                <dt className="text-fg-3">Rows</dt>
                <dd className="num">
                  {table.rows.toLocaleString("en-GB")}, {s.nulls ? `${s.nulls.toLocaleString("en-GB")} null` : "none null"}
                </dd>
                <dt className="text-fg-3">Distinct</dt>
                <dd className="num">{s.distinct.toLocaleString("en-GB")}</dd>
                {typeof s.min === "number" && (
                  <>
                    <dt className="text-fg-3">Range</dt>
                    <dd className="num">
                      {both(s.min)} to {both(s.max)}
                    </dd>
                  </>
                )}
                {s.mean != null && !fk && e.unit !== "day" && !e.enum && (
                  <>
                    <dt className="text-fg-3">Mean</dt>
                    <dd className="num">{Number(s.mean.toPrecision(6))}</dd>
                  </>
                )}
              </dl>
              <h4 className="mb-1 mt-3 text-xs text-fg-3">Most frequent values, select one to filter</h4>
              <ul>
                {s.top.map((t, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => go({ tab: "records", filters: [{ column: field, op: t.value === null ? "null" : "eq", value: t.value }] })}
                      className="relative flex w-full items-baseline justify-between gap-3 overflow-hidden rounded-sm px-1.5 py-0.5 text-left text-xs hover:bg-elevated"
                    >
                      <span aria-hidden className="absolute inset-y-0.5 left-0 rounded-sm bg-accent-dim" style={{ width: `${(t.count / most) * 100}%` }} />
                      <span className="num relative truncate">{both(t.value)}</span>
                      <span className="num relative shrink-0 text-fg-3">{t.count.toLocaleString("en-GB")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Section>
        <Section title="Use in Fusion">
          {lineage ? (
            <dl className="grid grid-cols-[5.5rem_1fr] gap-y-1.5 text-xs">
              <dt className="text-fg-3">Transformed</dt>
              <dd>{lineage.transform}</dd>
              <dt className="text-fg-3">Stored in</dt>
              <dd className="break-all font-mono text-[0.6875rem]">{lineage.stored.join(", ") || "not stored"}</dd>
              {lineage.metrics.length > 0 && (
                <>
                  <dt className="text-fg-3">Calculates</dt>
                  <dd>{lineage.metrics.join(", ")}</dd>
                </>
              )}
              {lineage.pages.length > 0 && (
                <>
                  <dt className="text-fg-3">Shown on</dt>
                  <dd className="flex flex-wrap gap-x-2">
                    {lineage.pages.map((p) => (
                      <Link key={p} href={LINEAGE_PAGES[p].href} className="link">
                        {LINEAGE_PAGES[p].label}
                      </Link>
                    ))}
                  </dd>
                </>
              )}
              {lineage.check && (
                <>
                  <dt className="text-fg-3">Checked by</dt>
                  <dd>{lineage.check}</dd>
                </>
              )}
            </dl>
          ) : (
            <p className="text-xs text-fg-2">Fusion does not read this field. It is only visible here.</p>
          )}
        </Section>
      </div>
    </aside>
  );
}
