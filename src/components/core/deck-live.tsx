"use client";

import { secret } from "@/lib/core/secrets";
import { AppWindow, PanelLeft, SquareTerminal, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSeasonHref } from "@/components/layout/season-in-view";
import { ofKind, type Core, type RecordRef } from "@/lib/core/model";
import { placeOf } from "@/lib/core/place";
import { readScreen, sayScreen, screenFor, screenOf, type Spec } from "@/lib/core/screens";
import { thoughtsOf } from "@/lib/core/thoughts";
import { arrange, closeAll, focus as toFront, front, openWindow, raiseAll, shown } from "@/lib/core/windows";
import { useFollowed } from "@/components/layout/follow";
import { whoOf, withFollowed } from "@/lib/follow";
import { useStored } from "@/lib/use-stored";
import { Backdrop, type Glow } from "./backdrop";
import { Console } from "./console";
import { HINT } from "./deck";
import { brush } from "./plot";
import { ScreenMenu } from "./screen-menu";
import { TAKEN } from "./seek";
import { Terminal } from "./terminal";
import { useShell, useWindows } from "./use-shell";
import { useThoughts } from "./use-thoughts";
import { copyText, WindowArea, WindowBar } from "./windows";

const parseTall = (raw: unknown, fallback: number) => (typeof raw === "number" && raw >= 16 && raw <= 78 ? raw : fallback);
const nothing = () => {};

