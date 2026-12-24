"use client";

import "@/components/stage/stage-analysis.css";
import { Share2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Waiting } from "@/components/core/wait";
import { nameSeason, Sheet, useGraph, useOpenPage } from "@/components/core/sheet";
import { copyText } from "@/components/core/windows";
import { FilmLight, type FilmData } from "@/components/stage/film-light";
import { Stage } from "@/components/stage/stage";
import { Weekends } from "@/components/stage/weekends";
import { ButtonLink, EmptyState, buttonClass } from "@/components/ui/misc";
import { classified } from "@/lib/analytics/patterns";
import { fmtDate } from "@/lib/format";
import { parseDiary, type Diary } from "@/lib/core/diary";
import { results, standings } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import { sayScreen, screenOf, type Spec } from "@/lib/core/screens";
import { code, keyOf, raced, racesOf, seasonsAll, seasonsRun, yearOf } from "@/lib/core/screens/base";
import { plainMd, screenMarkdown } from "@/lib/core/screens/text";
import { useStored } from "@/lib/use-stored";

const NO_NOTES: Diary = {};
const TITLE = "Season log";
const ABOUT = "Weekend by weekend for one constructor, with room for your own notes.";

export function LogView({ career, year }: { career: number; /** Left out: every season. */ year?: string }) {
  const { core, failed, again } = useGraph(career);
  if (failed) return <><Stage title={TITLE} description={ABOUT} /><p className="core-sheet-wait">The records could not be read. <button type="button" className={buttonClass("secondary", "sm")} onClick={again}>Try again</button></p></>;
  if (!core) return <><Stage title={TITLE} description={ABOUT} /><Waiting>Reading the career…</Waiting></>;
  if (!results(core).length) return <><Stage title={TITLE} description={ABOUT} /><EmptyState title="No race has been run" action={<ButtonLink href="/races">Open the calendar</ButtonLink>}>The log fills after the first race of the career.</EmptyState></>;
  return <Log core={core} year={year} />;
}

/** The weekends of a constructor as frames; those to come of the newest season stay without a picture. */
function filmOf(core: Core, team: number, year?: string): FilmData {
  const all = results(core);
  const ran = new Set(all.map((r) => r.raceId));
  const own = Map.groupBy(all.filter((r) => r.teamId === team), (r) => r.raceId);
  const seasons = seasonsOf(core, year);
  const list = seasons.flatMap((s) => racesOf(core, s).map((r, i) => ({ r, no: i + 1, last: s === seasons.at(-1) }))).filter(({ r, last }) => ran.has(r) || last);
  const frames = list.map(({ r, no }) => {
    const l = own.get(r) ?? [];
    const cars = l.filter((q) => q.session === "race").map((q) => ({ from: q.gridPosition, to: q.finishPosition, points: q.points, out: !classified(q) }));
    return { no, code: code(core, r), name: core.nodes[r].n, date: core.nodes[r].t ?? null, href: core.nodes[r].href ?? null, run: ran.has(r), points: Math.round(l.reduce((n, q) => n + q.points, 0) * 100) / 100, cars };
  });
  return { frames, color: core.nodes[team].c ?? null, most: Math.max(0, ...frames.map((f) => f.points)), field: Math.max(2, ...all.map((r) => Math.max(r.gridPosition ?? 0, r.finishPosition ?? 0))) };
}

const cents = (n: number) => Math.round(n * 100) / 100;
const summed = (film: FilmData) => film.frames.map((f, i) => ({ key: `${f.date} ${f.name}`, code: f.code, name: f.name, href: f.href, points: f.run ? f.points : null, total: cents(film.frames.slice(0, i + 1).reduce((n, x) => n + x.points, 0)) }));

function Log({ core, year }: { core: Core; year?: string }) {
  const first = core.career.playerTeam ?? standings(core, seasonsRun(core).at(-1)!, "team")[0]?.key ?? raced(core, "team")[0];
  const [spec, setSpec] = useState<Spec>({ id: "log", ...(year ? { year } : { opt: { span: "all" } }), keys: [keyOf(core, first)] });
  const [said, say] = useState("");
  const open = useOpenPage(core);
  const [notes, setNotes] = useStored<Diary>(`core:diary:${core.career.id}`, NO_NOTES, parseDiary);
  const sc = screenOf(core, spec);
  const team = sc?.nodes?.[0] ?? first;
  const film = useMemo(() => filmOf(core, team, spec.year), [core, team, spec.year]);
  if (!sc) return null;
  // Left out: the notes of every season.
  const at = spec.year;
  const run = film.frames.filter((f) => f.run);
  const best = film.most > 0 ? run.findLast((f) => f.points === film.most) : undefined;
  const points = Math.round(run.reduce((n, f) => n + f.points, 0) * 100) / 100;
  const [from, to] = [run[0]?.date, run.at(-1)?.date];
  return (
    <div className="laid">
      <Stage
        title={TITLE}
        kicker={<>{core.nodes[team].n}{from && to && <span className="text-fg-3">{fmtDate(from.slice(0, 10))} to {fmtDate(to.slice(0, 10))}</span>}</>}
        color={film.color}
        tall
        art={<FilmLight data={film} label={`${run.length} weekends of ${core.nodes[team].n} as the frames of a film, the newest in front. In each both cars run from their place on the grid to their place at the flag.${best ? ` The brightest is the ${best.name} with ${best.points} points.` : ""}`} />}
        reads={`One frame is one weekend, the newest in front. In it each car runs from its place on the grid to its place at the flag, first place at the top. The strong lines scored, the orange ones stopped early, and a frame is as strong as its points.${film.frames.length > run.length ? " Empty frames are still to come." : ""}`}
        meta={[{ label: "Weekends", value: run.length }, { label: "Points", value: points }, ...(best ? [{ label: "Best weekend", value: <>{best.points}<small>{best.name}</small></> }] : [])]}
      />
      {film.frames.length <= 30 && <Weekends color={film.color} label={`Points of ${core.nodes[team].n}, weekend by weekend`} list={summed(film)} />}
      <Sheet core={core} sc={sc} spec={spec} set={(s) => { setSpec(s); nameSeason(core, s.year); }} open={open} say={say} label={sc.title} link={`/core?open=${encodeURIComponent(sayScreen(core, spec))}`} />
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
    <section aria-label="Your notes" className="log-notes">
      <h2>Your notes</h2>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-col gap-1 text-xs text-fg-2">
          Weekend
          <select className="field" value={race} onChange={(e) => setRace(Number(e.target.value))}>
            {(year ? races : races.toReversed()).map(({ r, i }) => <option key={r} value={r}>{`${i + 1}. ${core.nodes[r].n}${notes[keyOf(core, r)] ? ", noted" : ""}`}</option>)}
          </select>
        </label>
        <button type="button" className={`${buttonClass("ghost", "sm")} ml-auto`} onClick={post}><Share2 aria-hidden className="size-3.5" />Copy log and notes as a post</button>
      </div>
      <textarea aria-label={`Note to the ${core.nodes[race].n}`} placeholder="What the results do not say" maxLength={2000} value={notes[key] ?? ""} onChange={(e) => write(e.target.value)} />
      {list.length > 0 && (
        <ul>
          {list.map(([r, t]) => <li key={r}><button type="button" className="link" onClick={() => setRace(r)}>{core.nodes[r].n}</button><span>{t}</span></li>)}
        </ul>
      )}
      <p className="text-xs text-fg-3">Notes stay in this browser. The post is Markdown, so tables stay tables on Reddit and on forums.</p>
    </section>
  );
}
