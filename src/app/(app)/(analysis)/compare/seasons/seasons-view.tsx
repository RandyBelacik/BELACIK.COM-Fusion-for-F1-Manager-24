"use client";

import "@/components/stage/stage-analysis.css";
import { ArrowLeftRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Waiting } from "@/components/core/wait";
import { Sheet, useGraph, useOpenPage } from "@/components/core/sheet";
import { Stage } from "@/components/stage/stage";
import { firstSun, seasonSuns } from "@/components/stage/sun-data";
import { SunLight } from "@/components/stage/sun-light";
import { ButtonLink, EmptyState, buttonClass } from "@/components/ui/misc";
import { finished, standings } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import { sayScreen, screenDef, screenOf, type Spec } from "@/lib/core/screens";
import { seasonsRun, yearOf } from "@/lib/core/screens/base";

const TITLE = "Compare seasons";
/** The page is the window of the Core under a picture of the two seasons. */
export function SeasonsView({ career, a, b, view }: { career: number; a?: string; b?: string; view?: string }) {
  const { core, failed, again } = useGraph(career);
  if (failed) return <><Stage title={TITLE} /><p className="core-sheet-wait">The records could not be read. <button type="button" className={buttonClass("secondary", "sm")} onClick={again}>Try again</button></p></>;
  if (!core) return <><Stage title={TITLE} /><Waiting>Reading the seasons…</Waiting></>;
  if (seasonsRun(core).length < 2) return <><One core={core} /><EmptyState title="One season so far" action={<ButtonLink href="/seasons">Open the season</ButtonLink>}>Two seasons with results are needed. They stand here as soon as a save with a second season is imported.</EmptyState></>;
  return <Two core={core} a={a} b={b} view={view} />;
}

/** The season there is, beside the empty place of the next. */
function One({ core }: { core: Core }) {
  const sun = useMemo(() => { const s = seasonsRun(core)[0]; return s == null ? null : firstSun(core, s); }, [core]);
  const s = sun?.suns[0];
  if (!s) return <Stage title={TITLE} />;
  return <Stage title={TITLE} kicker={s.label} art={<SunLight data={sun} links label={`The season ${s.label}, ${s.races.length} ${s.races.length === 1 ? "race" : "races"}. The place beside it is empty.`} />} reads="Each ray is a weekend of a driver, as long as its points. The empty disc is the place of the next season." />;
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
  const suns = useMemo(() => seasonSuns(core, run[years.indexOf(ya)], run[years.indexOf(yb)]), [core, ya, yb]); // eslint-disable-line react-hooks/exhaustive-deps
  const again = suns.links.filter((l) => l.hot).length;
  const put = (year: string, and: string) => setSpec((s) => ({ ...s, year, opt: { ...s.opt, and } }));
  const choose = (side: "a" | "b") => {
    const year = side === "a" ? ya : yb;
    return (
      <select className="field versus-year" aria-label={side === "a" ? "First season" : "Second season"} value={year} onChange={(e) => (side === "a" ? put(e.target.value, e.target.value === yb ? ya : yb) : put(e.target.value === ya ? yb : ya, e.target.value))}>
        {years.toReversed().map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
    );
  };
  const facts = [ya, yb].map((y) => {
    const s = run[years.indexOf(y)];
    const top = standings(core, s)[0];
    const by = standings(core, s, "team")[0];
    return { label: `${finished(core, s) ? "Champions" : "Lead"} ${y}`, value: top || by ? <>{top ? core.nodes[top.key].n : "—"}<small>{by ? core.nodes[by.key].n : "—"}</small></> : null };
  });
  const said1 = suns.suns.map((s) => (s ? `${s.label}, ${s.races.length} ${s.races.length === 1 ? "race" : "races"}, ${s.under === "champion" ? "champion" : "led by"} ${s.note ?? "nobody"}` : "")).join("; ");
  return (
    <div className="laid">
      <Stage
        title={TITLE}
        kicker={<>{ya} and {yb}</>}
        tall
        art={<SunLight data={suns} links label={`Two seasons side by side: ${said1}. The same driver won again at ${again} of ${suns.links.length} circuits that both visited, over all races run so far.`} />}
        reads="Each ray is a weekend of a driver, over all races run so far. A thread joins the races both years held at one circuit, lit where the same driver won again."
        meta={facts}
        actions={<>{choose("a")}<button type="button" className="icon-btn" aria-label="Swap the two" title="Swap the two" onClick={() => put(yb, ya)}><ArrowLeftRight aria-hidden className="size-4" /></button>{choose("b")}</>}
      />
      {sc && <Sheet core={core} sc={sc} spec={spec} set={setSpec} open={open} say={say} label="Comparison" without={["year", "and"]} link={`/core?open=${encodeURIComponent(sayScreen(core, spec))}`} />}
      <p role="status" className="versus-note">{said}</p>
    </div>
  );
}
