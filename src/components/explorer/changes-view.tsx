"use client";

import { useEffect, useState } from "react";
import type { RawTable } from "@/ingestion/browser/explorer-protocol";
import type { RawTableDiff } from "@/ingestion/raw/explorer";
import { columnEntry } from "@/ingestion/registry";
import { fmtDate } from "@/lib/format";
import { converted, rawText } from "./format";
import { labelOf, type Explorer } from "./use-explorer";

/** Compares the table between two dated states of the same save, row by row on its primary key. */
export function ChangesView({ x, table, labels }: { x: Explorer; table: RawTable; labels: Record<string, Record<string, string>> }) {
  const { worker, save, loc, registry } = x;
  const states = save?.states ?? [];
  const others = states.filter((s) => s.index !== loc.state);
  const [pick, setPick] = useState<number | null>(null);
  const base = others.find((s) => s.index === pick) ?? others.toSorted((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))[0];
  const [diff, setDiff] = useState<{ key: string; d: RawTableDiff } | null>(null);
  const here = states[loc.state];
  // The older state is always "before", whichever of the two is open.
  const [before, after] = base && here ? ((base.date ?? "") <= (here.date ?? "") ? [base, here] : [here, base]) : [undefined, undefined];
  const key = `${save?.sha256}|${before?.index}|${after?.index}|${table.name}`;
  useEffect(() => {
    if (!before || !after) return;
    let live = true;
    worker()
      .call("diff", { before: before.index, after: after.index, table: table.name })
      .then((d) => live && setDiff({ key, d }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [worker, before, after, table.name, key]);

  if (!before || !after) return <p className="px-4 py-10 text-center text-[0.8125rem] text-fg-3">This save holds one state, so there is nothing to compare inside the file.</p>;
  const d = diff?.key === key ? diff.d : null;
  const reg = registry[table.name];
  const show = (column: string, v: string | number | null) => {
    const extra = labelOf(labels, column, v) ?? converted(v, columnEntry(reg, column).unit);
    return (
      <>
        {rawText(v)} {extra && <span className="text-fg-3">{extra}</span>}
      </>
    );
  };
  return (
    <div className="h-full overflow-auto p-4">
      <div className="flex flex-wrap items-center gap-2 text-[0.8125rem]">
        <span className="text-fg-3">From</span>
        <span className="num font-medium">{fmtDate(before.date)}</span>
        <span className="text-fg-3">to</span>
        <span className="num font-medium">{fmtDate(after.date)}</span>
        {others.length > 1 && (
          <select aria-label="Compare with" value={base?.index} onChange={(e) => setPick(Number(e.target.value))} className="field field-sm ml-2">
            {others.map((s) => (
              <option key={s.index} value={s.index}>
                Compare with {fmtDate(s.date)}
              </option>
            ))}
          </select>
        )}
      </div>
      {!d ? (
        <p className="mt-6 text-[0.8125rem] text-fg-3">Comparing…</p>
      ) : d.unkeyed ? (
        <p className="mt-6 text-[0.8125rem] text-fg-2">This table has no primary key, so its rows cannot be matched between the two states.</p>
      ) : (
        <>
          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
            {[
              ["Rows added", d.added],
              ["Rows changed", d.changed],
              ["Rows removed", d.removed],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-fg-3">{k}</dt>
                <dd className="display num text-[1.375rem] font-semibold leading-7">{Number(v).toLocaleString("en-GB")}</dd>
              </div>
            ))}
          </dl>
          {d.columns.length > 0 && (
            <div className="mt-5 grid items-start gap-6 xl:grid-cols-[17.5rem_1fr]">
              <table className="table-data compact">
                <thead>
                  <tr>
                    <th>Field changed</th>
                    <th className="r">Rows</th>
                  </tr>
                </thead>
                <tbody>
                  {d.columns.map((c) => (
                    <tr key={c.name}>
                      <td className="font-mono text-[0.6875rem]">{c.name}</td>
                      <td className="r num">{c.changed.toLocaleString("en-GB")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="min-w-0 overflow-x-auto">
                <table className="table-data compact">
                  <thead>
                    <tr>
                      <th>{d.key.join(", ")}</th>
                      <th>Field</th>
                      <th className="r">Before</th>
                      <th className="r">After</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.sample.map((s, i) => (
                      <tr key={i}>
                        <td className="num">
                          {s.key.map((v, j) => (
                            <span key={j} className="mr-3">
                              {show(d.key[j], v)}
                            </span>
                          ))}
                        </td>
                        <td className="font-mono text-[0.6875rem]">{s.column}</td>
                        <td className="r num text-fg-2">{show(s.column, s.before)}</td>
                        <td className="r num">{show(s.column, s.after)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {d.columns.reduce((n, c) => n + c.changed, 0) > d.sample.length && <p className="mt-2 text-xs text-fg-3">The first {d.sample.length} changed values are listed.</p>}
              </div>
            </div>
          )}
          {d.addedRows.rows.length > 0 && (
            <div className="mt-6 min-w-0">
              <h3 className="mb-2 text-[0.8125rem] font-semibold">Added rows</h3>
              <div data-scroll className="overflow-x-auto" tabIndex={0} role="region" aria-label="Added rows">
                <table className="table-data compact">
                  <thead>
                    <tr>
                      {d.addedRows.columns.map((c) => (
                        <th key={c} className="font-mono text-[0.6875rem]">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {d.addedRows.rows.map((r, i) => (
                      <tr key={i}>
                        {r.map((v, j) => (
                          <td key={j} className="num max-w-64 truncate whitespace-nowrap">
                            {show(d.addedRows.columns[j], v)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {d.added > d.addedRows.rows.length && <p className="mt-2 text-xs text-fg-3">The first {d.addedRows.rows.length} of {d.added.toLocaleString("en-GB")} are listed. The Records tab shows all.</p>}
            </div>
          )}
          {!d.added && !d.changed && !d.removed && <p className="mt-4 text-[0.8125rem] text-fg-3">Nothing in this table changed between the two dates.</p>}
        </>
      )}
    </div>
  );
}
