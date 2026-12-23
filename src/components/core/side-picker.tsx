"use client";

import { FileUp, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fmtDate } from "@/lib/format";
import type { Side } from "@/lib/core/versus";
import { sideOfCareer, sideOfFile, storedCareers, type Stored } from "./beside";

export const careerLine = (c: Stored) => `${c.name}${c.asOf ? `, ${fmtDate(c.asOf.slice(0, 10))}` : ""}${c.demo ? " (demo)" : ""}`;

/**
 * Chooses one side of a comparison: a career of the workspace, or a save that is only read here. `value` is the key of
 * the side in use; a career that is named but not read yet, from a link, is fetched at once.
 */
export function SidePicker({ label, value, side, not, pick, file, auto }: { /** Takes the only other career by itself. */ auto?: boolean; label: string; value: string | undefined; side: Side | undefined; /** Career that stands on the other side. */ not?: string | null; pick: (s: Side) => void; /** A file that was dropped on it. */ file?: File | null }) {
  const [careers, setCareers] = useState<Stored[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const stop = useRef<AbortController | null>(null);
  const done = useRef(pick);
  useEffect(() => { done.current = pick; });
  useEffect(() => {
    let on = true;
    storedCareers().then((l) => on && setCareers(l), () => on && setCareers([]));
    return () => { on = false; stop.current?.abort(); };
  }, []);

  const run = async (text: string, make: (signal: AbortSignal) => Promise<Side>, failed: string) => {
    stop.current?.abort();
    const mine = (stop.current = new AbortController());
    setBad(null);
    setBusy(text);
    try {
      const s = await make(mine.signal);
      if (!mine.signal.aborted) done.current(s);
    } catch (e) {
      // The reader says what is wrong with a file in its own words.
      if (!mine.signal.aborted) setBad(e instanceof Error && e.name !== "TypeError" && e.message.length > 12 ? e.message : failed);
    } finally {
      if (stop.current === mine) setBusy(null);
    }
  };
  const career = (id: number) => run("Reading the career", () => sideOfCareer({ id }), "The career could not be read.");
  const open = (f: File) => run("Opening the file", (signal) => sideOfFile(f, setBusy, signal), "The save could not be read in this browser.");
  const start = useRef({ career, open });
  useEffect(() => { start.current = { career, open }; });

  const named = value && /^\d+$/.test(value) && !side ? Number(value) : null;
  useEffect(() => { if (named != null) void start.current.career(named); }, [named]);
  useEffect(() => { if (file) void start.current.open(file); }, [file]);

  const only = careers?.filter((c) => String(c.id) !== not && !c.demo) ?? [];
  const first = auto && !value && !file && only.length === 1 ? only[0].id : null;
  useEffect(() => { if (first != null) void start.current.career(first); }, [first]);

  const options = (careers ?? []).filter((c) => String(c.id) !== not);
  return (
    <span className="core-beside" role="group" aria-label={label}>
      <select aria-label={label} value={side ? side.key : ""} disabled={!!busy} onChange={(e) => e.target.value && /^\d+$/.test(e.target.value) && career(Number(e.target.value))}>
        {!side && <option value="">{careers && !options.length ? "No other career stored" : "Choose a career"}</option>}
        {side && !options.some((c) => String(c.id) === side.key) && <option value={side.key}>{side.label}</option>}
        {options.map((c) => <option key={c.id} value={c.id}>{careerLine(c)}</option>)}
      </select>
      <button type="button" disabled={!!busy} title="Read in this browser only: nothing is sent or stored" onClick={() => input.current?.click()}><FileUp aria-hidden className="size-3.5" />Open a save file</button>
      <input ref={input} type="file" accept=".sav,.db,.sqlite" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void open(f); }} />
      <span role="status" className="core-beside-says" data-bad={bad ? "" : undefined}>
        {busy ? <>{busy}…<button type="button" aria-label="Cancel" title="Cancel" onClick={() => { stop.current?.abort(); stop.current = null; setBusy(null); }}><X aria-hidden className="size-3" /></button></> : bad}
      </span>
    </span>
  );
}
