"use client";

import "@/components/stage/stage-analysis.css";
import { ArrowLeftRight } from "lucide-react";
import { useEffect, useMemo, useState, type DragEvent } from "react";
import clsx from "clsx";
import { SidePicker } from "@/components/core/side-picker";
import { Sheet } from "@/components/core/sheet";
import { Stage } from "@/components/stage/stage";
import { saveSuns } from "@/components/stage/sun-data";
import { SunLight } from "@/components/stage/sun-light";
import { DROPPED, isSave, takeDropped } from "@/lib/dropped";
import { fmtDate, fmtNumber } from "@/lib/format";
import { nodeKey } from "@/lib/core/model";
import { screenOf, type Spec } from "@/lib/core/screens";
import { kinship, sideOf, trunk, type Side } from "@/lib/core/versus";
import { results } from "@/lib/core/facts";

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

  useEffect(() => {
    // Two careers of the workspace make an address that can be opened again; a file has none.
    const q = new URLSearchParams(location.search);
    for (const k of ["a", "b"] as const) if (keys[k] && /^\d+$/.test(keys[k]!) && !(k === "a" && keys.a === inView)) q.set(k, keys[k]!); else q.delete(k);
    const next = `${location.pathname}${q.size ? `?${q}` : ""}`;
    if (next !== location.pathname + location.search) history.replaceState(null, "", next);
  }, [keys, inView]);
  const suns = useMemo(() => saveSuns(A, B), [A, B]);
  const apart = suns.links.filter((l) => l.hot).length;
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
  const side = (k: "a" | "b", s: Side | undefined) => (
    <section className={clsx("pair-side", over === k && "is-over")} aria-label={k === "a" ? "First save" : "Second save"} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(k); } }} onDragLeave={() => setOver(null)} onDrop={land(k)}>
      <b aria-hidden>{k.toUpperCase()}</b>
      <div className="min-w-0 flex-1">
        <h2>{s?.label ?? (k === "a" ? "First save" : "Second save")}</h2>
        <p>{s ? [s.core.career.asOf ? fmtDate(s.core.career.asOf.slice(0, 10)) : null, `${fmtNumber(new Set(results(s.core).map((r) => r.raceId)).size)} races`, `${fmtNumber(s.core.total)} records`, s.career == null ? "only open in this browser" : null].filter(Boolean).join(", ") : "Choose a career, or open or drop a save file."}</p>
        <SidePicker auto={k === "b"} label={k === "a" ? "First save" : "Second save"} value={keys[k]} side={s} not={k === "a" ? keys.b : keys.a} pick={pick(k)} file={dropped[k] ?? null} />
      </div>
    </section>
  );
  const link = A?.key === inView && B?.career != null ? `/core?open=${encodeURIComponent(`compare saves with=${B.key}`)}` : null;
  const told = suns.suns.map((x, i) => (x ? `${x.label}, ${x.note}, ${x.under}` : `${i ? "B" : "A"}, not chosen yet`)).join("; ");
  return (
    <div className="laid" data-pair>
      <Stage
        title="Compare saves"
        kicker="Matched by name and date"
        description="A save opened here stays in this browser."
        tall={!!(A ?? keys.a)}
        /* The picture has its room from the first moment on, so that nothing moves once the saves are read. */
        art={A || B || keys.a ? <SunLight data={suns} label={`Two saves side by side: ${told}.${A && B ? ` ${suns.links.length} races are in both, ${apart} of them ended differently.` : ""}`} /> : undefined}
        reads={A && B ? `Every ray is what a driver brought home from a weekend, race after race from the top, in the colour of the constructor. A thread joins a race that is in both; it takes colour where it ended differently, ${apart} of ${suns.links.length}.` : A || B ? "Every ray is what a driver brought home from a weekend, race after race from the top, in the colour of the constructor. The other side is still empty." : undefined}
      />
      <div className="pair">
        {side("a", A)}
        <button type="button" className="icon-btn" disabled={!keys.a || !keys.b} aria-label="Swap the two" title="Swap the two" onClick={swap}><ArrowLeftRight aria-hidden className="size-4" /></button>
        {side("b", B)}
      </div>
      {sc ? (
        <>
          <p className="pair-says">{kinship(A!.core, B!.core)}</p>
          <Sheet core={A!.core} sc={sc} spec={full} set={(n) => setSpec({ ...n, opt: Object.fromEntries(Object.entries(n.opt ?? {}).filter(([k]) => k !== "with")) })} open={open} say={say} label="Comparison" link={link} />
        </>
      ) : (
        <p className="pair-says">{keys.a && keys.b ? "Reading both…" : "Two saves are needed: careers of this workspace, or save files that are read here and stored nowhere."}</p>
      )}
      <p role="status" className="versus-note">{said}</p>
    </div>
  );
}
