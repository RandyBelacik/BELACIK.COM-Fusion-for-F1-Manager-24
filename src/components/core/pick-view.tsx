"use client";

import { useState } from "react";
import { comparable, facets, pickTitle, type Picked, type Share } from "@/lib/core/pick";
import { KIND_LABEL } from "@/lib/core/types";
import type { Core, RecordRef } from "@/lib/core/model";
import { FAMILY_COLOR } from "./marks";

const FIRST = 6;
/** The file of a selection: what the framed points are, group by group. Every group can become the selection itself. */
export function PickFile({ core, p, light, open, point, narrow, compare }: { core: Core; p: Picked; light: boolean; open: (i: number) => void; point: (i: number | null) => void; narrow: (refs: RecordRef[]) => void; compare: (nodes: number[]) => void }) {
  const [all, setAll] = useState<ReadonlySet<string>>(new Set());
  const groups = facets(core, p);
  const pair = comparable(core, p.nodes).slice(0, 4);
  const colour = (s: Share) => (s.family ? FAMILY_COLOR[light ? "light" : "dark"][s.family] : s.node != null && core.nodes[s.node].c) || undefined;
  return (
    <div className="core-file">
      <p className="core-kind">Selection</p>
      <h2 className="core-title">{pickTitle(p)}</h2>
      <p className="core-note">Click a line to keep only its records. Hold Ctrl and click a point to add it or take it out.</p>
      {pair.length > 1 && <p className="mt-3"><button type="button" className="core-ask" onClick={() => compare(pair)}>Compare {pair.map((n) => core.nodes[n].a?.[0] ?? core.nodes[n].n).join(", ")}</button></p>}
      {p.nodes.length > 0 && (
        <>
          <h3 className="core-head">Things</h3>
          <ul>{p.nodes.slice(0, all.has("nodes") ? 200 : FIRST * 2).map((n) => <li key={n}><button type="button" data-n={n} className="core-row" onClick={() => open(n)} onPointerEnter={() => point(n)} onPointerLeave={() => point(null)}><span className="min-w-0 flex-1 truncate">{core.nodes[n].n}</span><span className="core-val">{KIND_LABEL[core.nodes[n].k][0]}</span></button></li>)}</ul>
          {p.nodes.length > FIRST * 2 && !all.has("nodes") && <button type="button" className="core-more" onClick={() => setAll(new Set([...all, "nodes"]))}>All {Math.min(200, p.nodes.length)}</button>}
        </>
      )}
      {groups.map((g) => (
        <section key={g.id}>
          <h3 className="core-head">{g.label}</h3>
          <ul>
            {g.rows.slice(0, all.has(g.id) ? 200 : FIRST).map((r) => (
              <li key={r.label}>
                <button type="button" data-n={r.node} className="core-row is-tall" disabled={r.n === p.refs.length} onClick={() => narrow(r.refs)} onPointerEnter={() => point(r.node ?? null)} onPointerLeave={() => point(null)}>
                  <span className="min-w-0 flex-1 truncate">{r.label}</span><span className="core-val">{r.n.toLocaleString("en-GB")}</span>
                  <span aria-hidden className="core-bar" style={{ width: `${r.share * 100}%`, background: colour(r) }} />
                </button>
              </li>
            ))}
          </ul>
          {g.rows.length > FIRST && !all.has(g.id) && <button type="button" className="core-more" onClick={() => setAll(new Set([...all, g.id]))}>All {g.rows.length}</button>}
        </section>
      ))}
    </div>
  );
}
