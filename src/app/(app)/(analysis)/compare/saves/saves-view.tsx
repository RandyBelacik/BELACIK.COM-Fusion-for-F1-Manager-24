"use client";

import { ArrowLeftRight, Atom, Copy, Download } from "lucide-react";
import { useEffect, useMemo, useState, type DragEvent } from "react";
import clsx from "clsx";
import { MiniCore } from "@/components/core/mini-core";
import { SidePicker } from "@/components/core/side-picker";
import { Body, Choice, copyText, exportCsv, viewOf } from "@/components/core/windows";
import { ButtonLink, buttonClass } from "@/components/ui/misc";
import { DROPPED, isSave, takeDropped } from "@/lib/dropped";
import { fmtDate, fmtNumber } from "@/lib/format";
import { nodeKey } from "@/lib/core/model";
import { changed, screenOf, type Spec } from "@/lib/core/screens";
import { screenText } from "@/lib/core/screens/text";
import { kinship, sideOf, trunk, type Side } from "@/lib/core/versus";
import { results } from "@/lib/core/facts";

const quiet = () => {};
const START: Spec = { id: "versus" };

/**
 * The page is the window of the Core with two free sides: the same screen, worked out by the same function. Names lead to
 * the driver, constructor or race in both saves, because a file that is only opened here has no pages of its own.
 */
