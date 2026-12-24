"use client";

import Link from "next/link";
import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent as Key, type PointerEvent as Pointer, type ReactNode } from "react";
import { Swords, ArrowUpRight, ChevronLeft, ChevronRight, Clapperboard, Copy, CopyPlus, Download, EllipsisVertical, Hash, Image as ImageIcon, LayoutGrid, Link2, Maximize2, Minimize2, Minus, Plus, Search, Share2, X } from "lucide-react";
import clsx from "clsx";
import { complete } from "@/lib/core/ask";
import { isoDay, type Core } from "@/lib/core/model";
import { changed, sayScreen, screenDef, screenOf, whyNone, type Control, type Screen, type Spec } from "@/lib/core/screens";
import { blockTable, screenMarkdown, screenText } from "@/lib/core/screens/text";
import { duelLink, storyLink } from "@/lib/core/story";
import { sideOf } from "@/lib/core/versus";
import { edge, fill, focus, front, lower, place, places, show, shown, stretch, swap, closeWindow, WAYS, type Rect, type Way, type Win, type Windows } from "@/lib/core/windows";
import { downloadCsv } from "@/lib/csv";
import { fmtDate } from "@/lib/format";
import { save } from "./capture";
import { Plot } from "./plot";
import { SidePicker } from "./side-picker";
import type { Actions } from "./parts";

type Say = (text: string) => void;
type Act = (f: (d: Windows) => Windows) => void;
export type WindowProps = Pick<Actions, "open" | "record" | "point"> & { core: Core; until: number; state: Windows; set: Act; say: Say; openScreen: (s: Spec, again?: boolean) => void };

const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const screenTitle = (core: Core, s: Spec, until: number) => screenOf(core, s, until)?.title ?? screenDef(s.id)?.label ?? s.id;
export const viewOf = (sc: Screen, s: Spec) => sc.views.find((v) => v.id === s.view) ?? sc.views[0];

