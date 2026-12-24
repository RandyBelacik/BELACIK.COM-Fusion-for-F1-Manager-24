"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";
import { Waiting } from "@/components/core/wait";
import { nameSeason, Sheet, useGraph, useOpenPage } from "@/components/core/sheet";
import { copyText } from "@/components/core/windows";
import { ButtonLink, EmptyState, buttonClass } from "@/components/ui/misc";
import { parseDiary, type Diary } from "@/lib/core/diary";
import { results, standings } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import { sayScreen, screenOf, type Spec } from "@/lib/core/screens";
import { keyOf, raced, racesOf, seasonsAll, seasonsRun, yearOf } from "@/lib/core/screens/base";
import { plainMd, screenMarkdown } from "@/lib/core/screens/text";
import { useStored } from "@/lib/use-stored";

const NO_NOTES: Diary = {};

export function LogView({ career, year }: { career: number; /** Left out: every season. */ year?: string }) {
  const { core, failed, again } = useGraph(career);
  if (failed) return <p className="core-sheet-wait">The records could not be read. <button type="button" className={buttonClass("secondary", "sm")} onClick={again}>Try again</button></p>;
  if (!core) return <Waiting>Reading the career…</Waiting>;
  if (!results(core).length) return <div className="panel-secondary"><EmptyState title="No race has been run" action={<ButtonLink href="/races">Open the calendar</ButtonLink>}>The log fills after the first race of the career.</EmptyState></div>;
  return <Log core={core} year={year} />;
}

function Log({ core, year }: { core: Core; year?: string }) {
  const first = core.career.playerTeam ?? standings(core, seasonsRun(core).at(-1)!, "team")[0]?.key ?? raced(core, "team")[0];
  const [spec, setSpec] = useState<Spec>({ id: "log", ...(year ? { year } : { opt: { span: "all" } }), keys: [keyOf(core, first)] });
  const [said, say] = useState("");
  const open = useOpenPage(core);
  const [notes, setNotes] = useStored<Diary>(`core:diary:${core.career.id}`, NO_NOTES, parseDiary);
  const sc = screenOf(core, spec);
  if (!sc) return null;
  // Left out: the notes of every season.
  const at = spec.year;
  return (
    <div>
      <Sheet core={core} sc={sc} spec={spec} set={(s) => { setSpec(s); nameSeason(core, s.year); }} open={open} say={say} label={sc.title} link={`/core?open=${encodeURIComponent(sayScreen(core, spec))}`}><header><h2>{sc.title}</h2>{sc.sub && <p>{sc.sub}</p>}</header></Sheet>
      <Notes key={at ?? "all"} core={core} year={at} notes={notes} setNotes={setNotes} post={() => copyText([screenMarkdown(core, sc, "log", Infinity), ...written(core, at, notes).map(([r, t]) => `**${plainMd(core.nodes[r].n)}**  \n${t}`)].join("\n\n"), say, "The log and your notes are copied as a post.")} />
      <p role="status" className="versus-note">{said}</p>
    </div>
  );
}

const seasonsOf = (core: Core, year?: string) => (year ? seasonsAll(core).filter((i) => yearOf(core, i) === year) : seasonsRun(core));
const written = (core: Core, year: string | undefined, notes: Diary) => seasonsOf(core, year).flatMap((s) => racesOf(core, s)).flatMap((r): [number, string][] => (notes[keyOf(core, r)] ? [[r, notes[keyOf(core, r)]]] : []));

/** A line of your own to a weekend. */
function Notes({ core, year, notes, setNotes, post }: { core: Core; year?: string; notes: Diary; setNotes: (n: Diary) => void; post: () => void }) {
  const races = seasonsOf(core, year).flatMap((s) => racesOf(core, s).map((r, i) => ({ r, i })));
  const run = new Set(results(core).map((r) => r.raceId));
  const [race, setRace] = useState(() => (races.findLast(({ r }) => run.has(r)) ?? races[0])?.r);
  const list = written(core, year, notes);
  if (race == null) return null;
  const key = keyOf(core, race);
  const write = (text: string) => { const next = { ...notes }; if (text) next[key] = text; else delete next[key]; setNotes(next); };
  return (
    <section aria-label="Your notes" className="border border-t-0 border-line bg-panel p-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-col gap-1 text-xs text-fg-3">
          Your note to
          <select className="field" value={race} onChange={(e) => setRace(Number(e.target.value))}>
            {(year ? races : races.toReversed()).map(({ r, i }) => <option key={r} value={r}>{`${i + 1}. ${core.nodes[r].n}${notes[keyOf(core, r)] ? ", noted" : ""}`}</option>)}
          </select>
        </label>
        <button type="button" className={`${buttonClass("secondary", "sm")} ml-auto`} onClick={post}><Share2 aria-hidden className="size-3.5" />Copy log and notes as a post</button>
      </div>
      <textarea className="field mt-2 min-h-20 w-full !h-auto py-2" aria-label={`Note to the ${core.nodes[race].n}`} placeholder="What the results do not say" maxLength={2000} value={notes[key] ?? ""} onChange={(e) => write(e.target.value)} />
      {list.length > 0 && (
        <ul className="mt-2 divide-y divide-line border-t border-line text-[13px]">
          {list.map(([r, t]) => <li key={r} className="flex gap-3 py-1.5"><button type="button" className="link shrink-0 text-left" onClick={() => setRace(r)}>{core.nodes[r].n}</button><span className="min-w-0 whitespace-pre-line text-fg-2">{t}</span></li>)}
        </ul>
      )}
      <p className="mt-2 text-xs text-fg-3">Notes stay in this browser. The post is Markdown, so tables stay tables on Reddit and on forums.</p>
    </section>
  );
}
