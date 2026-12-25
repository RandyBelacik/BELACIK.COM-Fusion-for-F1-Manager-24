"use client";

import "@/components/stage/stage-analysis.css";
import { useEffect, useRef, useState } from "react";
import { Waiting } from "@/components/core/wait";
import { Sheet, useGraph, useOpenPage, walkTabs } from "@/components/core/sheet";
import { ButtonLink, EmptyState, buttonClass } from "@/components/ui/misc";
import type { Core } from "@/lib/core/model";
import { headline } from "@/lib/core/screens/text";
import { readScreen, sayScreen, SCREENS, screenDef, screenOf, whyNone, type ScreenDef, type Spec } from "@/lib/core/screens";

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
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    // The season of the page stands in the address already, so that another one chosen above is followed.
    q.set("show", spec.year === year ? sayScreen(core, { ...spec, year: undefined }) : line);
    history.replaceState(null, "", `${location.pathname}?${q}`);
  }, [core, line, spec, year]);
  const go = (id: string) => { setSpec(first(id)); say(""); };
  return (
    <div className="pr-book laid">
      <Index core={core} list={list} year={year} chosen={spec.id} go={go} />
      <div id="pr-sheet" role="tabpanel" aria-labelledby={`pr-${spec.id}`} className="min-w-0">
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

const idle = (f: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(f, { timeout: 2000 }) : setTimeout(f, 80)) as number;
const drop = (n: number) => ("cancelIdleCallback" in window ? cancelIdleCallback(n) : clearTimeout(n));

/** What can be asked, each with its answer in one line. The answers are worked out one after another while nothing else is to be done. */
function Index({ core, list, year, chosen, go }: { core: Core; list: ScreenDef[]; year?: string; chosen: string; go: (id: string) => void }) {
  const part = list.find((s) => s.id === chosen)?.group ?? GROUPS[0];
  const here = list.filter((s) => s.group === part);
  const at = here.findIndex((s) => s.id === chosen);
  const [says, setSays] = useState<Record<string, { what: string; value: string } | null>>({});
  useEffect(() => {
    const ids = [...list].sort((a, b) => Number(b.group === part) - Number(a.group === part)).map((s) => s.id);
    let n = 0;
    const next = () => {
      const id = ids[n++];
      if (!id) return;
      const sc = screenOf(core, year && screenDef(id)!.season ? { id, year } : { id });
      setSays((was) => ({ ...was, [id]: sc && headline(core, sc) }));
      t = idle(next);
    };
    let t = idle(next);
    return () => drop(t);
    // The order they are worked out in is that of the beginning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, year]);
  // On a phone the list is a row wider than the window: the chosen one is moved into it.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>("[aria-selected=true]");
    if (row.current && on && row.current.scrollWidth > row.current.clientWidth) row.current.scrollLeft = on.offsetLeft - row.current.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, [chosen]);
  return (
    <div className="pr-side">
      <div role="group" aria-label="Part" className="pr-parts">
        {GROUPS.filter((g) => list.some((s) => s.group === g)).map((g) => <button key={g} type="button" aria-pressed={g === part} onClick={() => g !== part && go(list.find((s) => s.group === g)!.id)}>{g}</button>)}
      </div>
      <div ref={row} role="tablist" aria-label={part} aria-orientation="vertical" className="pr-list" onKeyDown={(e) => walkTabs(e, here.length, at, (i) => go(here[i].id))}>
        {here.map((s, i) => (
          <button key={s.id} type="button" role="tab" id={`pr-${s.id}`} title={s.about} aria-controls="pr-sheet" aria-selected={i === at} tabIndex={i === at ? 0 : -1} onClick={() => go(s.id)}>
            <b>{s.label}</b><span>{says[s.id] ? <><i>{says[s.id]!.what}</i><em>{says[s.id]!.value}</em></> : says[s.id] === null && <i>{s.about}</i>}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