export function SavesView({ a, b, inView }: { a?: string; b?: string; inView: string | null }) {
  const [keys, setKeys] = useState<{ a?: string; b?: string }>({ a, b });
  const [ready, setReady] = useState(0);
  const [spec, setSpec] = useState<Spec>(START);
  const [dropped, setDropped] = useState<{ a?: File; b?: File }>({});
  const [over, setOver] = useState<"a" | "b" | null>(null);
  const [said, say] = useState("");
  // The careers are kept outside of React; `ready` counts those that have been read.
  const [A, B] = useMemo(() => [sideOf(keys.a), sideOf(keys.b)], [keys, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const full = useMemo((): Spec => ({ ...spec, opt: { ...spec.opt, ...(keys.b ? { with: keys.b } : {}) } }), [spec, keys.b]);
  const sc = A && B ? screenOf(A.core, full) : null;
  const view = sc && viewOf(sc, full);

  useEffect(() => {
    // Two careers of the workspace make an address that can be opened again; a file has none.
    const q = new URLSearchParams(location.search);
    for (const k of ["a", "b"] as const) if (keys[k] && /^\d+$/.test(keys[k]!) && !(k === "a" && keys.a === inView)) q.set(k, keys[k]!); else q.delete(k);
    const next = `${location.pathname}${q.size ? `?${q}` : ""}`;
    if (next !== location.pathname + location.search) history.replaceState(null, "", next);
  }, [keys, inView]);
  // What lights up in each of the two: races the other does not have, and races that ended differently.
  const apart = useMemo(() => {
    if (!A || !B) return null;
    const t = trunk(A.core, B.core);
    const other = t.common.filter((r) => !r.same);
    return { a: new Set([...t.onlyA, ...other.map((r) => r.a)]), b: new Set([...t.onlyB, ...other.map((r) => r.b)]) };
  }, [A, B]);
  useEffect(() => {
    // A save that was put aside on another page, such as the import page, is the second side here.
    const take = () => { const f = takeDropped()[0]; if (f) setDropped({ b: f }); };
    take();
    window.addEventListener(DROPPED, take);
    return () => window.removeEventListener(DROPPED, take);
  }, []);
  useEffect(() => {
    // A file that misses the two fields must not make the browser leave the page. It becomes the second side.
    const hold = (e: globalThis.DragEvent) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); };
    const land = (e: globalThis.DragEvent) => {
      if (e.defaultPrevented || !e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      const f = [...e.dataTransfer.files].find(isSave);
      if (f) setDropped({ b: f }); else say("That is not a save. Fusion reads .sav files of F1 Manager 24.");
    };
    window.addEventListener("dragover", hold);
    window.addEventListener("drop", land);
    return () => { window.removeEventListener("dragover", hold); window.removeEventListener("drop", land); };
  }, []);

  const pick = (k: "a" | "b") => (s: Side) => { setKeys((v) => ({ ...v, [k]: s.key })); setReady((n) => n + 1); setDropped({}); if (k === "a") setSpec((v) => ({ id: v.id, ...(v.view && !["one", "race"].includes(v.view) ? { view: v.view } : {}), ...(v.opt ? { opt: v.opt } : {}) })); };
  /** The two change places; a chosen thing goes with them only when the other career has it. */
  const swap = () => { setKeys((v) => ({ a: v.b, b: v.a })); setSpec((v) => ({ id: v.id, ...(v.view ? { view: v.view } : {}), ...(v.opt ? { opt: v.opt } : {}) })); };
  const open = (i: number) => {
    const n = A!.core.nodes[i];
    if (n.k === "driver" || n.k === "team") setSpec((v) => ({ ...v, keys: [nodeKey(n)], view: "one" }));
    else if (n.k === "race" && trunk(A!.core, B!.core).common.some((r) => r.a === i)) setSpec((v) => ({ ...v, keys: [nodeKey(n)], view: "race" }));
    else say(`${n.n} is only in one of the two.`);
  };
  const land = (k: "a" | "b") => (e: DragEvent) => {
    e.preventDefault();
    setOver(null);
    const f = [...e.dataTransfer.files].find(isSave);
    if (f) setDropped({ [k]: f }); else say("That is not a save. Fusion reads .sav files of F1 Manager 24.");
  };
  const plate = (k: "a" | "b", s: Side | undefined) => (
    <section className={clsx("versus-side", `is-${k}`, over === k && "is-over")} aria-label={k === "a" ? "First save" : "Second save"} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(k); } }} onDragLeave={() => setOver(null)} onDrop={land(k)}>
      <b aria-hidden>{k.toUpperCase()}</b>
      <div className="min-w-0 flex-1">
        <h2>{s?.label ?? (k === "a" ? "First save" : "Second save")}</h2>
        <p>{s ? [s.core.career.asOf ? fmtDate(s.core.career.asOf.slice(0, 10)) : null, `${fmtNumber(new Set(results(s.core).map((r) => r.raceId)).size)} races`, `${fmtNumber(s.core.total)} records`, s.career == null ? "only open in this browser" : null].filter(Boolean).join(", ") : "Choose a career, or open or drop a save file."}</p>
        <SidePicker auto={k === "b"} label={k === "a" ? "First save" : "Second save"} value={keys[k]} side={s} not={k === "a" ? keys.b : keys.a} pick={pick(k)} file={dropped[k] ?? null} />
      </div>
      {s && <MiniCore core={s.core} lit={apart?.[k] ?? null} />}
    </section>
  );
  const link = A?.key === inView && B?.career != null ? `/core?open=${encodeURIComponent(`compare saves with=${B.key}`)}` : null;
  return (
    <div className="versus">
      <div className="versus-sides">
        {plate("a", A)}
        <button type="button" className="versus-swap" disabled={!keys.a || !keys.b} aria-label="Swap the two" title="Swap the two" onClick={swap}><ArrowLeftRight aria-hidden className="size-4" /></button>
        {plate("b", B)}
      </div>
      {sc && view ? (
        <>
          <p className="versus-says">{kinship(A!.core, B!.core)}{apart && apart.a.size + apart.b.size > 0 && <small>Strongest in the two pictures: races only one of them has, and races that ended differently.</small>}</p>
          <section className="versus-sheet" aria-label="Comparison">
            <div className="core-win-bar">
              <div role="tablist" aria-label="View" className="core-tabs-in">{sc.views.map((v) => <button key={v.id} type="button" role="tab" aria-selected={v === view} onClick={() => setSpec((s) => ({ ...s, view: v.id }))}>{v.label}</button>)}</div>
              {sc.controls?.filter((c) => !c.only || c.only.includes(view.id)).map((c) => <Choice key={c.id} c={c} set={(v) => setSpec((s) => changed(s, c.id, v))} />)}
              <span className="versus-tools">
                <button type="button" className={buttonClass("ghost", "sm")} onClick={() => exportCsv(A!.core, sc, full, say)}><Download aria-hidden className="size-3.5" />CSV</button>
                <button type="button" className={buttonClass("ghost", "sm")} onClick={() => copyText(screenText(A!.core, sc, view.id, 60), say, "Copied as text.")}><Copy aria-hidden className="size-3.5" />Copy</button>
                {link && <ButtonLink variant="ghost" href={link} className="!h-7 !px-2.5 !text-xs"><Atom aria-hidden className="size-3.5" />In the Core</ButtonLink>}
              </span>
            </div>
            <div className="core-win-body"><Body core={A!.core} spec={full} until={Infinity} numbers={false} find="" open={open} record={quiet} point={quiet} /></div>
          </section>
        </>
      ) : (
        <p className="versus-says">{keys.a && keys.b ? "Reading both…" : "Two saves are needed: careers of this workspace, or save files that are read here and stored nowhere."}</p>
      )}
      <p role="status" className="versus-note">{said}</p>
    </div>
  );
}
