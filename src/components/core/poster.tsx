"use client";

import clsx from "clsx";
import { Copy, Download } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Core } from "@/lib/core/model";
import { CAREER, posterOf, posterText } from "@/lib/core/poster";
import { seasonsRun } from "@/lib/core/screens/base";
import { results, standings } from "@/lib/core/facts";
import { useStored } from "@/lib/use-stored";
import { drawPoster, FORMATS, slotAt, type FormatId, type Ink } from "./poster-draw";

type Kept = { /** Null: the one that fits the room there is. */ format: FormatId | null; paper: boolean };
const USUAL: Kept = { format: null, paper: false };
const parse = (raw: unknown, d: Kept): Kept => { const v = raw as Partial<Kept> | null; return { format: FORMATS.find((f) => f.id === v?.format)?.id ?? d.format, paper: typeof v?.paper === "boolean" ? v.paper : d.paper }; };
const inkOf = (paper: boolean): Ink => {
  const s = getComputedStyle(document.documentElement);
  const v = (k: string, d: string) => s.getPropertyValue(k).trim() || d;
  return { paper, sans: `${v("--font-ui", "Archivo")}, sans-serif`, mono: `${v("--font-code", "monospace")}, monospace`, cut: `${v("--font-cut", "Archivo")}, sans-serif` };
};

