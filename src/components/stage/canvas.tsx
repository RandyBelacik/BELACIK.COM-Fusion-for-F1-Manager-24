"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Maximize2, Minus, Play, Plus, RotateCcw, X } from "lucide-react";
import { textScale } from "@/lib/text-scale";
import { onTilt } from "@/lib/tilt";
import { bloom, clamp, grain, hand, spread, type Ink, type Pen } from "./light";
import { keep } from "./keep";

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
  /** How far it can be turned to each side by hand; without it all the way round. For pictures painted from back to front in a fixed order. */
  swing?: number;
  /** It goes on moving after it has come out. */
  alive?: boolean;
  /** What has to be there before the first picture, such as a body that is built beside the page. */
  before?: () => Promise<unknown>;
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
const ROOM_KEY = "fusion:room";
/** What suited the device last time, and a little more, so that a better day is noticed. */
let known = false;
const recall = () => {
  if (known) return;
  known = true;
  try { const v = Number(localStorage.getItem(ROOM_KEY)); if (v >= LEAST && v < MOST) room = Math.min(MOST, v * 1.25); } catch { /* without storage every visit finds it anew */ }
};
const remember = () => { try { localStorage.setItem(ROOM_KEY, String(Math.round(room))); } catch { /* as above */ } };

/** The picture as the page shows it. */
const HOME_ = { yaw: 0, pitch: 0, x: 0, y: 0, z: 1 };
type Place = typeof HOME_;
const [NEAREST, FARTHEST] = [12, 0.6];
/** Turns the eyes of a picture while `f` runs. */
function turned<T>(v: Place, f: () => T): T {
  [hand.yaw, hand.pitch, hand.used] = [v.yaw, v.pitch, false];
  try { return f(); } finally { [hand.yaw, hand.pitch] = [0, 0]; }
}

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
  /** Where the person has put the picture, and where it is on its way there: turned, moved in pixels, and how close. */
  const place = useRef({ to: { ...HOME_ }, at: { ...HOME_ }, moved: false, turns: false });
  const [away, setAway] = useState(false);
  const [wide, setWide] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  /** The light the picture of a page throws on what stands below it. */
  const air = useRef<HTMLCanvasElement>(null);
  const [below, setBelow] = useState<Element | null>(null);
  const anew = useRef<() => void>(() => {});
  const router = useRouter();
  // The picture and the page are one instrument: a row pointed at lights its thing, a thing pointed at marks its rows.
  const [own, setOwn] = useState(false);
  const opens = useRef(href);
  useEffect(() => { opens.current = href; });
  // Only what the pointer stays on is looked for on the page: each mark makes the browser work the styles of the page out again.
  useEffect(() => {
    if (!own || at < 0) return;
    let undo = () => {};
    const wait = setTimeout(() => { undo = mark(pathOf(opens.current?.(at))); }, 110);
    return () => { clearTimeout(wait); undo(); };
  }, [own, at]);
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
    recall();
    let [w, h, raf, last, seen, gone] = [0, 0, 0, 0, false, false];
    /** Milliseconds the picture has lived. They pass only while it is drawn, so a busy moment of the page never makes it jump. */
    let life = 0;
    /** How fast it lives, 0 to 1: it falls asleep and wakes up softly. */
    let flow = 1;
    /** Milliseconds between two frames of the screen, frames since the last drawing, and every how many it draws. The rhythm is the same while it comes out and afterwards. */
    let [tick, before, frames, every] = [16.7, 0, 0, 1];
    let ink = inkNow(el);
    let heard = performance.now();
    let scrolled = -1e9;
    let look: [number, number] = [0, 0];
    let eye: [number, number] = [0, 0];
    let [leans, painted, soften] = [false, 0, 0];
    /** The light the mouse carries over the picture, and when the mouse last moved in it. */
    let [torch, carried] = [0, -1e9];
    /** Something in the picture is moved by hand; then every frame counts. */
    let moves = false;
    const quiet = matchMedia("(prefers-reduced-motion: reduce)");
    const still = () => quiet.matches || document.documentElement.dataset.motion === "off";
    const takes = (art.takes ?? 1.8) * 1000;
    const draw = () => {
      if (!w || !h) return;
      const calm = still();
      const pen: Pen = { c, w, h, grow: calm ? 1 : Math.min(1, life / takes), t: calm ? (art.rest ?? 6) : life / 1000, at: now.current.at, look: calm ? [0, 0] : eye, ink, narrow: w < 720 };
      // On a large window everything in the picture is drawn larger, as if the window were smaller and closer.
      const ui = textScale();
      [pen.w, pen.h] = [w / ui, h / ui];
      const k = (el.width / w) * ui;
      c.setTransform(k, 0, 0, k, 0, 0);
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.fillStyle = ink.bg;
      c.fillRect(0, 0, w, h);
      const v = place.current.at;
      const put = () => { c.translate(v.x / ui, v.y / ui); c.scale(v.z, v.z); };
      c.save();
      put();
      const seenAt = leans && !calm ? { ...v, yaw: v.yaw + eye[0] * 0.13, pitch: v.pitch + eye[1] * 0.08 } : v;
      turned(seenAt, () => art.paint(pen, now.current.data));
      place.current.turns = hand.used;
      c.restore();
      if (!ink.paper) {
        bloom(el, c, (art.bloom ?? 0.45) * (pen.narrow ? 0.5 : 0.85), pen.grow === 1 && !moves && soften++ % 2 === 1, calm ? undefined : [(eye[0] + 1) / 2, (eye[1] + 1) / 2, torch], ink.bg);
        const [far, soft] = [air.current, spread(el)];
        if (far && soft && (painted++ % 4 === 0 || pen.grow === 1 && !art.alive)) {
          const x = far.getContext("2d", { alpha: false })!;
          x.globalCompositeOperation = "copy";
          x.drawImage(soft, 0, soft.height * 0.25, soft.width, soft.height * 0.75, 0, 0, far.width, far.height);
        }
      }
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      if (!ink.paper) grain(c);
      c.save();
      put();
      turned(seenAt, () => art.words?.(pen, now.current.data));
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
      if (before) tick = Math.min(tick * 1.01, Math.max(4, t - before));
      before = t;
      const growing = life < takes && !still();
      // While the page is scrolled all of the time belongs to the scrolling; the picture goes on where it was a moment later.
      if (!growing && t - scrolled < 140) { raf = requestAnimationFrame(step); return; }
      const lit = t - carried < 1800 ? 1 : 0;
      const drifting = Math.hypot(look[0] - eye[0], look[1] - eye[1]) > 0.002 || Math.abs(lit - torch) > 0.02;
      const { to, at: from_ } = place.current;
      const travels = Math.abs(to.yaw - from_.yaw) + Math.abs(to.pitch - from_.pitch) > 0.001 || Math.abs(to.x - from_.x) + Math.abs(to.y - from_.y) > 0.3 || Math.abs(to.z / from_.z - 1) > 0.001;
      const goes = travels || !still() && (growing || drifting || (!!art.alive && (t - heard < AWAKE || flow > 0.01)));
      // The page comes first: a picture that is dear is drawn at every second or third frame, always the same, because a change of the rhythm is seen as a stutter.
      // What a hand moves follows at every frame.
      moves = travels;
      if (++frames >= (travels ? 1 : every) * Math.max(1, Math.round(15 / tick))) {
        frames = 0;
        if (goes && sharp) { sharp = false; fit(room); }
        const dt = Math.min(0.1, (t - last) / 1000);
        eye = [eye[0] + (look[0] - eye[0]) * Math.min(1, dt * 5), eye[1] + (look[1] - eye[1]) * Math.min(1, dt * 5)];
        torch = still() ? 0 : torch + (lit - torch) * Math.min(1, dt * (lit ? 6 : 1.8));
        const near_ = still() ? 1 : Math.min(1, dt * 11);
        for (const k of ["yaw", "pitch", "x", "y", "z"] as const) from_[k] = travels ? from_[k] + (to[k] - from_[k]) * near_ : to[k];
        last = t;
        if (!still()) {
          const awake = growing || !art.alive || t - heard < AWAKE;
          flow = growing ? 1 : clamp(flow + (awake ? dt : -dt) / 1.6);
          life += Math.min(dt, 0.05) * 1000 * flow;
        }
        const from = performance.now();
        draw();
        cost += (performance.now() - from - cost) * 0.25;
        every = cost > every * 6.5 && every < 3 ? every + 1 : cost < (every - 1) * 4 ? every - 1 : every;
        if (goes && cost > SLOW && room > LEAST) { room = Math.max(LEAST, room * 0.65); cost *= 0.65; fit(room); draw(); remember(); }
      }
      if (goes) raf = requestAnimationFrame(step);
      else if (room < MOST && !sharp && !art.alive) {
        clearTimeout(resting);
        resting = setTimeout(() => { if (gone || raf || !seen) return; sharp = true; fit(MOST); draw(); }, 240);
      }
    };
    const wake = () => { if (!raf) before = 0; raf ||= requestAnimationFrame(step); };
    again.current = () => { last = 0; frames = 99; wake(); };
    anew.current = () => { life = 0; again.current(); };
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
      if (e.pointerType === "mouse") carried = heard;
      wake();
    };
    const leave = () => { carried = -1e9; wake(); };
    const box = el.parentElement!;
    const level = onTilt((t) => { leans = true; look = [t[0], t[1]]; heard = performance.now(); if (seen) wake(); });
    // The type has to be there before it is drawn: a canvas does not wait for it.
    const begin = () => {
      if (gone) return;
      ink = inkNow(el);
      size.observe(el);
      near.observe(el);
      el.dataset.on = "";
    };
    Promise.all([art.before?.(), ...[`800 40px ${ink.sans}`, `500 12px ${ink.mono}`].map((x) => document.fonts.load(x))]).then(begin, begin);
    looks.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look", "data-accent", "data-motion", "data-shine"] });
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerleave", leave);
    for (const e of ["scroll", "keydown", "touchstart"] as const) window.addEventListener(e, sign, { passive: true });
    const back = () => again.current();
    document.addEventListener("visibilitychange", back);
    quiet.addEventListener("change", back);
    return () => {
      gone = true;
      level();
      clearTimeout(resting);
      cancelAnimationFrame(raf);
      size.disconnect();
      near.disconnect();
      looks.disconnect();
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerleave", leave);
      for (const e of ["scroll", "keydown", "touchstart"] as const) window.removeEventListener(e, sign);
      document.removeEventListener("visibilitychange", back);
      quiet.removeEventListener("change", back);
    };
  }, [art]);
  const over = (e: { clientX: number; clientY: number }) => {
    if (!art.hit) return -1;
    const b = canvas.current!.getBoundingClientRect();
    const v = place.current.at;
    const ui = textScale();
    return turned(v, () => art.hit!((e.clientX - b.left - v.x) / v.z / ui, (e.clientY - b.top - v.y) / v.z / ui, b.width / ui, b.height / ui, data));
  };
  /** Moves the picture on: by a turn, a way in pixels, or closer to a place of it. */
  const go = useCallback((by: Partial<Place>, about?: [number, number]) => {
    const { to } = place.current;
    const limit = art.swing ?? Infinity;
    to.yaw = clamp(to.yaw + (by.yaw ?? 0), -limit, limit);
    to.pitch = clamp(to.pitch + (by.pitch ?? 0), -Math.min(1.4, limit), Math.min(1.4, limit));
    const [w, h] = [canvas.current!.clientWidth, canvas.current!.clientHeight];
    if (by.z) {
      const z = clamp(to.z * by.z, FARTHEST, NEAREST);
      const [px, py] = about ?? [w / 2, h / 2];
      [to.x, to.y, to.z] = [px - ((px - to.x) / to.z) * z, py - ((py - to.y) / to.z) * z, z];
    }
    // It cannot be lost: some of it always stays in sight.
    to.x = clamp(to.x + (by.x ?? 0), w * (0.2 - to.z), w * 0.8);
    to.y = clamp(to.y + (by.y ?? 0), h * (0.2 - to.z), h * 0.8);
    setAway(true);
    again.current();
  }, [art]);
  const home = useCallback(() => { place.current.to = { ...HOME_, yaw: 0 }; place.current.at.yaw = Math.atan2(Math.sin(place.current.at.yaw), Math.cos(place.current.at.yaw)); setAway(false); again.current(); }, []);
  const open = useCallback((on: boolean) => {
    home();
    // The top layer lies over everything, wherever on the page the picture is.
    for (const el of [canvas.current!, bar.current!]) { if (el.popover) el.hidePopover(); if (on) { el.popover = "manual"; el.showPopover?.(); } else el.removeAttribute("popover"); }
    setWide(on);
  }, [home]);
  // Taken with the pointer it turns; a flat picture, a second finger or the Shift key moves it. The wheel belongs to the page, unless the picture fills it.
  useEffect(() => {
    const el = canvas.current!;
    const held = new Map<number, [number, number]>();
    let far = 0;
    const local = (x: number, y: number): [number, number] => { const b = el.getBoundingClientRect(); return [x - b.left, y - b.top]; };
    const down = (e: PointerEvent) => { if (e.button > 2) return; held.set(e.pointerId, [e.clientX, e.clientY]); if (held.size === 1) { far = 0; place.current.moved = false; } };
    const move = (e: PointerEvent) => {
      const was = held.get(e.pointerId);
      if (!was) return;
      const [dx, dy] = [e.clientX - was[0], e.clientY - was[1]];
      far += Math.abs(dx) + Math.abs(dy);
      if (far < 6 && held.size < 2) return;
      if (!place.current.moved) { place.current.moved = true; try { el.setPointerCapture(e.pointerId); } catch {} el.dataset.held = ""; }
      if (held.size > 1) {
        const other = [...held].find(([id]) => id !== e.pointerId)![1];
        const [a, b] = [Math.hypot(was[0] - other[0], was[1] - other[1]), Math.hypot(e.clientX - other[0], e.clientY - other[1])];
        go({ x: dx / 2, y: dy / 2, z: b / Math.max(20, a) }, local((e.clientX + other[0]) / 2, (e.clientY + other[1]) / 2));
      } else if (!place.current.turns || e.shiftKey || (e.buttons & 6) !== 0) go({ x: dx, y: dy });
      else go({ yaw: dx * 0.006, pitch: dy * 0.004 });
      held.set(e.pointerId, [e.clientX, e.clientY]);
    };
    const up = (e: PointerEvent) => { held.delete(e.pointerId); if (!held.size) delete el.dataset.held; };
    const wheel = (e: WheelEvent) => { if (!wide && !e.ctrlKey && !e.metaKey) return; e.preventDefault(); go({ z: Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)) }, local(e.clientX, e.clientY)); };
    const menu = (e: Event) => { if (place.current.moved) e.preventDefault(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") open(false);
      else if (e.key === "+" || e.key === "=") go({ z: 1.25 });
      else if (e.key === "-") go({ z: 0.8 });
      else if (e.key.startsWith("Arrow")) {
        const [x, y] = [e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0, e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0];
        if (place.current.turns && !e.shiftKey) go({ yaw: -x * 0.12, pitch: y * 0.08 }); else go({ x: -x * 60, y: -y * 60 });
      } else if (e.key === "Tab") {
        // Only the picture is in sight, so the focus stays with its buttons.
        const list = [...bar.current!.querySelectorAll("button")];
        const i = list.indexOf(document.activeElement as HTMLButtonElement);
        list[(i + (e.shiftKey ? list.length - 1 : 1)) % list.length]?.focus();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    for (const x of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.addEventListener(x, up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("contextmenu", menu);
    if (wide) window.addEventListener("keydown", key, true);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      for (const x of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.removeEventListener(x, up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("contextmenu", menu);
      window.removeEventListener("keydown", key, true);
    };
  }, [wide, go, open]);
  // Only the picture a page opens with lights the page.
  useEffect(() => {
    const head = canvas.current!.parentElement!;
    const shell = head.matches(".stage") && head.closest("[data-shell=app]");
    if (!shell) return;
    const place = () => { if (air.current) air.current.style.top = `${head.getBoundingClientRect().bottom - shell.getBoundingClientRect().top}px`; again.current(); };
    const size = new ResizeObserver(place);
    size.observe(head);
    const t = requestAnimationFrame(() => { setBelow(shell); requestAnimationFrame(place); });
    return () => { cancelAnimationFrame(t); size.disconnect(); setBelow(null); };
  }, []);
  const to = at >= 0 ? href?.(at) : null;
  return (
    <>
      <canvas
        ref={canvas} className={className} data-wide={wide || undefined} data-away={away || undefined} role="img" aria-label={label} style={to || (pick && at >= 0) ? { cursor: "pointer" } : undefined}
        onPointerMove={(e) => { const i = over(e); if (!own) setOwn(true); if (i !== at) setAt(i); }} onPointerLeave={() => setAt(-1)}
        onDoubleClick={() => { if (away) home(); }}
        onClick={(e) => { if (place.current.moved) return; const i = over(e); if (pick) { if (i >= 0) pick(i); return; } const go = i >= 0 ? href?.(i) : null; if (go) router.push(go); }}
      />
      {says && at >= 0 && !wide && <p aria-hidden className="stage-says">{says(at)}</p>}
      <div ref={bar} className="stage-hand no-print" data-wide={wide || undefined}>
        {wide && <p aria-live="polite">{says && at >= 0 ? says(at) : "Drag to turn, Shift or two fingers to move, wheel to come closer"}</p>}
        {(away || wide) && <button type="button" aria-label="Closer" title="Closer" onClick={() => go({ z: 1.4 })}><Plus className="size-4" /></button>}
        {(away || wide) && <button type="button" aria-label="Farther" title="Farther" onClick={() => go({ z: 1 / 1.4 })}><Minus className="size-4" /></button>}
        {wide && <button type="button" aria-label="Let it come out again" title="Let it come out again" onClick={() => anew.current()}><Play className="size-4" /></button>}
        {wide && <button type="button" aria-label="Save as a picture" title="Save as a picture (PNG)" onClick={() => keep(canvas.current!)}><Download className="size-4" /></button>}
        {away && <button type="button" aria-label="Back to the picture as it was" title="Back to the picture as it was" onClick={home}><RotateCcw className="size-4" /></button>}
        <button type="button" aria-label={wide ? "Close the picture" : "Open the picture to turn, move and zoom it"} title={wide ? "Close (Esc)" : "Open the picture. Drag it to turn or move it"} onClick={() => open(!wide)}>{wide ? <X className="size-4" /> : <Maximize2 className="size-4" />}</button>
      </div>
      {below && createPortal(<canvas ref={air} aria-hidden width={48} height={27} className="stage-air no-print" />, below)}
    </>
  );
}
