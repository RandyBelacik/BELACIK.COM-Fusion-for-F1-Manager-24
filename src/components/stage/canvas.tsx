"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { bloom, grain, type Ink, type Pen } from "./light";

/** What a stage shows: the drawing, and what stands at a place of it. All of it is on the page as text too. */
export type Art<T> = {
  /** Paints everything that shines. Called again for every frame while something moves. */
  paint: (p: Pen, data: T) => void;
  /** Words and fine lines over it, which must stay sharp. */
  words?: (p: Pen, data: T) => void;
  /** Which thing stands at a place, or -1. */
  hit?: (x: number, y: number, w: number, h: number, data: T) => number;
  /** How strongly bright places shine over their surroundings, 0 to 1. */
  bloom?: number;
  /** It goes on moving after it has come out. */
  alive?: boolean;
  /** Seconds it takes to come out. */
  takes?: number;
  /** The moment shown when nothing may move. */
  rest?: number;
};

/** How long a picture goes on moving after the last sign of the person at the page. */
const AWAKE = 20_000;
/** More pixels than this are not worth their time, and a device that is slow gets fewer. */
const MOST = 2_200_000;
const LEAST = 500_000;
/** Milliseconds a moving frame may take before the picture is painted smaller. One value for the visit, so that the next page begins with what suits the device. */
const SLOW = 11;
let room = MOST;

