"use client";

import clsx from "clsx";
import { ArrowUpRight, Copy, Download, Link2, Minus, Plus, RotateCcw, RotateCw, Send, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type PointerEvent as Pointed } from "react";
import { FORMATIONS, type FormationId } from "@/lib/core/layout";
import type { Core } from "@/lib/core/model";
import { raced } from "@/lib/core/screens/base";
import { cardOf, linkOf, pack } from "@/lib/share/card";
import { chosen, figuresOf, sentence, type FigureId } from "@/lib/share/figures";
import { withCard } from "@/lib/share/png";
import { useStored } from "@/lib/use-stored";
import { save } from "./capture";
import type { Renderer } from "./gl";
import { COLOR_BY, type ColorBy } from "./marks";
import { FORMATS, type FormatId, type Ink } from "./poster-draw";
import { cardTone } from "./share-draw";
import { CARD_STYLES, drawStyled, seatOf, type CardStyle } from "./share-styles";
import "./share.css";

type Kept = { style: CardStyle; format: FormatId; figures: FigureId[]; /** Only what belongs to the one it is about keeps its light. */ theirs: boolean };
const USUAL: Kept = { style: "headline", format: "portrait", figures: [], theirs: false };
const parse = (raw: unknown, d: Kept): Kept => {
  const v = raw as Partial<Kept> | null;
  return { style: CARD_STYLES.find((s) => s.id === v?.style)?.id ?? d.style, format: FORMATS.find((f) => f.id === v?.format)?.id ?? d.format, figures: Array.isArray(v?.figures) ? v.figures.filter((x) => typeof x === "string").slice(0, 4) : d.figures, theirs: v?.theirs === true };
};
const inkOf = (paper: boolean): Ink => {
  const s = getComputedStyle(document.documentElement);
  const v = (k: string, d: string) => s.getPropertyValue(k).trim() || d;
  return { paper, sans: `${v("--font-ui", "Archivo")}, sans-serif`, mono: `${v("--font-code", "monospace")}, monospace`, cut: `${v("--font-cut", "Archivo")}, sans-serif` };
};
const canSend = () => { try { return typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([""], "a.png", { type: "image/png" })] }); } catch { return false; } };

export type Sitting = { /** Who the card is about; below 0: whoever it is usually about. */ node: number; theirs: boolean };

/**
 * Share my Core: the Core sits for a picture. What stands in the frame is the Core itself, still turning, with the career written on it. The same
 * career travels in the link, so that whoever opens it can put their own beside it.
 */
