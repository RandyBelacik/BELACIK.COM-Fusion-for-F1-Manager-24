"use client";

import { useEffect, useRef } from "react";

/** The size of the rulings under the page, in rem; the style sheet uses the same. */
const CELL = 4;
/** Milliseconds after the last movement at which the light goes out. */
const REST = 2400;

/** A light under the page that follows the mouse a little late. It only moves two layers, so the page itself is never painted for it. */
export function Lamp() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const lines = el.firstElementChild as HTMLElement;
    if (!matchMedia("(pointer: fine)").matches) return;
    const quiet = matchMedia("(prefers-reduced-motion: reduce)");
    let [x, y, tx, ty, raf, last] = [0, 0, 0, 0, 0, 0];
    let rest: ReturnType<typeof setTimeout> | undefined;
    const step = (t: number) => {
      const near = 1 - Math.exp(-Math.min(60, t - last || 16) / 90);
      last = t;
      [x, y] = [x + (tx - x) * near, y + (ty - y) * near];
      const cell = CELL * parseFloat(getComputedStyle(document.documentElement).fontSize);
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      lines.style.transform = `translate3d(${-(((x % cell) + cell) % cell)}px, ${-(((y % cell) + cell) % cell)}px, 0)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(step) : 0;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || quiet.matches || document.documentElement.dataset.motion === "off") return;
      [tx, ty] = [e.clientX, e.clientY];
      if (!el.dataset.on) { [x, y] = [tx, ty]; el.dataset.on = ""; }
      clearTimeout(rest);
      rest = setTimeout(() => { delete el.dataset.on; }, REST);
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); clearTimeout(rest); };
  }, []);
  return <div ref={ref} aria-hidden className="lamp no-print"><i /></div>;
}
