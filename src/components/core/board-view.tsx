"use client";

import { Copy, Download, X } from "lucide-react";
import { useMemo, useState } from "react";
import { boardText, ties, type Pinned } from "@/lib/core/board";
import { recordLine, type Core, type RecordRef } from "@/lib/core/model";
import type { Actions } from "./parts";

/** What the user keeps, with notes, and what the records say links it. */
export function BoardView({ core, list, set, clear, open, record, run, point }: Actions & { core: Core; list: Pinned[]; set: (key: string, note: string | null) => void; clear: () => void }) {
  const [copied, setCopied] = useState(false);
  const [sure, setSure] = useState(false);
  const nodes = useMemo(() => list.flatMap((p) => (p.is === "node" ? [p.i] : [])), [list]);
  const links = useMemo(() => ties(core, nodes), [core, nodes]);
  const name = (i: number) => core.nodes[i].n;
  const save = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([boardText(core, list)], { type: "text/markdown;charset=utf-8" }));
    a.download = "fusion-board.md";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const label = (p: Pinned): [string, string, (() => void) | null] => {
    if (p.is === "node") return [name(p.i), core.nodes[p.i].d ?? "", () => open(p.i)];
    if (p.is === "ask") return [p.line, "Question", () => run(p.line)];
    if (p.is === "record") { const ref: RecordRef = p.ref; const s = core.sets[ref[0]]; const row = s.rows[ref[1]]; return [s.links.flatMap((_, k) => ((row[k] as number) >= 0 ? [name(row[k] as number)] : [])).join(", ") || s.label, `${s.label}: ${recordLine(s, row, 3)}`, () => record(ref)]; }
    return ["No longer stored", "The career changed since it was pinned", null];
  };
  return (
    <div className="core-file">
      <p className="core-kind">Board</p>
      <h2 className="core-title">{list.length ? "What you keep" : "Nothing pinned yet"}</h2>
      {!list.length && <p className="core-read">Open a file, an answer or a record and press Pin, or P. Two or more things show what links them. The board stays in this browser.</p>}
      <ul className="mt-3 space-y-2">
        {list.map((p) => {
          const [title, sub, go] = label(p);
          return (
            <li key={p.pin.key} className="core-pin">
              <div className="flex items-start gap-2">
                <button type="button" className="min-w-0 flex-1 text-left" disabled={!go} onClick={() => go?.()} onPointerEnter={() => p.is === "node" && point(p.i)} onPointerLeave={() => point(null)}>
                  <span className="block truncate font-semibold text-fg">{title}</span>
                  <span className="block truncate text-fg-3">{sub}</span>
                </button>
                <button type="button" className="core-tool" aria-label={`Take ${title} off the board`} onClick={() => set(p.pin.key, null)}><X className="size-3.5" /></button>
              </div>
              <textarea rows={p.pin.note ? 2 : 1} maxLength={2000} defaultValue={p.pin.note ?? ""} placeholder="Note" aria-label={`Note on ${title}`} onChange={(e) => set(p.pin.key, e.target.value)} />
            </li>
          );
        })}
      </ul>
      {links.length > 0 && (
        <>
          <h3 className="core-head">What links them</h3>
          <ul className="space-y-px">
            {links.slice(0, 20).map((t) => (
              <li key={`${t.a}:${t.b}`}>
                <button type="button" className="core-signal" onClick={() => run(core.nodes[t.a].k === core.nodes[t.b].k && ["driver", "team"].includes(core.nodes[t.a].k) ? `${name(t.a)} vs ${name(t.b)}` : `${name(t.a)} > ${name(t.b)}`)}>
                  <span className="block text-fg">{name(t.a)} and {name(t.b)}</span>
                  <span className="block text-fg-3">{t.shared.length ? `${t.shared.length.toLocaleString("en-GB")} ${t.shared.length === 1 ? "record names" : "records name"} both` : t.way ? `over ${t.way.slice(1, -1).map(name).join(", ")}` : "No link stored"}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {list.length > 0 && (
        <p className="mt-4 flex flex-wrap gap-1.5">
          <button type="button" className="core-ask" onClick={() => navigator.clipboard?.writeText(boardText(core, list)).then(() => setCopied(true), () => setCopied(false))}><Copy aria-hidden className="mr-1 inline size-3" />{copied ? "Copied" : "Copy as text"}</button>
          <button type="button" className="core-ask" onClick={save}><Download aria-hidden className="mr-1 inline size-3" />Save as Markdown</button>
          <button type="button" className="core-ask" onClick={() => (sure ? clear() : setSure(true))} onBlur={() => setSure(false)}>{sure ? "Really empty it?" : "Empty the board"}</button>
        </p>
      )}
    </div>
  );
}
