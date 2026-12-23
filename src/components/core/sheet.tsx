"use client";

import { Atom, Copy, Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { ButtonLink, buttonClass } from "@/components/ui/misc";
import { useSeasonHref } from "@/components/layout/season-in-view";
import { nodeKey, type Core } from "@/lib/core/model";
import { changed, type Control, type Screen, type Spec } from "@/lib/core/screens";
import { screenText } from "@/lib/core/screens/text";
import { graphFor } from "./graph";
import { Body, Choice, copyText, exportCsv, viewOf } from "./windows";

const quiet = () => {};

/** The records of the career on a page. `failed`: they could not be read. */
export function useGraph(season: number | null, career: number): { core: Core | null; failed: boolean; again: () => void } {
  const [core, setCore] = useState<Core | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let on = true;
    graphFor(season, career).then((c) => on && setCore(c), () => on && setFailed(true));
    return () => { on = false; };
  }, [season, career, turn]);
  return { core, failed, again: () => { setFailed(false); setTurn((n) => n + 1); } };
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
          {link && <ButtonLink variant="ghost" href={link} className="!h-7 !px-2.5 !text-xs"><Atom aria-hidden className="size-3.5" />In the Core</ButtonLink>}
        </span>
      </div>
      <div className="core-win-body"><Body core={core} spec={spec} until={Infinity} numbers={false} find="" open={open} record={quiet} point={quiet} /></div>
    </section>
  );
}
