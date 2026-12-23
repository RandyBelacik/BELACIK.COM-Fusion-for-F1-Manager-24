"use client";

import { ArrowDown, ArrowUp, Download, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { downloadCsv } from "@/lib/csv";
import { fmtCell, type Core, type RecordRef } from "@/lib/core/model";
import { KIND_LABEL, type Cell, type Format } from "@/lib/core/types";

/** Records to look at row by row, as stored. */
export type TableSource = { title: string; refs: readonly RecordRef[] };
const PAGE = 100;

/** Every field of every record of an answer or a file: sorted, searched, saved as CSV. A name in it opens its file. */
export function TableView({ core, source, close, open }: { core: Core; source: TableSource; close: () => void; open: (node: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const groups = useMemo(() => [...Map.groupBy(source.refs, (r) => r[0])].map(([s, l]) => ({ s, rows: l.map((r) => r[1]) })).sort((a, b) => b.rows.length - a.rows.length), [source]);
  const [set, setSet] = useState(groups[0]?.s ?? 0);
  const [sort, setSort] = useState<{ c: number; down: boolean } | null>(null);
  const [find, setFind] = useState("");
  const [n, setN] = useState(PAGE);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const s = core.sets[set];
  const columns = useMemo(() => [...s.links.map((k, i) => ({ i, label: KIND_LABEL[k][0], f: "text" as Format, link: true })), ...s.fields.map((x, i) => ({ i: s.links.length + i, label: x.label, f: x.f, link: false }))], [s]);
  const rows = useMemo(() => {
    const text = (r: Cell[], c: (typeof columns)[number]) => (c.link ? ((r[c.i] as number) >= 0 ? core.nodes[r[c.i] as number].n : "") : fmtCell(r[c.i], c.f));
    const q = find.trim().toLowerCase();
    let list = (groups.find((g) => g.s === set)?.rows ?? []).map((i) => s.rows[i]);
    if (q) list = list.filter((r) => columns.some((c) => text(r, c).toLowerCase().includes(q)));
    if (sort) {
      const c = columns[sort.c];
      const v = (r: Cell[]) => (c.link ? text(r, c) || null : r[c.i]);
      list = [...list].sort((a, b) => {
        const [x, y] = [v(a), v(b)];
        // What is missing stays at the end, whichever way it is sorted.
        if (x == null || y == null) return Number(x == null) - Number(y == null);
        return (typeof x === "string" ? x.localeCompare(String(y)) : Number(x) - Number(y)) * (sort.down ? -1 : 1);
      });
    }
    return { list, text };
  }, [core, groups, set, s, columns, find, sort]);
  return (
    <dialog ref={dialog} className="core-table" aria-label={`Table: ${source.title}`} onClose={() => !dialog.current?.open && close()} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <div className="core-table-in">
        <header>
          <h2 className="core-title">{source.title}</h2>
          {groups.length > 1 && (
            <select className="field h-8" aria-label="Kind of record" value={set} onChange={(e) => { setSet(Number(e.target.value)); setSort(null); setN(PAGE); }}>
              {groups.map((g) => <option key={g.s} value={g.s}>{core.sets[g.s].label} ({g.rows.length.toLocaleString("en-GB")})</option>)}
            </select>
          )}
          <input className="field h-8 w-40" type="search" placeholder="Find in the rows" aria-label="Find in the rows" value={find} onChange={(e) => { setFind(e.target.value); setN(PAGE); }} />
          <span className="core-val" role="status">{rows.list.length.toLocaleString("en-GB")} {rows.list.length === 1 ? "row" : "rows"}</span>
          <button type="button" className="core-tool ml-auto" onClick={() => downloadCsv(`${core.career.name}-${s.id}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"), columns.map((c) => c.label), rows.list.map((r) => columns.map((c) => (c.link ? rows.text(r, c) : r[c.i]))))}><Download aria-hidden className="size-3.5" /> CSV</button>
          <button type="button" className="core-tool" aria-label="Close the table" onClick={() => dialog.current?.close()}><X className="size-4" /></button>
        </header>
        <div className="core-table-scroll" tabIndex={0} role="group" aria-label="Rows">
          <table>
            <thead>
              <tr>
                {columns.map((c, i) => (
                  <th key={i} scope="col" aria-sort={sort?.c === i ? (sort.down ? "descending" : "ascending") : undefined} className={c.link || c.f === "text" ? undefined : "is-num"}>
                    <button type="button" onClick={() => setSort(sort?.c !== i ? { c: i, down: !c.link && c.f !== "text" } : sort.down === (!c.link && c.f !== "text") ? { c: i, down: !sort.down } : null)}>
                      {c.label}{sort?.c === i && (sort.down ? <ArrowDown aria-hidden className="size-3" /> : <ArrowUp aria-hidden className="size-3" />)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.list.slice(0, n).map((r, i) => (
                <tr key={i}>
                  {columns.map((c) => (
                    <td key={c.i} className={c.link || c.f === "text" ? undefined : "is-num"}>
                      {c.link && (r[c.i] as number) >= 0 ? <button type="button" onClick={() => { dialog.current?.close(); open(r[c.i] as number); }}>{rows.text(r, c)}</button> : c.link ? <span className="text-fg-3">—</span> : rows.text(r, c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.list.length > n && <button type="button" className="core-more" onClick={() => setN(n + PAGE * 4)}>{(rows.list.length - n).toLocaleString("en-GB")} more</button>}
          {!rows.list.length && <p className="core-note p-3">No row holds “{find}”.</p>}
        </div>
      </div>
    </dialog>
  );
}