export function ShareStudio({ core, about, renderer, paper, form, setForm, by, setBy, frame, light, close }: {
  core: Core; about: number; renderer: NonNullable<Renderer>; paper: boolean; form: FormationId; setForm: (f: FormationId) => void; by: ColorBy; setBy: (b: ColorBy) => void;
  /** Asks for each frame the Core draws while it sits; null ends it. */
  frame: (take: ((gl: HTMLCanvasElement) => void) | null) => void;
  light: (s: Sitting) => void; close: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [kept, setKept] = useStored<Kept>("core:share", USUAL, parse);
  const own = useMemo(() => cardOf(core), [core]);
  const lists = useMemo(() => ({ team: raced(core, "team"), driver: raced(core, "driver") }), [core]);
  const [node, setNode] = useState(() => (about >= 0 && cardOf(core, about) ? about : own ? core.nodes.findIndex((n) => n.k === own.kind && n.n === own.name) : -1));
  /** Null: the name of the career, said so that nobody takes it for the constructor of a driver. */
  const [typed, setTyped] = useState<string | null>(null);
  const title = typed ?? (own && core.nodes[node]?.n === own.name ? core.career.name : `${core.career.name} career`);
  const [code, setCode] = useState("");
  const [said, say] = useState("");
  const [busy, setBusy] = useState(false);
  const [sends] = useState(canSend);
  const f = FORMATS.find((x) => x.id === kept.format)!;
  const card = useMemo(() => { const c = cardOf(core, node < 0 ? undefined : node); return c && { ...c, career: title.trim().slice(0, 40) }; }, [core, node, title]);
  const all = useMemo(() => (card ? figuresOf(card) : []), [card]);
  const shown = useMemo(() => chosen(all, kept.figures), [all, kept.figures]);

  const link = () => linkOf(location.origin, code);
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal(); d?.querySelector("h2")?.focus(); }, []);
  useEffect(() => light({ node, theirs: kept.theirs }), [light, node, kept.theirs]);
  useEffect(() => {
    if (!card) return;
    let on = true;
    const t = setTimeout(() => pack(card).then((c) => on && setCode(c)), 150);
    return () => { on = false; clearTimeout(t); };
  }, [card]);

  // The Core takes the shape of the picture. The words are drawn once, over every frame of it.
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !card) return;
    const wide = Math.min(f.w, Math.max(280, Math.round(el.getBoundingClientRect().width * Math.min(2, window.devicePixelRatio || 1))));
    [el.width, el.height] = [wide, Math.round((wide * f.h) / f.w)];
    const words = document.createElement("canvas");
    [words.width, words.height] = [el.width, el.height];
    const on = words.getContext("2d")!;
    const write = () => { on.setTransform(1, 0, 0, 1, 0, 0); on.clearRect(0, 0, words.width, words.height); on.setTransform(el.width / f.w, 0, 0, el.height / f.h, 0, 0); drawStyled(kept.style, on, f.w, f.h, card, shown, inkOf(paper), `${location.host}/share`); renderer.wake(); };
    const at = seatOf(kept.style, f.w, f.h);
    frame((gl) => { ctx.drawImage(gl, 0, 0, el.width, el.height); ctx.drawImage(words, 0, 0); });
    renderer.pose({ width: f.w, height: f.h, sharp: el.width / f.w });
    renderer.shift(at.x, at.y, at.room);
    // The type has to be there before it is drawn: a canvas does not wait for it.
    const ink = inkOf(paper);
    Promise.all([`850 40px ${ink.sans}`, `500 20px ${ink.mono}`, `italic 800 20px ${ink.cut}`].map((x) => document.fonts.load(x))).then(write, write);
    return () => frame(null);
  }, [renderer, frame, f, card, shown, paper, kept.style]);
  useEffect(() => () => renderer.pose(null), [renderer]);

  // Turned with a finger, closer with the wheel or two fingers.
  const held = useRef(new Map<number, { x: number; y: number }>());
  const gap = useRef(0);
  const down = (e: Pointed) => { e.currentTarget.setPointerCapture(e.pointerId); held.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); gap.current = 0; };
  const move = (e: Pointed) => {
    const was = held.current.get(e.pointerId);
    if (!was) return;
    held.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const both = [...held.current.values()];
    if (both.length === 2) {
      const now = Math.hypot(both[0].x - both[1].x, both[0].y - both[1].y);
      if (gap.current) renderer.zoom(gap.current / now);
      gap.current = now;
      return;
    }
    turn(e.clientX - was.x, e.clientY - was.y);
  };
  const up = (e: Pointed) => { held.current.delete(e.pointerId); gap.current = 0; };
  const turn = (x: number, y: number) => renderer.turn(x * 0.0055, y * 0.0055);
  useEffect(() => {
    const el = canvas.current;
    const wheel = (e: WheelEvent) => { e.preventDefault(); renderer.zoom(Math.exp(Math.sign(e.deltaY) * 0.09)); };
    el?.addEventListener("wheel", wheel, { passive: false });
    return () => el?.removeEventListener("wheel", wheel);
  }, [renderer]);

  /** To keep it is twice as sharp; to send it has the size of a telephone, which any chat takes. */
  const file = async (k: 1 | 2): Promise<File> => {
    const big = document.createElement("canvas");
    [big.width, big.height] = [f.w * k, f.h * k];
    const ctx = big.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    renderer.still(2, (gl) => ctx.drawImage(gl, 0, 0, big.width, big.height));
    ctx.scale(k, k);
    drawStyled(kept.style, ctx, f.w, f.h, card!, shown, inkOf(paper), `${location.host}/share`);
    const blob = await new Promise<Blob | null>((done) => big.toBlob(done, "image/png"));
    if (!blob) throw new Error("no picture");
    const name = `fusion-${card!.name}-${f.label.replace(":", "x")}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-");
    return new File([withCard(new Uint8Array(await blob.arrayBuffer()), code)], `${name}.png`, { type: "image/png" });
  };
  const job = (what: () => Promise<string>, failed: string) => async () => {
    setBusy(true);
    say("");
    try { say(await what()); } catch (e) { say(e instanceof DOMException && e.name === "AbortError" ? "" : failed); }
    setBusy(false);
  };
  const send = job(async () => { await navigator.share({ files: [await file(1)], title: `${card!.name}, my Core`, text: `${sentence(card!, shown)} Put your career beside it: ${link()}` }); return "Sent."; }, "This browser did not send it. Save the picture and copy the link instead.");
  const keep = job(async () => { const x = await file(2); save(x, x.name); return `Saved, ${f.w * 2} by ${f.h * 2} pixels.`; }, "The picture could not be made.");
  const copy = job(async () => { await navigator.clipboard.write([new ClipboardItem({ "image/png": file(1).then((x) => new Blob([x], { type: "image/png" })) })]); return "Picture copied."; }, "This browser does not let a page copy pictures. Save it instead.");
  const copyLink = job(async () => { await navigator.clipboard.writeText(link()); return "Link copied. Whoever opens it can put their career beside yours."; }, "The link could not be copied.");

  if (!card) return null;
  return (
    <dialog ref={box} className="share" aria-labelledby="share-title" onClose={close} style={{ "--card": cardTone(paper).ground, "--ratio": f.w / f.h } as React.CSSProperties}>
      <div className="share-stage">
        <canvas ref={canvas} data-turn role="img" aria-label={`${sentence(card, shown)} The Core of this career stands above it.`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        <div role="group" aria-label="Turn the Core" className="share-turn">
          <button type="button" aria-label="Turn left" onClick={() => turn(-60, 0)}><RotateCcw aria-hidden className="size-4" /></button>
          <button type="button" aria-label="Turn right" onClick={() => turn(60, 0)}><RotateCw aria-hidden className="size-4" /></button>
          <button type="button" aria-label="Step back" onClick={() => renderer.zoom(1.15)}><Minus aria-hidden className="size-4" /></button>
          <button type="button" aria-label="Come closer" onClick={() => renderer.zoom(0.87)}><Plus aria-hidden className="size-4" /></button>
          <button type="button" className="share-x" aria-label="Close" onClick={() => box.current?.close()}><X aria-hidden className="size-5" /></button>
        </div>
      </div>
      <div className="share-side">
        <header>
          <h2 id="share-title" tabIndex={-1}>Share my Core</h2>
          <button type="button" className="share-x" aria-label="Close" onClick={() => box.current?.close()}><X aria-hidden className="size-5" /></button>
        </header>
        <fieldset>
          <legend>Card</legend>
          <div className="share-chips">{CARD_STYLES.map((x) => <button key={x.id} type="button" title={x.says} aria-pressed={x.id === kept.style} onClick={() => setKept({ ...kept, style: x.id })}>{x.label}</button>)}</div>
          <p className="share-says">{CARD_STYLES.find((x) => x.id === kept.style)!.says}.</p>
        </fieldset>
        <fieldset>
          <legend>Format</legend>
          <div className="share-formats">{FORMATS.map((x) => <button key={x.id} type="button" title={x.says} aria-pressed={x.id === f.id} onClick={() => setKept({ ...kept, format: x.id })}><i aria-hidden style={{ aspectRatio: `${x.w} / ${x.h}` }} />{x.label}</button>)}</div>
        </fieldset>
        <div className="share-two">
          <label>About
            <select className="field" value={node} onChange={(e) => setNode(Number(e.target.value))}>
              {core.career.playerTeam != null && lists.team.includes(core.career.playerTeam) && <optgroup label="Own constructor"><option value={core.career.playerTeam}>{core.nodes[core.career.playerTeam].n}</option></optgroup>}
              {(["team", "driver"] as const).map((k) => <optgroup key={k} label={k === "team" ? "Constructors" : "Drivers"}>{lists[k].filter((i) => i !== core.career.playerTeam).map((i) => <option key={i} value={i}>{core.nodes[i].n}</option>)}</optgroup>)}
            </select>
          </label>
          <label>Line above the name
            <input className="field" value={title} maxLength={40} placeholder="Your name, or none" onChange={(e) => setTyped(e.target.value)} />
          </label>
        </div>
        <fieldset>
          <legend>Shape</legend>
          <div className="share-chips">{FORMATIONS.map((x) => <button key={x.id} type="button" title={x.reads} aria-pressed={x.id === form} onClick={() => setForm(x.id)}>{x.label}</button>)}</div>
        </fieldset>
        <div className="share-two">
          <fieldset>
            <legend>Light</legend>
            <div className="share-chips"><button type="button" aria-pressed={!kept.theirs} onClick={() => setKept({ ...kept, theirs: false })}>Everything</button><button type="button" aria-pressed={kept.theirs} onClick={() => setKept({ ...kept, theirs: true })}>Only theirs</button></div>
          </fieldset>
          <label>Colours<select className="field" value={by} onChange={(e) => setBy(e.target.value as ColorBy)}>{COLOR_BY.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        </div>
        <fieldset>
          <legend>Figures <span>up to four</span></legend>
          <div className="share-chips">
            {all.map((x) => {
              const on = shown.includes(x);
              return <button key={x.id} type="button" aria-pressed={on} disabled={!on && shown.length >= 4} onClick={() => setKept({ ...kept, figures: on ? (shown.length > 1 ? shown.filter((y) => y !== x).map((y) => y.id) : shown.map((y) => y.id)) : [...shown.map((y) => y.id), x.id] })}><b>{x.value}</b> {x.label}</button>;
            })}
          </div>
        </fieldset>
        <div className="share-do">
          {sends && <button type="button" className="is-main" disabled={busy || !code} onClick={send}><Send aria-hidden className="size-4" />Share</button>}
          <button type="button" className={clsx(!sends && "is-main")} disabled={busy || !code} onClick={keep}><Download aria-hidden className="size-4" /><b>Save<span> picture</span></b></button>
          <button type="button" disabled={busy || !code} onClick={copyLink}><Link2 aria-hidden className="size-4" />Copy link</button>
          <button type="button" disabled={busy || !code} onClick={copy}><Copy aria-hidden className="size-4" /><b>Copy<span> picture</span></b></button>
        </div>
        <p role="status" className="studio-said">{said}</p>
        <footer>
          <p>The link carries this card itself: the names on it, the seasons, and place and points of each race. Nothing is uploaded, and nothing else of the save goes with it.</p>
          <p><Link href={`/share#${code}`}>See it as others will<ArrowUpRight aria-hidden className="size-3.5" /></Link><Link href="/share">Open a link from somebody<ArrowUpRight aria-hidden className="size-3.5" /></Link></p>
        </footer>
      </div>
    </dialog>
  );
}
