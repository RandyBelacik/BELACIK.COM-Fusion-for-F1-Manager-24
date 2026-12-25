"use client";

import { useEffect, type RefObject } from "react";
import { fieldRound, type Field } from "@/lib/core/field";
import type { Core } from "@/lib/core/model";
import { ARRIVES } from "@/lib/core/score";
import { inkNow } from "../stage/canvas";
import { fieldPainter } from "./field-draw";
import type { Reel } from "./reel";

/** More pixels than this are not worth their time. */
const MOST = 3_000_000;

/** The championship of the constructors over the Core, by the clock of its scene. `still`: nothing may move, so all of it stands. */
export function FieldView({ core, field, own, reel, still, canvas, keep = 1 }: { core: Core; field: Field; own: number; reel: Reel; still: boolean; canvas: RefObject<HTMLCanvasElement | null>; /** How much of its colour the chosen light leaves. */ keep?: number }) {
  useEffect(() => {
    const el = canvas.current!;
    const paint = fieldPainter(core, field, own);
    let ink = inkNow(el);
    let [w, h, gone, drawn] = [0, 0, false, -1];
    const n = field.rounds.length;
    const draw = (anew = true) => {
      if (!w || !h || gone) return;
      const u = still ? n : fieldRound(field, reel.s);
      // The names have glided to their places a second after the last round: from then on nothing changes any more.
      const state = u >= n && reel.s > ARRIVES ? Math.min(1, reel.s - drawn) : -1;
      if (!anew && state >= 1) return;
      if (u < n) drawn = reel.s;
      paint(el, [w, h], ink, u, still ? 1 : Math.min(1, reel.s / (ARRIVES * 0.7)), still ? Infinity : performance.now());
      el.dataset.on = "";
    };
    const size = new ResizeObserver(([e]) => {
      [w, h] = [e.contentRect.width, e.contentRect.height];
      const k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(MOST / Math.max(1, w * h)));
      [el.width, el.height] = [Math.round(w * k), Math.round(h * k)];
      draw();
    });
    const looks = new MutationObserver(() => { ink = inkNow(el); draw(); });
    const begin = () => { if (!gone) { ink = inkNow(el); size.observe(el); } };
    Promise.all([`800 40px ${ink.sans}`, `500 12px ${ink.mono}`].map((x) => document.fonts.load(x))).then(begin, begin);
    looks.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look", "data-accent", "data-shine"] });
    const off = reel.hear(() => draw(false));
    return () => { gone = true; off(); size.disconnect(); looks.disconnect(); };
  }, [core, field, own, reel, still, canvas]);
  return <canvas ref={canvas} className="core-arena" style={keep < 0.95 ? { filter: `saturate(${keep})` } : undefined} aria-hidden />;
}
