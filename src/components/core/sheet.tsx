"use client";

import { Atom, Clapperboard, Swords, Copy, Download, Share2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { ButtonLink, buttonClass } from "@/components/ui/misc";
import { useSeasonHref } from "@/components/layout/season-in-view";
import { careerView, usualOf } from "@/lib/context";
import { nodeKey, type Core } from "@/lib/core/model";
import { changed, type Control, type Screen, type Spec } from "@/lib/core/screens";
import { seasonsAll, yearOf } from "@/lib/core/screens/base";
import { screenMarkdown, screenText } from "@/lib/core/screens/text";
import { duelLink, storyLink } from "@/lib/core/story";
import { graphFor } from "./graph";
import { Body, Choice, copyText, exportCsv, viewOf } from "./windows";

const quiet = () => {};

/** The records of the career on a page. `failed`: they could not be read. */
export function useGraph(career: number): { core: Core | null; failed: boolean; again: () => void } {
  const [core, setCore] = useState<Core | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let on = true;
    graphFor(career).then((c) => on && setCore(c), () => on && setFailed(true));
    return () => { on = false; };
  }, [career, turn]);
  return { core, failed, again: () => { setFailed(false); setTurn((n) => n + 1); } };
}
/** Writes the season a window laid out as a page shows into the address, so that the bar above, a reload and a copied link agree. */
export function nameSeason(core: Core, year: string | undefined) {
  const s = year ? seasonsAll(core).find((i) => yearOf(core, i) === year) : undefined;
  const q = new URLSearchParams(location.search);
  q.set("season", s != null ? String(core.nodes[s].id) : careerView(core.career.id, usualOf(location.pathname) !== "all"));
  history.replaceState(null, "", `${location.pathname}?${q}`);
}
/** From a name on a page to its own page, or to its file in the Core when it has none. */
export function useOpenPage(core: Core | null) {
  const router = useRouter();
  const to = useSeasonHref();
  return useCallback((i: number) => {
    const n = core?.nodes[i];
    if (n) router.push(to(n.href ?? `/core?node=${encodeURIComponent(nodeKey(n))}`));
  }, [core, router, to]);
}
/** The arrows walk a row of tabs. */
export function walkTabs(e: KeyboardEvent<HTMLElement>, count: number, at: number, go: (i: number) => void) {
  const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
  if (!d) return;
  e.preventDefault();
  const next = (at + d + count) % count;
  go(next);
  (e.currentTarget.querySelectorAll('[role="tab"]')[next] as HTMLElement | undefined)?.focus();
}

/** A window of the Core as a part of a page: the same screen, tabs, choices and drawing, without a frame to move. */
export function Sheet({ core, sc, spec, set, open, say, link, without, label, children }: {
  core: Core; sc: Screen; spec: Spec; set: (s: Spec) => void; open: (i: number) => void; say: (t: string) => void;
  /** Its address in the Core. */
  link: string | null;
  /** Choices that the page offers itself. */
  without?: string[]; label: string; children?: ReactNode;
}) {
  const view = viewOf(sc, spec);
  const shows = (c: Control) => !without?.includes(c.id) && (!c.only || c.only.includes(view?.id ?? ""));
  const at = view ? sc.views.indexOf(view) : 0;
  const told = storyLink(core, spec);
  const duel = duelLink(core, sc.run);
  return (
    <section className="core-sheet" aria-label={label}>
      {children}
      <div className="core-win-bar">
        {sc.views.length > 1 && (
          <div role="tablist" aria-label="View" className="core-tabs-in" onKeyDown={(e) => walkTabs(e, sc.views.length, at, (i) => set({ ...spec, view: sc.views[i].id }))}>
            {sc.views.map((v) => <button key={v.id} type="button" role="tab" aria-selected={v === view} tabIndex={v === view ? 0 : -1} onClick={() => set({ ...spec, view: v.id })}>{v.label}</button>)}
          </div>
        )}
        {sc.controls?.filter(shows).map((c) => <Choice key={c.id} c={c} set={(v) => set(changed(spec, c.id, v))} />)}
        <span className="core-sheet-tools">
          <button type="button" className={buttonClass("ghost", "sm")} onClick={() => exportCsv(core, sc, spec, say)}><Download aria-hidden className="size-3.5" />CSV</button>
          <button type="button" className={buttonClass("ghost", "sm")} onClick={() => copyText(screenText(core, sc, view?.id, 60), say, "Copied as text.")}><Copy aria-hidden className="size-3.5" />Copy</button>
          <button type="button" className={buttonClass("ghost", "sm")} title="Tables as Markdown, for Reddit and forums" onClick={() => copyText(screenMarkdown(core, sc, view?.id), say, "Copied as a post in Markdown.")}><Share2 aria-hidden className="size-3.5" />Post</button>
          {told && <ButtonLink variant="ghost" href={told} title="The career as a guided show in the Core" className="!h-7 !px-2.5 !text-xs"><Clapperboard aria-hidden className="size-3.5" />Story</ButtonLink>}
          {duel && <ButtonLink variant="ghost" href={duel} title="Both race each other through the Core, round by round" className="!h-7 !px-2.5 !text-xs"><Swords aria-hidden className="size-3.5" />Run it</ButtonLink>}
          {link && <ButtonLink variant="ghost" href={link} className="!h-7 !px-2.5 !text-xs"><Atom aria-hidden className="size-3.5" />In the Core</ButtonLink>}
        </span>
      </div>
      <div className="core-win-body"><Body core={core} spec={spec} until={Infinity} numbers={false} find="" open={open} record={quiet} point={quiet} /></div>
    </section>
  );
}