/** Reading styles makes the browser work the whole page out again, so what was read counts for every picture until the look changes. */
const inks = new Map<string, Ink>();
/** The colours of the look the page has now. */
export const inkNow = (el: Element): Ink => {
  const root = document.documentElement;
  const key = `${root.dataset.look} ${root.dataset.accent} ${root.getAttribute("style") ?? ""} ${!!el.closest("[data-theme=dark]")}`;
  const known = inks.get(key);
  if (known) return known;
  if (inks.size > 12) inks.clear();
  const ink = readInk(el);
  inks.set(key, ink);
  return ink;
};
const readInk = (el: Element): Ink => {
  const s = getComputedStyle(el);
  const v = (k: string, d: string) => s.getPropertyValue(k).trim() || d;
  const hex = (k: string, d: string) => { const x = v(k, d); return /^#[0-9a-f]{6}$/i.test(x) ? x : d; };
  const paper = document.documentElement.dataset.look === "light" && !el.closest("[data-theme=dark]");
  // The accent can be a light-dark() of the person's choice, which only a used colour resolves.
  const probe = document.createElement("i");
  probe.style.color = "var(--color-accent)";
  el.parentElement!.append(probe);
  const rgb = getComputedStyle(probe).color.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [255, 74, 141];
  probe.remove();
  return {
    paper, bg: hex("--color-bg", paper ? "#f1eeea" : "#07060a"), fg: hex("--color-fg", "#f5eff6"), mute: hex("--color-fg-3", "#9d91a4"), line: hex("--color-line-strong", "#453a53"),
    accent: `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`, second: hex("--color-second", "#6fd0ff"), gold: paper ? "#8a6a00" : "#ffcf5c",
    sans: `${v("--font-ui", "Archivo")}, sans-serif`, mono: `${v("--font-code", "monospace")}, monospace`,
  };
};

const pathOf = (href: string | null | undefined): string | null => (href?.startsWith("/") ? href.split(/[?#]/)[0] : null);

/** Which thing of a picture opens which page. A picture answers for as many as it has, so it is asked until it has none left. */
function paths(href: (i: number) => string | null): Map<string, number> {
  const out = new Map<string, number>();
  // Some pictures number a second kind of thing from 1000.
  for (const from of [0, 1000]) for (let i = from; i < from + 500; i++) {
    let p: string | null;
    try { p = pathOf(href(i)); } catch { break; }
    if (p && !out.has(p)) out.set(p, i);
  }
  return out;
}

/** The rows and tiles of the page that lead to the same place. */
function mark(path: string | null): () => void {
  const lit: Element[] = [];
  if (path)
    for (const a of document.querySelectorAll<HTMLAnchorElement>(`main a[href^="${CSS.escape(path).replaceAll("\\/", "/")}"]`)) {
      const box = pathOf(a.getAttribute("href")) === path ? a.closest("tbody tr, [data-row], li") : null;
      if (box && !box.closest("nav") && lit.length < 24) { box.setAttribute("data-lit", ""); lit.push(box); }
    }
  return () => { for (const x of lit) x.removeAttribute("data-lit"); };
}

/** The picture of a stage. `says` names what is pointed at and `href` opens it; both are also in the page below. */
export function Light<T>({ data, art, label, says, href, pick, chosen = -1, className = "stage-art" }: { data: T; /** Pressing a thing chooses it on the page instead of opening another. */ pick?: (i: number) => void; /** The thing chosen, lit while nothing is pointed at. */ chosen?: number; art: Art<T>; /** What the picture shows, for those who do not see it. */ label: string; says?: (i: number) => string; href?: (i: number) => string | null; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [at, setAt] = useState(-1);
  const lit = at >= 0 ? at : chosen;
  const now = useRef({ data, at: lit });
  const again = useRef<() => void>(() => {});
  const router = useRouter();
  // The picture and the page are one instrument: a row pointed at lights its thing, a thing pointed at marks its rows.
  const [own, setOwn] = useState(false);
  const opens = useRef(href);
  useEffect(() => { opens.current = href; });
  useEffect(() => (own && at >= 0 ? mark(pathOf(opens.current?.(at))) : undefined), [own, at]);
  useEffect(() => {
    if (!art.hit || !opens.current) return;
    let map: Map<string, number> | null = null;
    let was = -1;
    const over = (e: Event) => {
      const el = e.target instanceof Element && e.target !== canvas.current ? e.target.closest("main a[href], main tbody tr") : null;
      const links = el instanceof HTMLAnchorElement ? [el, ...(el.closest("tbody tr")?.querySelectorAll("a[href]") ?? [])] : [...(el?.querySelectorAll("a[href]") ?? [])];
      if (links.length) map ??= paths(opens.current!);
      const i = links.reduce((found, a) => (found >= 0 ? found : (map!.get(pathOf(a.getAttribute("href")) ?? "") ?? -1)), -1);
      if (i === was) return;
      if (e.target !== canvas.current) { setOwn(false); setAt(i); }
      was = i;
    };
    document.addEventListener("pointerover", over, { passive: true });
    document.addEventListener("focusin", over);
    return () => { document.removeEventListener("pointerover", over); document.removeEventListener("focusin", over); };
  }, [art, data]);
  useEffect(() => { now.current = { data, at: lit }; again.current(); }, [data, lit]);
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d", { alpha: false });
    if (!c) return;
    let [w, h, raf, began, last, seen, gone] = [0, 0, 0, 0, 0, false, false];
    let ink = inkNow(el);
    let heard = performance.now();
    let scrolled = -1e9;
    let look: [number, number] = [0, 0];
    let eye: [number, number] = [0, 0];
    const quiet = matchMedia("(prefers-reduced-motion: reduce)");
    const still = () => quiet.matches || document.documentElement.dataset.motion === "off";
    const takes = (art.takes ?? 1.8) * 1000;
    const draw = (t: number) => {
      if (!w || !h) return;
      const calm = still();
      const pen: Pen = { c, w, h, grow: calm ? 1 : Math.min(1, (t - began) / takes), t: calm ? (art.rest ?? 6) : (t - began) / 1000, at: now.current.at, look: calm ? [0, 0] : eye, ink, narrow: w < 720 };
      const k = el.width / w;
      c.setTransform(k, 0, 0, k, 0, 0);
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.fillStyle = ink.bg;
      c.fillRect(0, 0, w, h);
      c.save();
      art.paint(pen, now.current.data);
      c.restore();
      if (!ink.paper) bloom(el, c, art.bloom ?? 0.55);
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      if (!ink.paper) grain(c);
      c.save();
      art.words?.(pen, now.current.data);
      c.restore();
    };
    /** What a frame costs, smoothed. A resting picture is painted once more at full size. */
    let cost = 0;
    let sharp = false;
    const fit = (most: number) => {
      const k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(most / Math.max(1, w * h)));
      const [cw, ch] = [Math.round(w * k), Math.round(h * k)];
      if (el.width !== cw || el.height !== ch) [el.width, el.height] = [cw, ch];
    };
    let resting: ReturnType<typeof setTimeout> | undefined;
    const step = (t: number) => {
      raf = 0;
      if (gone || !seen || document.hidden) return;
      began ||= t;
      const growing = t - began < takes && !still();
      // While the page is scrolled all of the time belongs to the scrolling; the picture goes on where it was a moment later.
      if (!growing && t - scrolled < 140) { raf = requestAnimationFrame(step); return; }
      const drifting = Math.hypot(look[0] - eye[0], look[1] - eye[1]) > 0.002;
      // While it comes out every frame counts; afterwards half of them are enough.
      const goes = !still() && (growing || drifting || (!!art.alive && t - heard < AWAKE));
      // The page comes first: a picture never takes more than a third of the time.
      if (t - last > Math.max(growing ? 0 : 30, cost * 3)) {
        if (goes && sharp) { sharp = false; fit(room); }
        const dt = Math.min(0.1, (t - last) / 1000);
        eye = [eye[0] + (look[0] - eye[0]) * Math.min(1, dt * 5), eye[1] + (look[1] - eye[1]) * Math.min(1, dt * 5)];
        last = t;
        const from = performance.now();
        draw(t);
        cost += (performance.now() - from - cost) * 0.25;
        if (goes && cost > SLOW && room > LEAST) { room = Math.max(LEAST, room * 0.65); cost *= 0.65; fit(room); draw(t); }
      }
      if (goes) raf = requestAnimationFrame(step);
      else if (room < MOST && !sharp) {
        clearTimeout(resting);
        resting = setTimeout(() => { if (gone || raf || !seen) return; sharp = true; fit(MOST); draw(performance.now()); }, 240);
      }
    };
    const wake = () => { raf ||= requestAnimationFrame(step); };
    again.current = () => { last = 0; wake(); };
    const size = new ResizeObserver(([e]) => {
      [w, h] = [e.contentRect.width, e.contentRect.height];
      sharp = false;
      fit(room);
      again.current();
    });
    const near = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) again.current(); });
    const sign = (e: Event) => { heard = performance.now(); if (e.type === "scroll") scrolled = heard; if (art.alive) wake(); };
    const looks = new MutationObserver(() => { ink = inkNow(el); again.current(); });
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      look = [((e.clientX - b.left) / b.width) * 2 - 1, ((e.clientY - b.top) / b.height) * 2 - 1];
      heard = performance.now();
      wake();
    };
    const box = el.parentElement!;
    // The type has to be there before it is drawn: a canvas does not wait for it.
    const begin = () => {
      if (gone) return;
      ink = inkNow(el);
      size.observe(el);
      near.observe(el);
      el.dataset.on = "";
    };
    Promise.all([`800 40px ${ink.sans}`, `500 12px ${ink.mono}`].map((x) => document.fonts.load(x))).then(begin, begin);
    looks.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look", "data-accent", "data-motion"] });
    box.addEventListener("pointermove", move);
    for (const e of ["scroll", "keydown", "touchstart"] as const) window.addEventListener(e, sign, { passive: true });
    const back = () => again.current();
    document.addEventListener("visibilitychange", back);
    quiet.addEventListener("change", back);
    return () => {
      gone = true;
      clearTimeout(resting);
      cancelAnimationFrame(raf);
      size.disconnect();
      near.disconnect();
      looks.disconnect();
      box.removeEventListener("pointermove", move);
      for (const e of ["scroll", "keydown", "touchstart"] as const) window.removeEventListener(e, sign);
      document.removeEventListener("visibilitychange", back);
      quiet.removeEventListener("change", back);
    };
  }, [art]);
  const over = (e: { clientX: number; clientY: number }) => {
    if (!art.hit) return -1;
    const b = canvas.current!.getBoundingClientRect();
    return art.hit(e.clientX - b.left, e.clientY - b.top, b.width, b.height, data);
  };
  const to = at >= 0 ? href?.(at) : null;
  return (
    <>
      <canvas
        ref={canvas} className={className} role="img" aria-label={label} style={to || (pick && at >= 0) ? { cursor: "pointer" } : undefined}
        onPointerMove={(e) => { const i = over(e); if (!own) setOwn(true); if (i !== at) setAt(i); }} onPointerLeave={() => setAt(-1)}
        onClick={(e) => { const i = over(e); if (pick) { if (i >= 0) pick(i); return; } const go = i >= 0 ? href?.(i) : null; if (go) router.push(go); }}
      />
      {says && at >= 0 && <p aria-hidden className="stage-says">{says(at)}</p>}
    </>
  );
}
