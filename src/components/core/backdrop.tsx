"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { sense } from "@/lib/core/sense";
import { ran } from "@/lib/core/facts";
import { onBeat } from "@/lib/heart";
import type { Core, RecordRef } from "@/lib/core/model";
import { listen } from "./seek";

/** What shines: things, records, and the other side of a comparison in its own colour. */
export type Glow = { key: string; nodes: readonly number[]; refs: readonly RecordRef[]; second?: readonly number[] };

/** Waits until the browser has nothing better to do: the page is in use while this picture is still being made. */
const idle = () => new Promise<void>((r) => ("requestIdleCallback" in window ? requestIdleCallback(() => r(), { timeout: 1500 }) : setTimeout(r, 60)));

/** What says that the Core is about to be seen under the picture of a page. */
const CALLS = { keydown: "*", popstate: null, pointerdown: "a, button, input", pointerover: 'a[href^="/core"]' };
/**
 * Under the picture of a page nobody sees the Core, and building it was seen as a stutter in that picture. There it is built when
 * something is typed, another page is opened, or the mouse comes to a way to the Core.
 */
const called = (until: AbortSignal) => new Promise<void>((done) => {
  if (!document.querySelector(".stage:not(.is-bare)")) return done();
  const stop = new AbortController();
  const end = () => { stop.abort(); done(); };
  until.addEventListener("abort", end, { signal: stop.signal });
  for (const [e, on] of Object.entries(CALLS)) window.addEventListener(e, (x) => { if (!on || (x.target as Element).closest?.(on)) end(); }, { passive: true, capture: true, signal: stop.signal });
});

/** How long the picture turns after the last sign of the person at the page. Then it rests, and costs nothing. */
const AWAKE = 25_000;

/**
 * The Core behind a page: the same points from the same graph as at /core, with the records of the page lit. It has no
 * names and takes no clicks, because everything it says stands on the page. Not drawn on narrow windows, without WebGL 2
 * or when it is switched off under Appearance.
 */
