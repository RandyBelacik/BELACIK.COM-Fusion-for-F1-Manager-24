"use client";

import clsx from "clsx";
import { Clapperboard, Copy, Download, Printer, Send, Shuffle } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { results, standings } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import { CAREER, climbOf, crowdOf, designOf, designsFor, fightOf, posterOf, posterText, readsOf, rivalsOf, subOf, type DesignId, type PosterData } from "@/lib/core/poster";
import { name, seasonsRun } from "@/lib/core/screens/base";
import { useStored } from "@/lib/use-stored";
import { canRecord, drawnFilm, save } from "./capture";
import type { Hit, More } from "./poster-designs";
import { drawPoster, SHEETS, type Made, type SheetId } from "./poster-draw";
import { GROUNDS, LIGHTS, type Fonts, type GroundId, type LightId, type WordsId } from "./poster-kit";
import "./poster.css";

const WORDS: { id: WordsId; label: string }[] = [{ id: "large", label: "Large" }, { id: "small", label: "Small" }, { id: "none", label: "None" }];
type Kept = { /** Null: the one that suits what it is about. */ design: DesignId | null; format: SheetId; ground: GroundId; light: LightId; words: WordsId; /** Figures by what kind of thing they are about; without an entry the usual ones. */ figures: Record<string, string[]> };
const USUAL: Kept = { design: null, format: "portrait", ground: "night", light: "own", words: "large", figures: {} };
const parse = (raw: unknown, d: Kept): Kept => {
  const v = (raw ?? {}) as Partial<Kept> & { paper?: unknown };
  const one = <T extends string>(list: readonly { id: T }[], x: unknown, usual: T) => list.find((i) => i.id === x)?.id ?? usual;
  const figures = v.figures && typeof v.figures === "object" ? Object.fromEntries(Object.entries(v.figures).slice(0, 4).flatMap(([k, l]) => (Array.isArray(l) ? [[k, l.filter((x): x is string => typeof x === "string").slice(0, 6)]] : []))) : {};
  return { design: typeof v.design === "string" ? v.design : d.design, format: one(SHEETS, v.format, d.format), ground: one(GROUNDS, v.ground, v.paper === true ? "paper" : d.ground), light: one(LIGHTS, v.light, d.light), words: one(WORDS, v.words, d.words), figures };
};
const fontsOf = (): Fonts => {
  const s = getComputedStyle(document.documentElement);
  const v = (k: string, d: string) => s.getPropertyValue(k).trim() || d;
  return { sans: `${v("--font-ui", "Archivo")}, sans-serif`, mono: `${v("--font-code", "monospace")}, monospace`, cut: `${v("--font-cut", "Archivo")}, sans-serif` };
};
/** The type has to be there before it is drawn: a canvas does not wait for it. One that cannot be had is no reason to draw nothing. */
const typeReady = () => { const f = fontsOf(); return Promise.all([`800 40px ${f.sans}`, `500 20px ${f.mono}`, `italic 800 20px ${f.cut}`].map((x) => document.fonts.load(x).catch(() => []))); };
const canSend = () => { try { return typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([""], "a.png", { type: "image/png" })] }); } catch { return false; } };

/** What a figure is, whoever it is about: "1. Verstappen" is the first of a table. */
const partOf = (label: string) => label.replace(/^(\d+\.).*/, "$1").replace(/,.*/, "");
const family = (kind: PosterData["kind"]) => (kind === "team" ? "driver" : kind === "career" ? "season" : kind);
const chosen = (p: PosterData, kept: Kept) => { const own = kept.figures[family(p.kind)]; const l = own ? own.flatMap((x) => p.pool.filter(([k]) => partOf(k) === x).slice(0, 1)) : []; return l.length ? l : p.figures; };

const moreOf = (core: Core, p: PosterData, design: DesignId, until: number, against?: number): More =>
  design === "pulse" ? { crowd: crowdOf(core, p) } : design === "duel" ? { fight: fightOf(core, p, against, until) } : design === "climb" ? { climb: climbOf(core, p, until) } : {};