/** A picture made of races. The race under the pointer is named below it, and opens. */
export function Poster({ core, node, until, open }: { core: Core; node: number; until: number; open: (i: number) => void }) {
  const data = useMemo(() => posterOf(core, node, until), [core, node, until]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [kept, setKept] = useStored<Kept>("core:poster", USUAL, parse);
  const [at, setAt] = useState(-1);
  const [said, say] = useState("");
  const [room, setRoom] = useState(0);
  const frame = useRef<HTMLElement>(null);
  useEffect(() => { const el = frame.current; if (!el) return; const o = new ResizeObserver(([e]) => setRoom(e.contentRect.width)); o.observe(el); return () => o.disconnect(); }, []);
  const there = room > 0;
  const f = FORMATS.find((x) => x.id === (kept.format ?? (room >= 960 ? "wide" : "portrait")))!;
  const grown = useRef("");
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !data || !there) return;
    let frame = 0;
    let gone = false;
    const draw = (grow: number) => { ctx.setTransform(el.width / f.w, 0, 0, el.height / f.h, 0, 0); drawPoster(ctx, f.w, f.h, data, inkOf(kept.paper), grow, at); };
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off";
    const key = `${data.kind} ${data.node}`;
    const start = () => {
      if (gone) return;
      if (calm || grown.current === key) return draw(1);
      const t0 = performance.now();
      const step = (t: number) => { if (gone) return; const k = Math.min(1, (t - t0) / 1900); draw(k); if (k < 1) frame = requestAnimationFrame(step); else grown.current = key; };
      frame = requestAnimationFrame(step);
    };
    // The type has to be there before it is drawn: a canvas does not wait for it.
    const ink = inkOf(kept.paper);
    Promise.all([`800 40px ${ink.sans}`, `500 20px ${ink.mono}`, `italic 800 20px ${ink.cut}`].map((x) => document.fonts.load(x))).then(start, start);
    return () => { gone = true; cancelAnimationFrame(frame); };
  }, [data, f, kept.paper, at, there]);
  if (!data) return <p className="core-note">No main race has been run yet.</p>;
  const file = async (): Promise<Blob | null> => {
    const big = document.createElement("canvas");
    [big.width, big.height] = [f.w * 2, f.h * 2];
    const ctx = big.getContext("2d");
    if (!ctx) return null;
    ctx.scale(2, 2);
    drawPoster(ctx, f.w, f.h, data, inkOf(kept.paper));
    return new Promise((done) => big.toBlob(done, "image/png"));
  };
  const save = async () => {
    const b = await file();
    if (!b) return say("The picture could not be made.");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = `fusion-${data.title.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-")}-${f.label.replace(":", "x")}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    say(`Saved, ${f.w * 2} by ${f.h * 2} pixels.`);
  };
  const copy = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": file().then((b) => b ?? Promise.reject(new Error("none"))) })]); say("Copied as a picture."); }
    catch { say("This browser does not let a page copy pictures. Save the file instead."); }
  };
  const over = (e: { clientX: number; clientY: number }) => { const b = canvas.current!.getBoundingClientRect(); return slotAt(data, f.w, f.h, ((e.clientX - b.left) / b.width) * f.w, ((e.clientY - b.top) / b.height) * f.h); };
  const here = at >= 0 ? data.rays.filter((r) => r.slot === at).map((r) => r.says) : [];
  return (
    <figure ref={frame} className="core-poster" data-format={f.id}>
      <canvas ref={canvas} width={f.w * (f.w > f.h ? 1 : 1.5)} height={f.h * (f.w > f.h ? 1 : 1.5)} role="img" aria-label={posterText(data)} className={clsx(at >= 0 && "cursor-pointer")}
        onPointerMove={(e) => { const s = over(e); if (s !== at) setAt(s); }} onPointerLeave={() => setAt(-1)} onClick={(e) => { const s = over(e); if (s >= 0) open(data.slots[s].node); }} />
      <figcaption>
        <p className="core-poster-says" aria-hidden>{here.length ? here.join(". ") : data.kind === "career" ? "Every race, clockwise by date, the winner of each at the rim. The lines are the ten best drivers of the career by points; the brightest is the first." : data.kind === "season" ? "One line for each driver, the winner of a race at the rim. Bright: the champion, second and third." : "One ray for each race, clockwise by date. The further out, the better the finish. A mark inside: not classified."}</p>
        <div className="core-poster-tools">
          <span role="group" aria-label="Format" className="core-styles">{FORMATS.map((x) => <button key={x.id} type="button" title={x.says} aria-pressed={x.id === f.id} onClick={() => setKept({ ...kept, format: x.id })}>{x.label}</button>)}</span>
          <span role="group" aria-label="Ground" className="core-styles"><button type="button" aria-pressed={!kept.paper} onClick={() => setKept({ ...kept, paper: false })}>Night</button><button type="button" aria-pressed={kept.paper} onClick={() => setKept({ ...kept, paper: true })}>Paper</button></span>
          <button type="button" className="core-tool" onClick={save}><Download aria-hidden className="size-3.5" /> Save PNG</button>
          <button type="button" className="core-tool" onClick={copy}><Copy aria-hidden className="size-3.5" /> Copy</button>
        </div>
        <p role="status" className="core-poster-said">{said}</p>
      </figcaption>
    </figure>
  );
}

const KINDS = [["driver", "Drivers"], ["team", "Constructors"], ["season", "Career"]] as const;
type Kind = (typeof KINDS)[number][0];

/** Everyone side by side: the round part of each poster. No two careers look the same. */
export function Seals({ core, active, pick }: { core: Core; active: number; pick: (i: number) => void }) {
  const [kind, setKind] = useState<Kind>("driver");
  const list = useMemo(() => {
    if (kind === "season") return [...(seasonsRun(core).length > 1 ? [CAREER] : []), ...[...seasonsRun(core)].reverse()];
    // The order of the newest season, then whoever raced before it.
    const now = standings(core, seasonsRun(core).at(-1) ?? -1, kind).map((r) => r.key);
    return [...new Set([...now, ...results(core).toReversed().map((r) => (kind === "team" ? r.teamId : r.driverId))])];
  }, [core, kind]);
  return (
    <section aria-label="All posters" className="core-seals">
      <header><h2>Everyone</h2><span role="group" aria-label="Posters of" className="core-styles">{KINDS.map(([id, label]) => <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>{label}</button>)}</span></header>
      <ul>{list.map((i) => <li key={i}><button type="button" aria-pressed={i === active} onClick={() => pick(i)}><Seal core={core} node={i} /><span>{i === CAREER ? "Entire career" : core.nodes[i].n}</span></button></li>)}</ul>
    </section>
  );
}
function Seal({ core, node }: { core: Core; node: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    // Drawn when it comes near the window, one after the other.
    let task: ReturnType<typeof setTimeout> | undefined;
    const draw = () => { const p = posterOf(core, node); if (!p) return; const paper = document.documentElement.dataset.look === "light"; ctx.setTransform(el.width / 720, 0, 0, el.height / 720, 0, 0); drawPoster(ctx, 720, 720, p, inkOf(paper), 1, -1, true); };
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); task = setTimeout(draw, 0); } }, { rootMargin: "200px" });
    near.observe(el);
    const look = new MutationObserver(draw);
    look.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look"] });
    return () => { near.disconnect(); look.disconnect(); clearTimeout(task); };
  }, [core, node]);
  return <canvas ref={canvas} width={440} height={440} aria-hidden />;
}
