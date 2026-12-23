"use client";

import { ArrowLeftRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MiniCore } from "@/components/core/mini-core";
import { Sheet, useGraph, useOpenPage } from "@/components/core/sheet";
import { ButtonLink, EmptyState, buttonClass } from "@/components/ui/misc";
import { fmtNumber } from "@/lib/format";
import { finished, results, standings } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import { sayScreen, screenDef, screenOf, type Spec } from "@/lib/core/screens";
import { seasonsRun, yearOf } from "@/lib/core/screens/base";

/** The page is the window of the Core with a plate for each season, and one Core in which both are lit. */
export function SeasonsView({ career, season, a, b, view }: { career: number; season: number; a?: string; b?: string; view?: string }) {
  const { core, failed, again } = useGraph(season, career);
  if (failed) return <p className="core-sheet-wait">The records could not be read. <button type="button" className={buttonClass("secondary", "sm")} onClick={again}>Try again</button></p>;
  if (!core) return <p className="core-sheet-wait" role="status">Reading the seasons…</p>;
  if (seasonsRun(core).length < 2) return <div className="panel-secondary"><EmptyState title="One season so far" action={<ButtonLink href="/seasons">Open the season</ButtonLink>}>Two seasons with results are needed. They stand here as soon as a save with a second season is imported.</EmptyState></div>;
  return <Two core={core} a={a} b={b} view={view} />;
}

function Two({ core, a, b, view }: { core: Core; a?: string; b?: string; view?: string }) {
  const run = seasonsRun(core);
  const years = run.map((s) => yearOf(core, s));
  const [spec, setSpec] = useState<Spec>(() => {
    const second = b && years.includes(b) ? b : a && years.includes(a) ? (years[years.indexOf(a) + 1] ?? years.find((y) => y !== a)!) : years.at(-1)!;
    const first = a && years.includes(a) && a !== second ? a : (years[years.indexOf(second) - 1] ?? years.find((y) => y !== second)!);
    return { id: "seasons", year: first, opt: { and: second }, ...(view && screenDef("seasons")!.views.some(([v]) => v === view) ? { view } : {}) };
  });
  const [said, say] = useState("");
  const open = useOpenPage(core);
  const sc = screenOf(core, spec);
  const [ya, yb] = [spec.year!, spec.opt!.and];
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    q.set("a", ya);
    q.set("b", yb);
    if (spec.view) q.set("view", spec.view); else q.delete("view");
    history.replaceState(null, "", `${location.pathname}?${q}`);
  }, [ya, yb, spec.view]);
  // Every race of the two seasons, whatever part of them is counted below.
  const [lit, second] = useMemo(() => [ya, yb].map((y) => new Set(results(core).filter((r) => r.seasonId === run[years.indexOf(y)]).map((r) => r.raceId))), [core, ya, yb]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (year: string, and: string) => setSpec((s) => ({ ...s, year, opt: { ...s.opt, and } }));
  const plate = (side: "a" | "b") => {
    const year = side === "a" ? ya : yb;
    const s = run[years.indexOf(year)];
    const races = side === "a" ? lit.size : second.size;
    const top = standings(core, s)[0];
    const by = standings(core, s, "team")[0];
    return (
      <section className={`versus-side is-${side}`} aria-label={side === "a" ? "First season" : "Second season"}>
        <b aria-hidden>{side.toUpperCase()}</b>
        <div className="min-w-0 flex-1">
          <h2>{year}</h2>
          <p>{fmtNumber(races)} {races === 1 ? "race" : "races"}{finished(core, s) ? "" : " so far"}</p>
          <dl className="versus-facts">
            <div><dt>{finished(core, s) ? "Champion" : "Leads"}</dt><dd>{top ? core.nodes[top.key].n : "—"}</dd></div>
            <div><dt>Constructors</dt><dd>{by ? core.nodes[by.key].n : "—"}</dd></div>
          </dl>
          <select className="field field-sm" aria-label={side === "a" ? "First season" : "Second season"} value={year} onChange={(e) => (side === "a" ? put(e.target.value, e.target.value === yb ? ya : yb) : put(e.target.value === ya ? yb : ya, e.target.value))}>
            {years.toReversed().map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </section>
    );
  };
  return (
    <div className="versus">
      <div className="versus-sides is-seasons">
        {plate("a")}
        <div className="versus-middle">
          <MiniCore core={core} lit={lit} second={second} className="versus-both" />
          <button type="button" className="versus-swap" aria-label="Swap the two" title="Swap the two" onClick={() => put(yb, ya)}><ArrowLeftRight aria-hidden className="size-4" /></button>
        </div>
        {plate("b")}
      </div>
      {sc && <Sheet core={core} sc={sc} spec={spec} set={setSpec} open={open} say={say} label="Comparison" without={["year", "and"]} link={`/core?open=${encodeURIComponent(sayScreen(core, spec))}`} />}
      <p role="status" className="versus-note">{said}</p>
    </div>
  );
}
