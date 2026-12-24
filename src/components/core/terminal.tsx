"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import type { Core } from "@/lib/core/model";
import type { Found } from "@/lib/core/secrets";
import { Art, LampTest, Play } from "./secret";

export type LogRow = { label: string; sub?: string; value?: string; node?: number; /** A line to run. */ line?: string };
export type Log = { id: number; line: string; /** What the line did, in a sentence. */ say?: string; text?: string; rows?: LogRow[]; bad?: boolean; tries?: string[]; /** Nothing but the terminal shows it, so it is said as well. */ silent?: boolean; art?: Found["art"]; play?: Found["play"]; game?: Found["game"]; /** Has no other place than the terminal, so that it opens. */ shows?: boolean };

/** What was typed and what came of it. Names open their file, lines run again. */
export function Terminal({ core, log, run, open, point, close, tall, setTall }: { core: Core; log: Log[]; run: (line: string) => void; open: (i: number) => void; point: (i: number | null) => void; close: () => void; tall: number; setTall: (n: number) => void }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (end.current) end.current.scrollTop = end.current.scrollHeight; }, [log, tall]);
  const clamp = (n: number) => Math.min(78, Math.max(16, Math.round(n)));
  return (
    <section aria-label="Terminal" className="core-term" style={{ height: `${tall}dvh` }}>
      <span
        role="separator" aria-orientation="horizontal" aria-label="Height of the terminal" aria-valuenow={tall} aria-valuemin={16} aria-valuemax={78} tabIndex={0} className="core-term-grip"
        onKeyDown={(e) => { const d = { ArrowUp: 4, ArrowDown: -4 }[e.key]; if (d) { e.preventDefault(); setTall(clamp(tall + d)); } }}
        onPointerDown={(e) => {
          e.preventDefault();
          const el = e.currentTarget;
          const [y, was, room] = [e.clientY, tall, (el.closest<HTMLElement>(".core-stage") ?? document.documentElement).clientHeight];
          el.setPointerCapture(e.pointerId);
          const move = (m: PointerEvent) => setTall(clamp(was + ((y - m.clientY) / room) * 100));
          const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerup", up);
          el.addEventListener("pointercancel", up);
        }}
      />
      <header>
        <span>Terminal</span>
        <span className="core-val max-sm:hidden">man, screens, lines, cls, exit</span>
        <button type="button" className="core-tool ml-auto" aria-label="Close the terminal" title="Close the terminal" onClick={close}><X aria-hidden className="size-4" /></button>
      </header>
      <div ref={end} className="core-term-log" role="log" aria-label="Lines and answers" tabIndex={0}>
        <p className="core-term-hello">Fusion Core, build {process.env.NEXT_PUBLIC_BUILD_VERSION || "0.1.dev"}. {core.career.name}: {core.total.toLocaleString("en-GB")} records in {core.sets.length} kinds.<br />Type a name, a question or a window. <button type="button" onClick={() => run("man terminal")}>man terminal</button> <button type="button" onClick={() => run("screens")}>screens</button> <button type="button" onClick={() => run("status")}>status</button></p>
        {log.map((l) => (
          <div key={l.id} data-bad={l.bad || undefined}>
            <p className="core-term-line"><span aria-hidden>&gt; </span><button type="button" title="Run again" onClick={() => run(l.line)}>{l.line}</button></p>
            {l.say && <p>{l.say}</p>}
            {l.text && <pre>{l.text}</pre>}
            {l.art && <Art rows={l.art} />}
            {l.play && <Play {...l.play} />}
            {l.game === "lamps" && <LampTest />}
            {l.rows && (
              <ul>
                {l.rows.map((r, i) => {
                  const inner = <><span>{r.label}{r.sub && <small>{r.sub}</small>}</span>{r.value != null && <b>{r.value}</b>}</>;
                  return <li key={i} data-n={r.node}>{r.node != null && r.node >= 0 ? <button type="button" onClick={() => open(r.node!)} onPointerEnter={() => point(r.node!)} onPointerLeave={() => point(null)}>{inner}</button> : r.line ? <button type="button" onClick={() => run(r.line!)}>{inner}</button> : <div>{inner}</div>}</li>;
                })}
              </ul>
            )}
            {l.tries && l.tries.length > 0 && <p>Try {l.tries.map((t, i) => <span key={t}>{i > 0 && ", "}<button type="button" onClick={() => run(t)}>{t}</button></span>)}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}
