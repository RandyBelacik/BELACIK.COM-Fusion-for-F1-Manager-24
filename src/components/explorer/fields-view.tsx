"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import type { RawTable } from "@/ingestion/browser/explorer-protocol";
import type { RawTableProfile } from "@/ingestion/raw/profile";
import { columnEntry } from "@/ingestion/registry";
import { lineageOf } from "@/ingestion/registry/lineage";
import { converted } from "./format";
import { StatusMark } from "./status";
import type { Explorer } from "./use-explorer";

/** One line per field: meaning, type, how full it is, how varied, its range, and whether Fusion reads it. */
export function FieldsView({ x, table, onField, developer }: { x: Explorer; table: RawTable; onField: (name: string | null) => void; developer: boolean }) {
  const { worker, save, loc, registry } = x;
  const [profile, setProfile] = useState<RawTableProfile | null>(null);
  useEffect(() => {
    let live = true;
    worker()
      .call("profile", { state: loc.state, table: table.name })
      .then((p) => live && setProfile(p))
      .catch(() => live && setProfile(null));
    return () => {
      live = false;
    };
  }, [worker, save?.sha256, loc.state, table.name]);
  const reg = registry[table.name];
  const p = profile?.name === table.name ? profile : null;
  const rows = p?.rows ?? 0;
  return (
    <div className="h-full overflow-auto" tabIndex={0} role="region" aria-label={`Fields of ${table.name}`}>
      <table className="table-data compact">
        <thead>
          <tr>
            <th>Field</th>
            <th>Status</th>
            <th>Meaning</th>
            <th>Unit</th>
            {developer && <th>Declared type</th>}
            <th>Refers to</th>
            <th className="r">Filled</th>
            <th className="r">Distinct</th>
            <th className="r">Minimum</th>
            <th className="r">Maximum</th>
            <th>In Fusion</th>
          </tr>
        </thead>
        <tbody>
          {table.columns.map((c) => {
            const e = columnEntry(reg, c.name);
            const s = p?.columns.find((q) => q.name === c.name);
            const fk = table.foreignKeys.find((k) => k.from === c.name);
            const constant = !!s && rows > 1 && s.distinct <= 1 && s.nonNull === rows;
            const read = lineageOf(table.name, c.name);
            const range = (v: number | null | undefined) => (v == null ? "—" : (converted(v, e.unit) ?? (Number.isInteger(v) ? v.toLocaleString("en-GB") : v.toPrecision(6).replace(/\.?0+$/, ""))));
            return (
              <tr key={c.name} aria-selected={loc.field === c.name} className="cursor-pointer" onClick={() => onField(loc.field === c.name ? null : c.name)}>
                <td>
                  <button type="button" className="font-mono text-[0.6875rem] text-fg hover:underline">
                    {c.name}
                  </button>
                  {c.pk > 0 && <span className="ml-2 text-[0.6875rem] text-fg-3">key</span>}
                </td>
                <td className="text-xs text-fg-2">
                  <StatusMark status={e.status} label />
                </td>
                <td className="max-w-96 truncate text-xs text-fg-2" title={e.meaning ?? undefined}>
                  {e.meaning ?? <span className="text-fg-3">Not established</span>}
                </td>
                <td className="text-xs text-fg-3">{e.unit ?? ""}</td>
                {developer && <td className="font-mono text-[0.6875rem] text-fg-3">{c.type || "none"}</td>}
                <td className="font-mono text-[0.6875rem] text-fg-3">{fk ? `${fk.table}.${fk.to}` : (e.ref ?? e.enum ?? "")}</td>
                <td className={clsx("r num", s && s.nonNull < rows && "text-warn")}>{s && rows ? `${((s.nonNull / rows) * 100).toFixed(s.nonNull === rows ? 0 : 1)}%` : "—"}</td>
                <td className="r num" title={constant ? "The same value in every row" : undefined}>
                  {s ? s.distinct.toLocaleString("en-GB") : "—"}
                </td>
                <td className="r num text-fg-2">{range(s?.min)}</td>
                <td className="r num text-fg-2">{range(s?.max)}</td>
                <td className="text-xs">{read ? <span className="text-fg">{read.stored.length ? "Stored" : "Used"}</span> : <span className="text-fg-3">Not read</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
