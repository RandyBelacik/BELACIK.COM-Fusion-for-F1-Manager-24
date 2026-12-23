"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { Core } from "@/lib/core/model";
import { available, DESKS, SCREEN_GROUPS, type Spec } from "@/lib/core/screens";
import type { Kept, Windows } from "@/lib/core/windows";

/** Every window there is, sets of windows for one job, and the sets the user keeps. */
export function ScreenMenu({ core, state, openScreen, desk, kept, keepAs, forget }: { core: Core; state: Windows; openScreen: (s: Spec) => void; desk: (name: string) => void; kept: Kept[]; keepAs: (name: string) => void; forget: (name: string) => void }) {
  const [find, setFind] = useState("");
  const [name, setName] = useState("");
  const all = available(core);
  const q = find.trim().toLowerCase();
  const list = q ? all.filter((s) => `${s.label} ${s.about} ${s.words.join(" ")} ${s.views.map((v) => v[1]).join(" ")} ${s.group}`.toLowerCase().includes(q)) : all;
  const start = (id: string): Spec => (id === "scatter" ? { id, q: "salary vs points" } : id === "answer" ? { id, q: "wins by driver" } : id === "records" ? { id, q: "results" } : { id });
  const isOpen = new Set(state.list.map((w) => w.spec.id));
  return (
    <div className="core-screens">
      <input type="search" className="core-find" aria-label="Find a window" placeholder="Find a window" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && list[0]) { openScreen(start(list[0].id)); setFind(""); } }} />
      {!q && (
        <>
          <h2 className="core-head">For one job</h2>
          <ul className="core-desks">{DESKS.map((d) => <li key={d.id}><button type="button" title={d.about} onClick={() => desk(d.id)}><span>{d.label}</span><small>{d.about}</small></button></li>)}</ul>
        </>
      )}
      {SCREEN_GROUPS.map((g) => {
        const of = list.filter((s) => s.group === g);
        return of.length ? (
          <section key={g}>
            <h2 className="core-head">{g}</h2>
            <ul>{of.map((s) => <li key={s.id}><button type="button" className="core-row" title={s.about} onClick={() => openScreen(start(s.id))}><span aria-hidden className={isOpen.has(s.id) ? "core-mark is-seen" : "core-mark"} /><span className="min-w-0 flex-1 truncate">{s.label}</span>{isOpen.has(s.id) && <span className="sr-only">, open</span>}</button></li>)}</ul>
          </section>
        ) : null;
      })}
      {q && !list.length && <p className="core-note">No window for “{find}”. The console below answers questions too.</p>}
      {!q && (state.list.length > 0 || kept.length > 0) && (
        <>
          <h2 className="core-head">Your own sets</h2>
          <ul>{kept.map((k) => <li key={k.name} className="flex items-center"><button type="button" className="core-row" onClick={() => desk(k.name)}><span className="min-w-0 flex-1 truncate">{k.name}</span><span className="core-val">{k.list.length}</span></button><button type="button" className="core-tool" aria-label={`Forget ${k.name}`} onClick={() => forget(k.name)}><Trash2 aria-hidden className="size-3.5" /></button></li>)}</ul>
          {state.list.length > 0 && (
            <form className="core-keep" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { keepAs(name.trim()); setName(""); } }}>
              <input className="core-find" aria-label="Name for the open windows" placeholder="Keep the open windows as" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
              <button type="submit" className="core-tool" disabled={!name.trim()}>Keep</button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
