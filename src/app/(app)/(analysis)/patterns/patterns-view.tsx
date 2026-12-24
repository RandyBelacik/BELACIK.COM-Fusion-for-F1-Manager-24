"use client";

import "@/components/stage/stage-analysis.css";
import { Fragment, useEffect, useRef, useState } from "react";
import { Waiting } from "@/components/core/wait";
import { Sheet, useGraph, useOpenPage, walkTabs } from "@/components/core/sheet";
import { ButtonLink, EmptyState, buttonClass } from "@/components/ui/misc";
import type { Core } from "@/lib/core/model";
import { readScreen, sayScreen, SCREENS, screenDef, screenOf, whyNone, type Spec } from "@/lib/core/screens";

const GROUPS = ["Patterns", "Records"] as const;
const ALL = GROUPS.flatMap((g) => SCREENS.filter((s) => s.group === g));

/** The windows of the groups "Patterns" and "Records" as one page. Its address names the window and its choices, by the line of the console. */
export function PatternsView({ career, year, show }: { career: number; /** One season is chosen. */ year?: string; show?: string }) {
  const { core, failed, again } = useGraph(career);
  if (failed) return <p className="core-sheet-wait">The records could not be read. <button type="button" className={buttonClass("secondary", "sm")} onClick={again}>Try again</button></p>;
  if (!core) return <Waiting>Reading the results…</Waiting>;
  if (!ALL.some((s) => s.has(core))) return <div className="panel-secondary"><EmptyState title="No race has been run" action={<ButtonLink href="/races">Open the calendar</ButtonLink>}>Patterns are read from results. They stand here after the first race of the career.</EmptyState></div>;
  return <Lab core={core} year={year} show={show} />;
}

function Lab({ core, year, show }: { core: Core; year?: string; show?: string }) {
  const list = ALL.filter((s) => s.has(core));
  const first = (id: string): Spec => (year && screenDef(id)!.season ? { id, year } : { id });
  const [spec, setSpec] = useState<Spec>(() => { const s = show ? readScreen(core, show) : null; return s && list.some((d) => d.id === s.id) ? { ...first(s.id), ...s } : first(list[0].id); });
  const [said, say] = useState("");
  const open = useOpenPage(core);
  const sc = screenOf(core, spec);
  const line = sayScreen(core, spec);
  const none = sc ? null : whyNone(core, spec);
  const at = Math.max(0, list.findIndex((s) => s.id === spec.id));
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    // The season of the page stands in the address already, so that another one chosen above is followed.
    q.set("show", spec.year === year ? sayScreen(core, { ...spec, year: undefined }) : line);
    history.replaceState(null, "", `${location.pathname}?${q}`);
  }, [core, line, spec, year]);
  // On a phone the list is a row wider than the window: the chosen one is moved into it.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-selected=true]");
    if (row.current && on && row.current.scrollWidth > row.current.clientWidth) row.current.scrollLeft = on.offsetLeft - row.current.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, [at]);
  const go = (i: number) => { setSpec(first(list[i].id)); say(""); };
  return (
    <div className="lab laid">
      <div ref={row} role="tablist" aria-label="Patterns and records" aria-orientation="vertical" className="lab-list" onKeyDown={(e) => walkTabs(e, list.length, at, go)}>
        {list.map((s, i) => <Fragment key={s.id}>{s.group !== list[i - 1]?.group && <p role="presentation" className="lab-group">{s.group}</p>}<button type="button" role="tab" id={`lab-${s.id}`} aria-controls="lab-sheet" aria-selected={i === at} tabIndex={i === at ? 0 : -1} onClick={() => go(i)}><b>{s.label}</b><span>{s.about}</span></button></Fragment>)}
      </div>
      <div id="lab-sheet" role="tabpanel" aria-labelledby={`lab-${spec.id}`} className="min-w-0">
        {sc && <Sheet core={core} sc={sc} spec={spec} set={setSpec} open={open} say={say} label={sc.title} link={`/core?open=${encodeURIComponent(line)}`}><header><h2>{sc.title}</h2>{sc.sub && <p>{sc.sub}</p>}</header></Sheet>}
        {none && (
          <section className="core-sheet grid min-h-56 content-center justify-items-center gap-4 p-6 text-center">
            <p className="max-w-96 text-fg-2">{none.say} {none.because}</p>
            {none.instead && <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setSpec(none.instead!)}>Show {none.instead.year}</button>}
          </section>
        )}
        <p role="status" className="versus-note">{said}</p>
      </div>
    </div>
  );
}
