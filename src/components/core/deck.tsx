"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ContextSeason } from "@/components/layout/context-bar";
import { useCareerSeason, useShownView } from "@/components/layout/season-in-view";
import { parseView } from "@/lib/context";
import { APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance } from "@/lib/appearance";
import type { Core } from "@/lib/core/model";
import { useStored } from "@/lib/use-stored";

const Live = dynamic(() => import("./deck-live"), { ssr: false });

/**
 * The Core on every page: its console at the lower edge, its windows over the page and its picture behind it. The page
 * comes first: the graph is fetched when the browser has nothing else to do, or as soon as the line is used.
 */
export function Deck({ seasons, current }: { seasons: ContextSeason[]; current: string }) {
  const pathname = usePathname();
  const { career, season } = useCareerSeason(seasons, current);
  const { every } = parseView(useShownView());
  if (pathname === "/core" || career == null) return null;
  return <Bar key={career} career={career} year={season?.year ?? null} every={every} pathname={pathname} />;
}

function Bar({ career, year, every, pathname }: { career: number; /** Null: no season was chosen. */ year: number | null; /** The whole career was asked for on every page. */ every: boolean; pathname: string }) {
  const [core, setCore] = useState<Core | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  /** Enter was pressed before the records were there: the line runs as soon as they are. */
  const [sent, setSent] = useState(false);
  const [asked, setAsked] = useState(false);
  const [look] = useStored(APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance);
  const input = useRef<HTMLInputElement>(null);
  // Pages that hold a Core of their own do without the one behind them.
  const behind = look.behind === "on" && !/^\/(compare\/(saves|seasons)|data\/import)$/.test(pathname);
  useEffect(() => {
    if (core || failed) return;
    let on = true;
    const load = () => import("./graph").then(({ graphFor }) => graphFor(career)).then((c) => on && setCore(c)).catch(() => on && setFailed(true));
    // On a narrow window nothing is drawn behind the page, so the records are only fetched for the line.
    const calm = look.behind === "on" && matchMedia("(width >= 64rem)").matches && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (asked) load();
    else if (calm) {
      const idle = "requestIdleCallback" in window ? requestIdleCallback(load, { timeout: 2500 }) : undefined;
      const later = idle == null ? setTimeout(load, 900) : undefined;
      return () => { on = false; if (idle != null) cancelIdleCallback(idle); clearTimeout(later); };
    }
    return () => { on = false; };
  }, [asked, look.behind, career, core, failed]);
  if (core) return <Live core={core} year={year} every={every} pathname={pathname} start={sent ? "" : text} send={sent ? text : ""} focus={asked} behind={behind} />;
  return (
    <div className="deck no-print">
      <div className="deck-row">
        <form className="core-console" role="search" aria-label="Ask the Core" onSubmit={(e) => { e.preventDefault(); setAsked(true); setFailed(false); setSent(!!text.trim()); }}>
          <label htmlFor="deck-first" className="core-prompt"><span aria-hidden>&gt;</span><span className="sr-only">Name, question or query</span></label>
          <input id="deck-first" ref={input} value={text} onChange={(e) => { setText(e.target.value); setSent(false); }} onFocus={() => { setAsked(true); setFailed(false); }} placeholder={failed ? "The records could not be read. Press Enter to try again" : HINT} autoComplete="off" autoCapitalize="off" spellCheck={false} />
        </form>
      </div>
    </div>
  );
}
export const HINT = "Ask, or open a window over this page";