/**
 * A picture made of races, and all that can be changed about it. The race under the pointer is named below it, and opens. `asked`: the design
 * the line of the window names; without one the last choice.
 */
export function Poster({ core, node, until, asked, open }: { core: Core; node: number; until: number; asked?: string; open: (i: number) => void }) {
  const data = useMemo(() => posterOf(core, node, until), [core, node, until]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hit = useRef<Hit>(() => -1);
  const [kept, setKept] = useStored<Kept>("core:poster", USUAL, parse);
  /** A choice made here goes before the one in the line, until the line names another. */
  const [over, setOver] = useState<{ asked?: string; design: DesignId } | null>(null);
  const [rival, setRival] = useState<{ node: number; other: number } | null>(null);
  const [typed, setTyped] = useState<{ node: number; text: string } | null>(null);
  const [at, setAt] = useState(-1);
  const [said, say] = useState("");
  const [busy, setBusy] = useState(false);
  const [can] = useState(() => ({ send: canSend(), film: canRecord() }));
  const f = SHEETS.find((x) => x.id === kept.format)!;
  const design = data ? designOf(data.kind, over && over.asked === asked ? over.design : (asked ?? kept.design)) : "wheel";
  const against = rival?.node === node ? rival.other : undefined;
  const more = useMemo(() => (data ? moreOf(core, data, design, until, against) : {}), [core, data, design, until, against]);
  const rivals = useMemo(() => (data && design === "duel" ? rivalsOf(core, data, until) : []), [core, data, design, until]);
  const line = typed?.node === node ? typed.text : null;
  const made = useMemo((): Made | null => (data ? { design, ground: kept.ground, light: kept.light, words: kept.words, sub: line?.trim() || subOf(data, design, more.fight ?? null), figures: chosen(data, kept), more } : null), [data, design, kept, line, more]);

  /** The drawing that builds itself up: what it is of, and since when. Another colour or a race that lights up goes on where it is. */
  const built = useRef<{ key: string; from: number | null }>({ key: "", from: null });
  const lit = useRef(-1);
  const paint = useRef(() => {});
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !data || !made) return;
    let frame = 0;
    let gone = false;
    const fonts = fontsOf();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off";
    const key = `${data.kind} ${data.node} ${made.design}`;
    if (built.current.key !== key) built.current = { key, from: null };
    const grow = () => { const { from } = built.current; return calm ? 1 : from == null ? 0 : Math.max(0, Math.min(1, (performance.now() - from) / 2100)); };
    const draw = (k: number) => { ctx.setTransform(el.width / f.w, 0, 0, el.height / f.h, 0, 0); hit.current = drawPoster(ctx, f.w, f.h, data, made, fonts, { grow: k, at: lit.current }); };
    const step = () => { if (gone) return; const k = grow(); draw(k); if (k < 1) frame = requestAnimationFrame(step); };
    typeReady().then(() => { if (gone) return; built.current.from ??= performance.now(); paint.current = () => { if (grow() >= 1) draw(1); }; step(); });
    return () => { gone = true; paint.current = () => {}; cancelAnimationFrame(frame); };
  }, [data, made, f]);
  // While it builds itself up the next frame shows it anyway.
  useEffect(() => { lit.current = at; paint.current(); }, [at]);
  if (!data || !made) return <p className="core-note">No main race has been run yet.</p>;

  const pick = (d: DesignId) => { setOver({ asked, design: d }); setKept({ ...kept, design: d }); setAt(-1); };
  const file = async (sizes: number[]): Promise<{ file: File; w: number; h: number }> => {
    await typeReady();
    for (const k of sizes) {
      const big = document.createElement("canvas");
      [big.width, big.height] = [Math.round(f.w * k), Math.round(f.h * k)];
      const ctx = big.getContext("2d");
      if (!ctx) continue;
      ctx.scale(k, k);
      drawPoster(ctx, f.w, f.h, data, made, fontsOf());
      // Past its limit a browser hands back an empty sheet instead of an error.
      if (!ctx.getImageData(big.width >> 1, big.height >> 1, 1, 1).data[3]) continue;
      const blob = await new Promise<Blob | null>((done) => big.toBlob(done, "image/png"));
      if (blob) return { file: new File([blob], `${title}.png`, { type: "image/png" }), w: big.width, h: big.height };
    }
    throw new Error("no picture");
  };
  const title = `fusion-${data.title}-${design}-${f.label.replace(":", "x")}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-");
  const job = (what: () => Promise<string>, failed: string) => async () => {
    setBusy(true);
    say("");
    try { say(await what()); } catch (e) { say(e instanceof DOMException && e.name === "AbortError" ? "" : failed); }
    setBusy(false);
  };
  const keep = (sizes: number[]) => job(async () => { const x = await file(sizes); save(x.file, x.file.name); return `Saved, ${x.w} by ${x.h} pixels.`; }, "The picture could not be made.");
  // As large as most browsers let a picture be; smaller ones follow for those that do not.
  const most = Math.min(4, Math.floor(Math.sqrt(27e6 / (f.w * f.h)) * 4) / 4);
  const copy = job(async () => { await navigator.clipboard.write([new ClipboardItem({ "image/png": file([2, 1]).then((x) => new Blob([x.file], { type: "image/png" })) })]); return "Copied as a picture."; }, "This browser does not let a page copy pictures. Save it instead.");
  const send = job(async () => { await navigator.share({ files: [(await file([1])).file], title: data.title }); return "Sent."; }, "This browser did not send it. Save the picture instead.");
  const film = job(async () => {
    const el = document.createElement("canvas");
    const k = Math.min(1, 1920 / Math.max(f.w, f.h));
    [el.width, el.height] = [f.w, f.h].map((v) => Math.round((v * k) / 2) * 2);
    const ctx = el.getContext("2d")!;
    const fonts = fontsOf();
    await typeReady();
    say("Filming, six seconds.");
    const x = await drawnFilm(el, (t) => { ctx.setTransform(el.width / f.w, 0, 0, el.height / f.h, 0, 0); drawPoster(ctx, f.w, f.h, data, made, fonts, { grow: Math.min(1, t / 3.8) }); }, 6);
    if (!x) throw new Error("no film");
    save(x.blob, `${title}.${x.end}`);
    return "Saved as a video.";
  }, "This browser could not film it.");
  const any = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)];
  const shuffle = () => { const [d, ground] = [any(designsFor(data.kind).filter((x) => x.id !== design)).id, any(GROUNDS).id]; setOver({ asked, design: d }); setAt(-1); setKept({ ...kept, design: d, ground, light: Math.random() < 0.5 ? "own" : any(LIGHTS).id }); };

  const spot = (e: { clientX: number; clientY: number }) => { const b = canvas.current!.getBoundingClientRect(); return hit.current(((e.clientX - b.left) / b.width) * f.w, ((e.clientY - b.top) / b.height) * f.h); };
  const here = at >= 0 ? data.rays.filter((r) => r.slot === at).map((r) => r.says) : [];
  const parts = made.figures.map(([k]) => partOf(k));
  const toggle = (part: string) => setKept({ ...kept, figures: { ...kept.figures, [family(data.kind)]: parts.includes(part) ? parts.filter((x) => x !== part) : [...parts, part] } });
  const z = f.w > f.h ? 1 : 1.5;
  return (
    <figure className="core-poster" style={{ "--ratio": f.w / f.h } as React.CSSProperties}>
      <div className="core-poster-in">
        <div className="core-poster-view">
          <canvas ref={canvas} width={f.w * z} height={f.h * z} role="img" aria-label={posterText(data)} className={clsx(at >= 0 && "cursor-pointer")}
            onPointerMove={(e) => { const s = spot(e); if (s !== at) setAt(s); }} onPointerLeave={() => setAt(-1)} onClick={(e) => { const s = spot(e); if (s >= 0) open(data.slots[s].node); }} />
          <figcaption aria-live="off">{here.length ? here.join(". ") : readsOf(data, design)}</figcaption>
        </div>
        <div className="core-poster-side">
          <fieldset>
            <legend>Design</legend>
            <div className="core-poster-designs">{designsFor(data.kind).map((d) => <button key={d.id} type="button" aria-pressed={d.id === design} onClick={() => pick(d.id)}><Thumb core={core} data={data} until={until} design={d.id} ground={kept.ground} light={kept.light} against={against} />{d.label}</button>)}</div>
          </fieldset>
          <fieldset>
            <legend>Format</legend>
            <div className="core-poster-formats">{SHEETS.map((x) => <button key={x.id} type="button" title={x.says} aria-pressed={x.id === f.id} onClick={() => setKept({ ...kept, format: x.id })}><i aria-hidden style={{ aspectRatio: `${x.w} / ${x.h}`, height: `${Math.min(34, (46 * x.h) / x.w)}px` }} />{x.label}</button>)}</div>
          </fieldset>
          <div className="core-poster-two">
            <fieldset>
              <legend>Ground</legend>
              <div className="core-poster-chips">{GROUNDS.map((g) => <button key={g.id} type="button" title={g.says} aria-pressed={g.id === kept.ground} onClick={() => setKept({ ...kept, ground: g.id })}>{g.label}</button>)}</div>
            </fieldset>
            <fieldset>
              <legend>Name</legend>
              <div className="core-poster-chips">{WORDS.map((x) => <button key={x.id} type="button" aria-pressed={x.id === kept.words} onClick={() => setKept({ ...kept, words: x.id })}>{x.label}</button>)}</div>
            </fieldset>
          </div>
          <fieldset>
            <legend>Colour</legend>
            <div className="core-poster-lights">{LIGHTS.map((l) => <button key={l.id} type="button" aria-label={l.label} title={l.label} aria-pressed={l.id === kept.light} data-own={l.hex ? undefined : ""} style={l.hex ? { "--c": l.hex } as React.CSSProperties : undefined} onClick={() => setKept({ ...kept, light: l.id })} />)}</div>
          </fieldset>
          {rivals.length > 0 && (
            <label>Against
              <select className="field" value={against ?? rivals[0]} onChange={(e) => setRival({ node, other: Number(e.target.value) })}>{rivals.map((i) => <option key={i} value={i}>{name(core, i)}</option>)}</select>
            </label>
          )}
          {kept.words !== "none" && (
            <label>Line under the name
              <input className="field" value={line ?? ""} maxLength={60} placeholder={subOf(data, design, more.fight ?? null)} onChange={(e) => setTyped({ node, text: e.target.value })} />
            </label>
          )}
          {kept.words === "large" && (
            <fieldset>
              <legend>Figures <span>up to six</span></legend>
              <div className="core-poster-chips">{data.pool.map(([k, v]) => { const on = parts.includes(partOf(k)); return <button key={k} type="button" aria-pressed={on} disabled={on ? parts.length === 1 : parts.length >= 6} onClick={() => toggle(partOf(k))}>{k} <b>{v}</b></button>; })}</div>
            </fieldset>
          )}
          <div className="core-poster-do">
            <button type="button" className="is-main" disabled={busy} onClick={keep([2, 1])}><Download aria-hidden className="size-4" />Save picture</button>
            <button type="button" disabled={busy} title={`Up to ${Math.round(f.w * most)} by ${Math.round(f.h * most)} pixels`} onClick={keep([most, 2.5, 2, 1])}><Printer aria-hidden className="size-4" />Save for print</button>
            {can.film && <button type="button" disabled={busy} title="The picture draws itself, six seconds" onClick={film}><Clapperboard aria-hidden className="size-4" />Save as video</button>}
            <button type="button" disabled={busy} onClick={copy}><Copy aria-hidden className="size-4" />Copy</button>
            {can.send && <button type="button" disabled={busy} onClick={send}><Send aria-hidden className="size-4" />Share</button>}
            <button type="button" title="Another design, ground and colour" onClick={shuffle}><Shuffle aria-hidden className="size-4" />Surprise me</button>
          </div>
          <p role="status" className="core-poster-said">{said}</p>
        </div>
      </div>
    </figure>
  );
}

/** A design with the races of this poster, as small as a stamp. */
function Thumb({ core, data, until, design, ground, light, against }: { core: Core; data: PosterData; until: number; design: DesignId; ground: GroundId; light: LightId; against?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    // One after the other, once the large picture has begun.
    const t = setTimeout(() => {
      const ctx = canvas.current?.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(200 / 640, 0, 0, 200 / 640, 0, 0);
      drawPoster(ctx, 640, 800, data, { design, ground, light, words: "none", sub: "", figures: [], more: moreOf(core, data, design, until, against) }, fontsOf(), { seal: true });
    }, 60);
    return () => clearTimeout(t);
  }, [core, data, until, design, ground, light, against]);
  return <canvas ref={canvas} width={200} height={250} aria-hidden />;
}

const KINDS = [["driver", "Drivers"], ["team", "Constructors"], ["race", "Races"], ["season", "Career"]] as const;
type Kind = (typeof KINDS)[number][0];

/** Everyone side by side: the drawing of each poster alone, in the design that was chosen. No two careers look the same. */
export function Seals({ core, active, asked, pick }: { core: Core; active: number; asked?: string; pick: (i: number) => void }) {
  const [kind, setKind] = useState<Kind>("driver");
  const [{ design }] = useStored<Kept>("core:poster", USUAL, parse);
  const list = useMemo(() => {
    if (kind === "season") return [...(seasonsRun(core).length > 1 ? [CAREER] : []), ...[...seasonsRun(core)].reverse()];
    if (kind === "race") return [...new Set(results(core).toReversed().filter((r) => r.session === "race").map((r) => r.raceId))];
    // The order of the newest season, then whoever raced before it.
    const now = standings(core, seasonsRun(core).at(-1) ?? -1, kind).map((r) => r.key);
    return [...new Set([...now, ...results(core).toReversed().map((r) => (kind === "team" ? r.teamId : r.driverId))])];
  }, [core, kind]);
  return (
    <section aria-label="All posters" className="core-seals">
      <header><h2>Everyone</h2><span role="group" aria-label="Posters of" className="core-styles">{KINDS.map(([id, label]) => <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>{label}</button>)}</span></header>
      <ul>{list.map((i) => <li key={i}><button type="button" aria-pressed={i === active} onClick={() => pick(i)}><Seal core={core} node={i} design={design ?? asked} /><span>{i === CAREER ? "Entire career" : core.nodes[i].n}</span></button></li>)}</ul>
    </section>
  );
}
function Seal({ core, node, design }: { core: Core; node: number; design?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    // Drawn when it comes near the window, one after the other.
    let task: ReturnType<typeof setTimeout> | undefined;
    let seen = false;
    const draw = () => {
      const p = posterOf(core, node);
      if (!p) return;
      const id = designOf(p.kind, design);
      ctx.setTransform(el.width / 720, 0, 0, el.height / 720, 0, 0);
      drawPoster(ctx, 720, 720, p, { design: id, ground: document.documentElement.dataset.look === "light" ? "paper" : "night", light: "own", words: "none", sub: "", figures: [], more: moreOf(core, p, id, Infinity) }, fontsOf(), { seal: "bare" });
    };
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); seen = true; task = setTimeout(draw, 0); } }, { rootMargin: "200px" });
    near.observe(el);
    const look = new MutationObserver(() => seen && draw());
    look.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look", "data-shine"] });
    return () => { near.disconnect(); look.disconnect(); clearTimeout(task); };
  }, [core, node, design]);
  return <canvas ref={canvas} width={440} height={440} aria-hidden />;
}