export function exportCsv(core: Core, sc: Screen, s: Spec, say: Say) {
  const v = viewOf(sc, s);
  const list = v?.blocks.filter((b) => b.is !== "figures") ?? [];
  const use = list.length ? list : (v?.blocks ?? []);
  if (!use.length) return say("There is nothing to save.");
  // Blocks with the same columns make one file; otherwise each gets its own.
  use.forEach((b, i) => { const t = blockTable(core, b); downloadCsv(slug(`${sc.title} ${v!.label}${use.length > 1 ? ` ${i + 1}` : ""}`), t.head, t.rows); });
  say(use.length > 1 ? `${use.length} CSV files saved.` : "CSV file saved.");
}
export async function copyText(text: string, say: Say, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    say(done);
  } catch {
    say("The browser did not allow copying.");
  }
}
const KEEP = ["fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linejoin", "opacity", "fill-opacity", "font-family", "font-size", "font-weight", "color"];
/** The drawings of a window as one picture, with its title. */
async function exportPng(el: HTMLElement, sc: Screen, view: string, name: string, say: Say) {
  const { composeSheet, toPng } = await import("@/components/charts/export");
  const { CHART_THEMES } = await import("@/components/charts/theme");
  const light = document.documentElement.dataset.look === "light";
  const all = [...el.querySelectorAll<SVGSVGElement>(".core-plot-area > svg, .core-small svg")];
  if (!all.length) return say("This view is a table. Save it as CSV or copy it as text.");
  let y = 0;
  const parts = all.map((svg) => {
    const copy = svg.cloneNode(true) as SVGSVGElement;
    const [from, to] = [svg.querySelectorAll("*"), copy.querySelectorAll("*")];
    from.forEach((n, i) => { const c = getComputedStyle(n); const t = to[i] as SVGElement; t.removeAttribute("class"); t.setAttribute("style", KEEP.map((k) => `${k}:${c.getPropertyValue(k)}`).join(";")); });
    const [w, h] = [svg.width.baseVal.value, svg.height.baseVal.value];
    // A small chart has its name beside it on the page, so it takes it along.
    const named = svg.closest(".core-small") ? svg.previousElementSibling : null;
    if (named) y += 18;
    const at = y;
    y += h + 16;
    return { w, s: `<g transform="translate(0 ${at})">${named ? `<text y="-6" font-family="Archivo, sans-serif" font-size="12" font-weight="600" fill="${getComputedStyle(named).color}">${[...named.children].map((x) => x.textContent!.replace(/[&<>]/g, (k) => `&#${k.charCodeAt(0)};`)).join("  ")}</text>` : ""}${copy.innerHTML}</g>` };
  });
  const width = Math.max(...parts.map((p) => p.w));
  const theme = CHART_THEMES[light ? "light" : "dark"];
  const bg = getComputedStyle(el).getPropertyValue("--color-bg").trim();
  const sheet = composeSheet({ body: { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${y}">${parts.map((p) => p.s).join("")}</svg>`, width, height: y }, title: sc.title, subtitle: [view, sc.sub].filter(Boolean).join(". "), theme, background: bg || (light ? "#f1eeea" : "#07060a"), note: name });
  try {
    save(await toPng(sheet, 2), `fusion-${slug(`${sc.title} ${view}`)}.png`);
    say("Picture saved.");
  } catch {
    say("The browser could not write the picture.");
  }
}

/** A choice of a screen: season, constructor, measure. */
export function Choice({ c, set }: { c: Control; set: (v: string) => void }) {
  if (c.many) {
    const on = c.value ? c.value.split(",") : [];
    const name = new Map(c.options.map(([v, l]) => [v, l]));
    return (
      <span className="core-choice is-many" role="group" aria-label={c.label}>
        {on.map((v) => <button key={v} type="button" className="core-chip" title="Take out" onClick={() => set(on.filter((x) => x !== v).join(","))}>{name.get(v) ?? v}<X aria-hidden className="size-3" /><span className="sr-only">, take out</span></button>)}
        {on.length < c.many && (
          <select aria-label={`Add to ${c.label.toLowerCase()}`} value="" onChange={(e) => e.target.value && set([...on, e.target.value].join(","))}>
            <option value="">Add…</option>
            {c.options.filter(([v]) => !on.includes(v)).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        )}
      </span>
    );
  }
  if (c.options.length <= 3 && c.options.every(([, l]) => l.length < 16) && c.id !== "year" && c.id !== "span")
    return <span className="core-choice" role="group" aria-label={c.label}>{c.options.map(([v, l]) => <button key={v} type="button" aria-pressed={v === c.value} onClick={() => v !== c.value && set(v)}>{l}</button>)}</span>;
  const at = c.options.findIndex(([v]) => v === c.value);
  // Seasons and races are listed with the newest first, so the arrow to the left goes down the list.
  const step = (d: number) => { const o = c.options[at + d]; if (o) set(o[0]); };
  const back = c.id === "year" || c.id === "span" || /^race:/.test(c.value);
  // Names are listed from the first to the last, so there the arrow to the right goes down.
  const walk = back || (c.options.length > 2 && /^(driver|team|circuit|staff):/.test(c.value));
  const [prev, next] = back ? [1, -1] : [-1, 1];
  return (
    <span className="core-choice">
      {walk && <button type="button" aria-label={`${c.label} before`} disabled={at < 0 || !c.options[at + prev]} onClick={() => step(prev)}><ChevronLeft aria-hidden className="size-3.5" /></button>}
      <select aria-label={c.label} title={c.label} value={at < 0 ? "" : c.value} onChange={(e) => set(e.target.value)}>
        {at < 0 && <option value="">{c.label}</option>}
        {[...Map.groupBy(c.options, ([, , group]) => group)].map(([group, l]) => { const items = l.map(([v, n]) => <option key={v} value={v}>{n}</option>); return group ? <optgroup key={group} label={group}>{items}</optgroup> : items; })}
      </select>
      {walk && <button type="button" aria-label={`${c.label} after`} disabled={at < 0 || !c.options[at + next]} onClick={() => step(next)}><ChevronRight aria-hidden className="size-3.5" /></button>}
    </span>
  );
}

/** The question behind a chart or a table, open to be changed. */
function Question({ core, q, set }: { core: Core; q: string; set: (q: string) => void }) {
  const [text, setText] = useState(q);
  const [of, setOf] = useState(q);
  if (of !== q) { setOf(q); setText(q); }
  const id = `core-q-${slug(q).slice(0, 20)}`;
  return (
    <form className="core-question" onSubmit={(e) => { e.preventDefault(); if (text.trim()) set(text.trim()); }}>
      <input aria-label="Question" list={id} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoComplete="off" />
      <datalist id={id}>{text.trim() !== q ? complete(core, text).slice(0, 8).map((o) => <option key={o} value={o} />) : null}</datalist>
      {text.trim() !== q && <button type="submit" className="core-tool">Ask</button>}
    </form>
  );
}

export const Body = memo(function Body({ core, spec, until, numbers, find, open, record, point }: Pick<Actions, "open" | "record" | "point"> & { core: Core; spec: Spec; until: number; numbers: boolean; find: string }) {
  const sc = screenOf(core, spec, until);
  const v = sc && viewOf(sc, spec);
  if (!sc || !v?.blocks.length) return <div className="core-void"><p>{sc?.sub ?? (until === Infinity ? `${whyNone(core, spec).say} ${whyNone(core, spec).because ?? ""}` : `Nothing is stored for this window up to ${fmtDate(isoDay(until))}.`)}</p>{sc?.hints && <p className="core-note">Try: {sc.hints.join(", ")}</p>}</div>;
  return v.blocks.map((b, i) => <Plot key={`${v.id}${i}`} core={core} b={b} open={open} record={record} point={point} numbers={numbers} find={find} />);
});

const Item = ({ icon, label, go, shut }: { icon: ReactNode; label: string; go: () => void; shut: () => void }) => <li><button type="button" onClick={() => { shut(); go(); }}>{icon}{label}</button></li>;

type Grip = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
const GRIPS: Grip[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

function Frame({ core, w, at, z, active, full, until, area, now, set, say, open, record, point, openScreen, hint }: Omit<WindowProps, "state"> & { w: Win; at: Rect; z: number; active: boolean; full: boolean; area: () => DOMRect; now: ReadonlyMap<number, Rect>; hint: (r: Rect | null) => void }) {
  const [held, setHeld] = useState<Rect | null>(null);
  const [menu, setMenu] = useState(false);
  const [numbers, setNumbers] = useState(false);
  const [find, setFind] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const spec = w.spec;
  const def = screenDef(spec.id)!;
  const sc = screenOf(core, spec, until);
  const view = sc && viewOf(sc, spec);
  const told = storyLink(core, spec);
  const duel = duelLink(core, sc?.run);
  const change = (s: Spec) => set((d) => show(d, w.id, s));
  const close = () => { point(null); set((d) => closeWindow(d, w.id)); };
  const r = held ?? at;

  useEffect(() => {
    if (!menu) return;
    const off = (e: Event) => { if (!(e.target instanceof Node && root.current?.querySelector(".core-menu, .core-menu-by")?.parentElement?.contains(e.target))) setMenu(false); };
    window.addEventListener("pointerdown", off);
    return () => window.removeEventListener("pointerdown", off);
  }, [menu]);

  /** Follows the pointer until it lets go. */
  const drag = (e: Pointer<HTMLElement>, grip: Grip | null) => {
    if (e.button !== 0 || full || !matchMedia("(width >= 64rem)").matches) return;
    if (!grip && (e.target as HTMLElement).closest("button, a, select, input")) return;
    e.preventDefault();
    set((d) => focus(d, w.id));
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const box = area();
    const [x0, y0] = [e.clientX, e.clientY];
    let next: Rect | null = null;
    let snap: Rect | null = null;
    const move = (m: PointerEvent) => {
      const [dx, dy] = [(m.clientX - x0) / box.width, (m.clientY - y0) / box.height];
      if (!next && Math.hypot(m.clientX - x0, m.clientY - y0) < 5) return;
      if (grip) {
        const e2 = { l: at.x, t: at.y, r: at.x + at.w, b: at.y + at.h };
        if (grip.includes("w")) e2.l = Math.min(e2.r - 0.14, Math.max(0, e2.l + dx));
        if (grip.includes("e")) e2.r = Math.max(e2.l + 0.14, Math.min(1, e2.r + dx));
        if (grip.includes("n")) e2.t = Math.min(e2.b - 0.16, Math.max(0, e2.t + dy));
        if (grip.includes("s")) e2.b = Math.max(e2.t + 0.16, Math.min(1, e2.b + dy));
        next = { x: e2.l, y: e2.t, w: e2.r - e2.l, h: e2.b - e2.t };
      } else {
        next = { ...at, x: Math.min(1 - at.w * 0.25, Math.max(-at.w * 0.75, at.x + dx)), y: Math.min(0.94, Math.max(0, at.y + dy)) };
        // With Alt the edges do not pull.
        snap = m.altKey ? null : edge((m.clientX - box.left) / box.width, (m.clientY - box.top) / box.height);
        hint(snap);
      }
      setHeld(next);
    };
    const end = (u: PointerEvent) => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      setHeld(null);
      hint(null);
      if (!next || u.type === "pointercancel") return;
      set((d) => (grip ? stretch(d, w.id, next!, now) : place(d, w.id, snap ?? next!, now)));
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  };
  /** The arrows move the window when its title has the focus, with Shift they change its size. */
  const onKey = (e: Key<HTMLElement>) => {
    if (e.target !== e.currentTarget) return;
    const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (s && !full) {
      e.preventDefault();
      e.stopPropagation();
      const k = 0.04;
      set((d) => (e.shiftKey ? stretch(d, w.id, { ...at, w: at.w + s[0] * k, h: at.h + s[1] * k }, now) : place(d, w.id, { ...at, x: at.x + s[0] * k, y: at.y + s[1] * k }, now)));
    } else if (e.key === "Enter") set((d) => fill(d, w.id));
    else if (e.key === "Delete") close();
  };
  const line = sayScreen(core, spec);
  const searchable = view?.blocks.some((b) => b.is === "table" && b.rows.length > 12);
  const drawn = view?.blocks.some((b) => b.is === "lines" || b.is === "scatter" || b.is === "radar");
  const shut = () => setMenu(false);
  return (
    <section
      ref={root}
      className={clsx("core-win", active && "is-front", held && "is-held", full && "is-full")}
      style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`, zIndex: held ? 60 : z }}
      aria-label={sc?.title ?? def.label}
      data-win={w.id}
      onPointerDownCapture={() => !active && set((d) => focus(d, w.id))}
      onFocusCapture={() => !active && set((d) => focus(d, w.id))}
    >
      <header onPointerDown={(e) => drag(e, null)} onDoubleClick={(e) => !(e.target as HTMLElement).closest("button, a, select, input") && set((d) => fill(d, w.id))} tabIndex={0} role="group" aria-label={`Window ${sc?.title ?? def.label}. Arrow keys move it, with Shift they resize it, Enter fills the area, Delete closes it.`} onKeyDown={onKey}>
        <h2>{sc?.title ?? def.label}</h2>
        {sc?.sub && <p title={sc.sub}>{sc.sub}</p>}
        <span className="core-win-tools">
          {duel && <Link href={duel} prefetch={false} className="core-win-run" title="Both race each other through the Core, round by round"><Swords aria-hidden className="size-3.5" />Run it</Link>}
          {searchable && <button type="button" aria-label="Find in the rows" title="Find in the rows" aria-expanded={find != null} onClick={() => { setFind(find == null ? "" : null); setTimeout(() => root.current?.querySelector<HTMLElement>(".core-win-bar .core-find")?.focus()); }}><Search aria-hidden className="size-3.5" /></button>}
          <span className="relative">
            <button type="button" className="core-menu-by" aria-label="More" title="More" aria-haspopup="true" aria-expanded={menu} onClick={() => setMenu(!menu)}><EllipsisVertical aria-hidden className="size-3.5" /></button>
            {menu && (
              <ul className="core-menu" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setMenu(false); root.current?.querySelector<HTMLElement>(".core-menu-by")?.focus(); } }}>
                {view?.blocks.some((b) => !["table", "figures"].includes(b.is)) && <Item icon={<Hash aria-hidden className="size-3.5" />} label={numbers ? "Back to the drawing" : "Numbers behind it"} shut={shut} go={() => setNumbers(!numbers)} />}
                {sc && <Item icon={<Download aria-hidden className="size-3.5" />} label="Save as CSV" shut={shut} go={() => exportCsv(core, sc, spec, say)} />}
                {sc && drawn && !numbers && <Item icon={<ImageIcon aria-hidden className="size-3.5" />} label="Save as picture" shut={shut} go={() => exportPng(body.current!, sc, view!.label, core.career.name, say)} />}
                {sc && <Item icon={<Copy aria-hidden className="size-3.5" />} label="Copy as text" shut={shut} go={() => copyText(screenText(core, sc, view?.id, 60), say, "Copied as text.")} />}
                {sc && <Item icon={<Share2 aria-hidden className="size-3.5" />} label="Copy as a post (Markdown)" shut={shut} go={() => copyText(screenMarkdown(core, sc, view?.id), say, "Copied as a post in Markdown.")} />}
                <Item icon={<Link2 aria-hidden className="size-3.5" />} label="Copy the link" shut={shut} go={() => copyText(`${location.origin}/core?open=${encodeURIComponent(line)}`, say, "Link copied.")} />
                <Item icon={<CopyPlus aria-hidden className="size-3.5" />} label="The same once more" shut={shut} go={() => openScreen(spec, true)} />
                {told && <li><Link href={told} prefetch={false}><Clapperboard aria-hidden className="size-3.5" />Its story as a guided show</Link></li>}
                {sc?.href && <li><Link href={sc.href} prefetch={false}><ArrowUpRight aria-hidden className="size-3.5" />Open the page</Link></li>}
                <li className="core-menu-line" title="Typed into the console, this line opens the window">{line}</li>
              </ul>
            )}
          </span>
          <button type="button" aria-label="Put down" title="Put down into the bar" onClick={() => { point(null); set((d) => lower(d, w.id)); }}><Minus aria-hidden className="size-3.5" /></button>
          <button type="button" aria-label={full ? "Back to its size" : "Fill the area"} title={full ? "Back to its size" : "Fill the area"} aria-pressed={full} className="max-lg:hidden" onClick={() => set((d) => fill(d, w.id))}>{full ? <Minimize2 aria-hidden className="size-3.5" /> : <Maximize2 aria-hidden className="size-3.5" />}</button>
          <button type="button" aria-label="Close" title="Close" onClick={close}><X aria-hidden className="size-4" /></button>
        </span>
      </header>
      {(sc && (sc.views.length > 1 || sc.controls?.length || (searchable && find != null))) || def.free || spec.id === "versus" ? (
        <div className="core-win-bar">
          {def.free && def.id !== "scatter" && spec.q && !/^(node|find):/.test(spec.q) && <Question core={core} q={spec.q} set={(q) => change({ ...spec, q, opt: undefined, view: undefined })} />}
          {sc && sc.views.length > 1 && <div role="tablist" aria-label="View" className="core-tabs-in">{sc.views.map((v) => <button key={v.id} type="button" role="tab" aria-selected={v === view} tabIndex={v === view ? 0 : -1} onClick={() => change({ ...spec, view: v.id })} onKeyDown={(e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); const n = sc.views[(sc.views.indexOf(v) + d + sc.views.length) % sc.views.length]; change({ ...spec, view: n.id }); (e.currentTarget.parentElement!.children[sc.views.indexOf(n)] as HTMLElement).focus(); }}>{v.label}</button>)}</div>}
          {sc?.controls?.filter((c) => !c.only || c.only.includes(view?.id ?? "")).map((c) => <Choice key={c.id} c={c} set={(v) => change(changed(spec, c.id, v))} />)}
          {spec.id === "versus" && <SidePicker auto label="The save to compare with" value={spec.opt?.with} side={sideOf(spec.opt?.with)} not={String(core.career.id)} pick={(s) => change({ ...spec, opt: { ...spec.opt, with: s.key } })} />}
          {searchable && find != null && <input className="core-find" type="search" aria-label="Find in the rows" placeholder="Find in the rows" value={find} onChange={(e) => setFind(e.target.value)} onBlur={() => !find && setFind(null)} />}
        </div>
      ) : null}
      <div ref={body} className="core-win-body" tabIndex={0} role="group" aria-label={`${sc?.title ?? def.label}, content`}>
        <Body core={core} spec={spec} until={until} numbers={numbers} find={searchable ? (find ?? "") : ""} open={open} record={record} point={point} />
      </div>
      {!full && GRIPS.map((g) => <span key={g} aria-hidden className={`core-grip is-${g}`} onPointerDown={(e) => drag(e, g)} />)}
    </section>
  );
}

/** Every window in its place over the Core. */
export function WindowArea({ state, covers, ...p }: WindowProps & { /** Tells which part of the area the windows take. */ covers: (r: { box: DOMRect; list: Rect[] }) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1000, h: 640 });
  const [snap, setSnap] = useState<Rect | null>(null);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  const now = useMemo(() => places(state, size.w, size.h), [state, size]);
  const list = shown(state);
  const top = front(state);
  useEffect(() => {
    if (ref.current) covers({ box: ref.current.getBoundingClientRect(), list: state.full != null ? [{ x: 0, y: 0, w: 1, h: 1 }] : [...now.values()] });
  }, [covers, now, state.full, size]);
  return (
    <div ref={ref} className="core-area" data-n={undefined}>
      {list.map((w) => <Frame key={w.id} {...p} w={w} at={state.full === w.id ? { x: 0, y: 0, w: 1, h: 1 } : now.get(w.id)!} z={state.full === w.id ? 50 : 1 + state.order.indexOf(w.id)} active={top?.id === w.id} full={state.full === w.id} area={() => ref.current!.getBoundingClientRect()} now={now} hint={setSnap} />)}
      {snap && <span aria-hidden className="core-snap" style={{ left: `${snap.x * 100}%`, top: `${snap.y * 100}%`, width: `${snap.w * 100}%`, height: `${snap.h * 100}%` }} />}
    </div>
  );
}

/** The bar of the open windows: one tab for each, in the order of the arrangement. A tab can be dragged to another place. */
export function WindowBar({ core, state, set, until, children, arrange, closeAll, clear, more, back }: Pick<WindowProps, "core" | "state" | "set" | "until"> & { children?: ReactNode; arrange: (w?: Way) => void; closeAll: () => void; clear: () => void; more: () => void; /** What stands behind the windows, when it is not the Core. */ back?: string }) {
  const [drag, setDrag] = useState<number | null>(null);
  const top = front(state);
  const hand = shown(state).some((w) => w.at);
  return (
    <nav aria-label="Windows" className="core-tabs">
      <ul>
        {state.list.map((w) => {
          const title = screenTitle(core, w.spec, until);
          return (
            <li key={w.id} data-low={w.low || undefined} data-drag={drag === w.id || undefined} draggable onDragStart={(e) => { setDrag(w.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", title); }} onDragEnd={() => setDrag(null)} onDragOver={(e) => drag != null && e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (drag != null && drag !== w.id) set((d) => swap(d, drag, w.id)); setDrag(null); }}>
              <button type="button" aria-pressed={top?.id === w.id} title={w.low ? `${title}, put down` : title} onClick={() => set((d) => (top?.id === w.id && matchMedia("(width >= 64rem)").matches ? lower(d, w.id) : focus(d, w.id)))} onAuxClick={(e) => e.button === 1 && set((d) => closeWindow(d, w.id))}>{title}</button>
              <button type="button" aria-label={`Close ${title}`} onClick={() => set((d) => closeWindow(d, w.id))}><X aria-hidden className="size-3" /></button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="core-tool" aria-label="Open a window" title="Open a window (W)" onClick={more}><Plus aria-hidden className="size-3.5" /></button>
      <span className="core-tabs-end">
        {children}
        {shown(state).length > 1 && (
          <label className="core-way max-lg:hidden" title="How the windows stand (A)">
            <LayoutGrid aria-hidden className="size-3.5" />
            <span className="sr-only">Arrangement</span>
            <select value={hand ? "" : state.way} onChange={(e) => arrange(e.target.value as Way)}>
              {hand && <option value="">By hand</option>}
              {WAYS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
            </select>
          </label>
        )}
        {shown(state).length > 0 && <button type="button" className="core-tool" title={back ? `${back} (Esc)` : "Put every window down and show the Core (X)"} onClick={clear}><Minus aria-hidden className="size-3.5" /><span className="max-sm:sr-only">{back ?? "Show the Core"}</span></button>}
        <button type="button" className="core-tool" title="Close every window" onClick={closeAll}><X aria-hidden className="size-3.5" /><span className="max-sm:sr-only">Close all</span></button>
      </span>
    </nav>
  );
}