export function Backdrop({ core, glow }: { core: Core; glow: Glow | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shine = useRef<((g: Glow | null) => void) | null>(null);
  const [hint, setHint] = useState<Glow | null>(null);
  const now = hint ?? glow;
  const wanted = useRef(now);
  useEffect(() => {
    let gone = false;
    let off = () => {};
    const left = new AbortController();
    (async () => {
      await called(left.signal);
      if (gone) return;
      const [{ layoutOf }, { createRenderer }, { paint, tint }] = await Promise.all([import("./load"), import("./gl"), import("./marks")]);
      await idle();
      if (gone) return;
      const layout = await layoutOf(core);
      await idle();
      const c = canvas.current;
      if (gone || !c) return;
      const isLight = () => document.documentElement.dataset.look === "light";
      const theme = () => { const hex = getComputedStyle(c).getPropertyValue("--color-bg").trim(); return { light: isLight(), bg: (/^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) : [0, 0, 0]) as [number, number, number] }; };
      // One step at a time, so that the page can draw in between.
      let light = isLight();
      const colours = () => paint(core, layout, "team", light);
      let p = colours();
      await idle();
      if (gone) return;
      const r = createRenderer(c, layout, "reactor", theme(), { frame: () => {} });
      if (!r) return;
      off = () => r.destroy();
      await idle();
      if (gone) return;
      let painted = light;
      r.tune({ glow: 0.6, size: 0.8, lines: 0.8, turn: 0.7, scan: 0 });
      const place = () => { const w = c.clientWidth; r.shift(w > 1100 ? 0.5 : 0.42, 0.42, 0.95); };
      let last = "";
      const draw = (g: Glow | null) => {
        if (light !== painted) [p, painted] = [colours(), light];
        const sides = g?.second?.length ? ([new Set(g.nodes), new Set(g.second)] as [Set<number>, Set<number>]) : null;
        const q = sides ? tint(core, layout, p, sides, light) : p;
        r.paint(q.color, p.size, q.thread);
        const some = !!g && g.nodes.length + g.refs.length > 0;
        const state = new Float32Array(layout.count).fill(some ? 0.16 : 0.8);
        const thread = Float32Array.from(layout.threads.driver, (d) => (d < 0 ? (some ? 0.45 : 0.9) : some ? 0.05 : 0.25));
        let wait: Float32Array | null = null;
        if (some) {
          const loud = g.refs.length > 1500 ? 1 : g.refs.length > 300 ? 1.35 : 2;
          for (const [s, i] of g.refs) state[layout.first[s] + i] = loud;
          const all = [...g.nodes, ...(g.second ?? [])];
          for (const n of all) state[n] = 2;
          const who = new Set(all);
          const few = all.length < 7;
          for (let i = 0; i < layout.threads.count; i++) if (who.has(layout.threads.driver[i]) || who.has(layout.threads.team[i])) thread[i] = few ? 1.9 : 0.7;
          if (g.key !== last && g.refs.length > 1) {
            // The records come on in the order of their dates, as in the Core.
            wait = new Float32Array(layout.count);
            const dated = g.refs.map(([s, i]) => layout.first[s] + i).filter((i) => layout.time[i] >= 0).sort((a, b) => layout.time[a] - layout.time[b]);
            dated.forEach((i, k) => { wait![i] = (k / Math.max(1, dated.length - 1)) * 1.1; });
          }
        }
        r.light(state, thread, wait);
        if (g && g.key !== last && g.nodes.length) r.wave(g.nodes[0], 0.5);
        last = g?.key ?? "";
      };
      place();
      draw(wanted.current);
      const still = matchMedia("(prefers-reduced-motion: reduce)");
      let asleep: ReturnType<typeof setTimeout> | undefined;
      let on: boolean | null = null;
      const pace = () => {
        clearTimeout(asleep);
        // Out of sight: scrolled far down, or under the picture of the page.
        const root = document.documentElement;
        const covered = !("seek" in root.dataset || "dive" in root.dataset) && !!document.querySelector(".stage:not(.is-bare)");
        const go = !covered && !still.matches && document.documentElement.dataset.motion !== "off" && !document.hidden && window.scrollY < window.innerHeight * 1.5;
        if (go !== on) r.motion((on = go));
        if (go) asleep = setTimeout(() => r.motion((on = false)), AWAKE);
      };
      const signs = ["pointermove", "keydown", "scroll", "touchstart"] as const;
      let heard = 0;
      const sign = () => { const t = performance.now(); if (on && t - heard < 2000) return; heard = t; pace(); };
      for (const e of signs) window.addEventListener(e, sign, { passive: true });
      document.addEventListener("visibilitychange", pace);
      const looks = new MutationObserver(() => {
        if (isLight() !== light) { light = isLight(); draw(wanted.current); }
        r.theme(theme());
        on = null;
        pace();
      });
      looks.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look", "data-motion", "data-shine"] });
      const size = new ResizeObserver(() => { place(); r.wake(); });
      size.observe(c);
      // On the way to the Core the page steps aside and the picture moves to where it stands there.
      let diving: ReturnType<typeof setTimeout> | undefined;
      const dive = (e: MouseEvent) => {
        const a = (e.target as Element).closest?.("a[href]");
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !a || a.getAttribute("target") || !/^\/core(\?|$)/.test(a.getAttribute("href")!)) return;
        document.documentElement.dataset.dive = "";
        pace();
        r.shift(0, 0, 1);
        clearTimeout(diving);
        diving = setTimeout(() => { delete document.documentElement.dataset.dive; place(); }, 2500);
      };
      document.addEventListener("click", dive, true);
      const calm = onBeat((b) => { const races = ran(core); if (on && races.length === b.of) r.beat(races[b.race].raceId); });
      shine.current = (g) => { pace(); draw(g); };
      pace();
      c.dataset.on = "";
      document.documentElement.dataset.behind = "";
      off = () => {
        calm();
        clearTimeout(asleep);
        clearTimeout(diving);
        document.removeEventListener("click", dive, true);
        delete document.documentElement.dataset.dive;
        for (const e of signs) window.removeEventListener(e, sign);
        document.removeEventListener("visibilitychange", pace);
        looks.disconnect();
        size.disconnect();
        delete document.documentElement.dataset.behind;
        delete document.documentElement.dataset.seek;
        r.destroy();
      };
    })().catch(() => {});
    return () => { gone = true; left.abort(); shine.current = null; off(); };
  }, [core]);
  useEffect(() => {
    wanted.current = now;
    if (hint) document.documentElement.dataset.seek = "";
    else delete document.documentElement.dataset.seek;
    shine.current?.(now);
  }, [now, hint]);
  // What is typed into the search or the console shows where it leads.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const stop = listen({
      career: core.career.id, opens: false,
      hear: (line) => {
        clearTimeout(t);
        if (!line?.trim()) return setHint(null);
        t = setTimeout(() => { const s = sense(core, line); setHint(s && { key: s.key, nodes: s.nodes, refs: s.refs }); }, 110);
      },
    });
    return () => { clearTimeout(t); stop(); };
  }, [core]);
  // Under the page: the bar at the lower edge, which holds this, stands above it.
  const shell = document.querySelector("[data-shell=app]");
  return shell && createPortal(
    <>
      <canvas key={core.career.name + core.total} ref={canvas} aria-hidden className="behind" />
      {glow && <p aria-hidden className="behind-says">Lit in the Core<br />{glow.key}{glow.refs.length > 0 && <><br />{glow.refs.length.toLocaleString("en-GB")} records</>}</p>}
    </>, shell);
}