/** The windows are those of the Core, kept in one place: what is opened here is open there, and the other way round. */
export default function DeckLive({ core, year, every, pathname, start, send, focus, behind }: { /** A line that was sent before the records were there. */ send: string; core: Core; year: number | null; every: boolean; pathname: string; start: string; focus: boolean; behind: boolean }) {
  const router = useRouter();
  const to = useSeasonHref();
  const wm = useWindows(core);
  // The windows stand over one page. Going to another page puts them aside.
  const [upAt, setUpAt] = useState<string | null>(null);
  const [menuAt, setMenuAt] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; id: number } | null>(null);
  const [tall, setTall] = useStored("core:terminal", 38, parseTall);
  const [starred, setStarred] = useFollowed();
  const input = useRef<HTMLInputElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const line = useRef("");
  const up = upAt === pathname && wm.state.list.length > 0;
  const menu = menuAt === pathname;
  const say = useCallback((text: string) => setNotice({ text, id: performance.now() }), []);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(null), 5000); return () => clearTimeout(t); }, [notice]);
  useEffect(() => { if (focus) input.current?.focus(); }, [focus]);

  const openScreen = useCallback((s: Spec, again = false) => { wm.set((d) => openWindow(d, s, again)); setUpAt(pathname); if (!matchMedia("(width >= 64rem)").matches) setMenuAt(null); }, [wm, pathname]);
  const open = useCallback((i: number) => openScreen(screenFor(core, i)), [core, openScreen]);
  const record = useCallback((ref: RecordRef) => { const n = core.sets[ref[0]].rows[ref[1]].slice(0, core.sets[ref[0]].links.length).find((v): v is number => typeof v === "number" && v >= 0); if (n != null) open(n); }, [core, open]);
  const point = useCallback((i: number | null) => brush(i), []);
  /** To the Core, which carries the line out. */
  const take = () => { try { sessionStorage.setItem(TAKEN, line.current); } catch { /* without storage the Core only opens */ } router.push(to("/core")); };
  const shell = useShell({
    core, desk: wm, until: Infinity, openScreen, openNode: open, say,
    act: (c) => { if (c.do === "clear") setUpAt(null); else if (c.do === "follow") { setStarred(withFollowed(starred, whoOf(core, c.of), c.on)); say(c.on ? `You follow ${core.nodes[c.of].n}.` : `${core.nodes[c.of].n} is no longer followed.`); } else { if (secret(core, line.current)) line.current = c.do === "style" ? `style ${c.style}` : c.do; take(); } },
    showAnswer: (a, l) => { if (a.kind === "miss") { say(a.read || a.title); shell.setOpen(true); } else openScreen({ id: "answer", q: l }); },
    pin: () => take(), isolate: () => take(),
    menu: () => setMenuAt(pathname),
    link: () => { const l = shown(wm.state).map((w) => sayScreen(core, w.spec)); if (l.length) copyText(`${location.origin}/core?open=${encodeURIComponent(l.join(";"))}`, say, "Link copied. It opens these windows in the Core."); else say("No window is open."); },
  });
  const run = (l: string) => { line.current = l; const before = wm.state.list.length; shell.run(l); if (/^(desk|windows up|up|reopen|next|previous|arrange|fill)\b/i.test(l) && (before || /^desk/i.test(l))) setUpAt(pathname); };
  const desk = (name: string) => { say(shell.desk(name)); setUpAt(pathname); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el?.isContentEditable || !!el?.matches?.("input, textarea, select");
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "`" && !typing) { e.preventDefault(); if (e.ctrlKey) shell.setOpen(!shell.open); else input.current?.focus(); }
      else if (e.key === "Escape" && !e.defaultPrevented) { if (menu) setMenuAt(null); else if (!typing && shell.open) shell.setOpen(false); else if (!typing && up) { setUpAt(null); brush(null); } }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => () => brush(null), [pathname]);
  const first = useRef({ send, run });
  useEffect(() => {
    if (!first.current.send) return;
    const t = setTimeout(() => { first.current.run(first.current.send); first.current.send = ""; });
    return () => clearTimeout(t);
  }, []);
  // The windows end where the bar begins, however high the terminal makes it.
  const over = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!bar.current) return;
    const o = new ResizeObserver(() => over.current?.style.setProperty("--deck", `${window.innerHeight - bar.current!.getBoundingClientRect().top}px`));
    o.observe(bar.current);
    return () => o.disconnect();
  }, [up, menu]);

  const inFront = up ? front(wm.state) : undefined;
  const theirs = useMemo((): Glow | null => {
    // In front a window, else what the page itself is about: the windows that would show the same.
    const specs = inFront ? [inFront.spec] : (placeOf(pathname, year, every) ?? "").split(";").flatMap((l) => (l ? (readScreen(core, l) ?? []) : [])).slice(0, 1);
    const sc = specs[0] && screenOf(core, specs[0]);
    if (!sc) return null;
    return { key: sayScreen(core, specs[0]), nodes: sc.nodes ?? [], refs: sc.refs ?? [], ...(sc.second ? { second: sc.second } : {}) };
  }, [core, inFront, pathname, year, every]);
  // Left alone, a page is told what the Core has found: first about what the page is about, then about those that are followed.
  const muse = useCallback((known: ReadonlySet<string>) => {
    const near = theirs && theirs.nodes.length < 3 ? theirs.nodes : [];
    return thoughtsOf(core, starred.flatMap((f) => ofKind(core, f.k).find((n) => core.nodes[n].n === f.n) ?? []), near, known);
  }, [core, theirs, starred]);
  const { thought } = useThoughts(behind && !up && !menu && !shell.open && !notice, muse, "page");
  const glow = useMemo((): Glow | null => (thought ? { key: `thought ${thought.id}`, nodes: thought.nodes, refs: thought.refs } : theirs), [thought, theirs]);
  const count = wm.state.list.length;
  return (
    <>
      {behind && <Backdrop core={core} glow={glow} />}
      {(up || menu) && (
        <div ref={over} className="deck-over no-print" data-up={up || undefined}>
          {up && <WindowArea core={core} state={wm.state} set={wm.set} until={Infinity} open={open} record={record} point={point} say={say} openScreen={openScreen} covers={nothing} />}
          {menu && (
            <section aria-label="Windows" className="deck-menu">
              <header><span>Windows</span><button type="button" className="core-tool ml-auto" aria-label="Close the menu" onClick={() => setMenuAt(null)}><X aria-hidden className="size-4" /></button></header>
              <div className="core-scroll"><ScreenMenu core={core} state={wm.state} openScreen={openScreen} desk={desk} kept={wm.kept} keepAs={(n) => run(`keep as ${n}`)} forget={(n) => run(`forget ${n}`)} /></div>
            </section>
          )}
        </div>
      )}
      <div ref={bar} className="deck no-print" data-open={up || undefined}>
        {shell.open && <Terminal core={core} log={shell.log} run={run} open={open} point={point} close={() => shell.setOpen(false)} tall={tall} setTall={setTall} />}
        {up && <WindowBar core={core} state={wm.state} set={wm.set} until={Infinity} arrange={(w) => wm.set((d) => arrange(d, w))} closeAll={() => wm.set(closeAll)} clear={() => { setUpAt(null); brush(null); }} more={() => setMenuAt(menu ? null : pathname)} back="Back to the page" />}
        <div className="deck-row">
          <button type="button" className="core-play core-tell" aria-expanded={menu} title="Every window there is" onClick={() => setMenuAt(menu ? null : pathname)}><PanelLeft aria-hidden className="size-4" /><span className="max-sm:sr-only">Windows</span></button>
          <Console core={core} run={run} past={shell.lines} macros={shell.macros} kept={wm.kept} inputRef={input} terminal={() => shell.setOpen(!shell.open)} start={start} hint={HINT} />
          {thought && (
            <button key={thought.id} type="button" className="core-thought deck-thought" title={`${thought.text}. Opens it`} onClick={() => (thought.own ? open(thought.nodes[0]) : openScreen({ id: "records", q: `find:${thought.id}` }))}>
              <span>{thought.title}</span><b>{thought.value}</b><em>{thought.text}</em>
            </button>
          )}
          <span role="status" className="deck-says">{notice && <span key={notice.id}>{notice.text}</span>}</span>
          {count > 0 && !up && <button type="button" className="core-play core-tell" title="The windows that are open, here and in the Core" onClick={() => { wm.set((d) => (shown(d).length ? d : raiseAll(d))); setUpAt(pathname); const w = front(wm.state); if (w) wm.set((d) => toFront(d, w.id)); }}><AppWindow aria-hidden className="size-4" />{count}<span className="max-sm:sr-only">{count === 1 ? "window" : "windows"}</span></button>}
          <button type="button" className="core-play" aria-label="Terminal" title="Terminal: every line with its answer (Ctrl and `)" aria-expanded={shell.open} onClick={() => { shell.setOpen(!shell.open); input.current?.focus(); }}><SquareTerminal aria-hidden className="size-4" /></button>
        </div>
      </div>
    </>
  );
}
