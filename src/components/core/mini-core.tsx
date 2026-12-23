"use client";

import { useEffect, useRef } from "react";
import type { Core } from "@/lib/core/model";

/**
 * A career as a small Core, without names and without anything to press: the reactor with some of its races lit. Drawn by the same
 * code from the same graph. Without WebGL 2 nothing is shown, and nothing is lost: what it says stands beside it as text.
 */
export function MiniCore({ core, lit, second, className = "versus-core" }: { core: Core; /** Races whose records shine. Null: all of them. */ lit: ReadonlySet<number> | null; /** Races of the other side, in the second colour. */ second?: ReadonlySet<number>; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const races = useRef({ lit, second });
  const again = useRef<(() => void) | null>(null);
  useEffect(() => {
    let gone = false;
    let off = () => {};
    (async () => {
      const [{ layoutOf }, { createRenderer }, { paint, raceAt, tint }] = await Promise.all([import("./load"), import("./gl"), import("./marks")]);
      const c = canvas.current;
      if (gone || !c) return;
      const layout = layoutOf(core);
      const light = document.documentElement.dataset.look === "light";
      const bg = getComputedStyle(c).getPropertyValue("--color-panel").trim();
      const hex = /^#([0-9a-f]{6})$/i.exec(bg)?.[1];
      const r = createRenderer(c, layout, races.current.second ? "collider" : "reactor", { light, bg: hex ? [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number] : light ? [1, 1, 1] : [0, 0, 0] }, { frame: () => {} });
      if (!r) return;
      const p = paint(core, layout, "family", light);
      // Lines are one pixel of the screen wide, so they are thinner and darker on a fine one.
      const fine = Math.min(2, Math.max(1, devicePixelRatio));
      // At this size the glow of the large picture would run together into one light.
      r.tune(races.current.second ? { glow: 0.6, size: 1.3, lines: 1.1 * fine, turn: 0.8, scan: 0 } : { glow: 0.16, size: 0.5, lines: 0.7, turn: 1, scan: 0 });
      if (races.current.second) r.shift(0, 0.06, 1.3);
      const still = matchMedia("(prefers-reduced-motion: reduce)");
      const pace = () => r.motion(!still.matches && document.documentElement.dataset.motion !== "off");
      const shine = () => {
        const { lit: on, second: other } = races.current;
        const both = on && other;
        const q = both ? tint(core, layout, p, [on, other], light) : p;
        r.paint(q.color, p.size, q.thread);
        const has = (i: number) => on!.has(i) || !!other?.has(i);
        const state = new Float32Array(layout.count).fill(on ? 0.1 : 0.7);
        if (on) {
          core.sets.forEach((s, si) => {
            const k = s.links.indexOf("race");
            if (k >= 0) s.rows.forEach((row, i) => { if (has(row[k] as number)) state[layout.first[si] + i] = both ? 1.5 : 1; });
          });
          for (const i of [...on, ...(other ?? [])]) state[i] = 1.2;
        }
        r.light(state, Float32Array.from(layout.threads.driver, (d, i) => (both ? (d < 0 ? 0.07 : has(raceAt(core, layout, layout.threads.to[i])) ? 1.3 : 0) : d < 0 ? 0.6 : 0.2)));
      };
      again.current = shine;
      shine();
      pace();
      const seen = new IntersectionObserver(([e]) => (e.isIntersecting ? pace() : r.motion(false)));
      seen.observe(c);
      const size = new ResizeObserver(() => r.wake());
      size.observe(c);
      still.addEventListener("change", pace);
      off = () => { seen.disconnect(); size.disconnect(); still.removeEventListener("change", pace); r.destroy(); };
    })().catch(() => {});
    return () => { gone = true; again.current = null; off(); };
  }, [core]);
  useEffect(() => { races.current = { lit, second }; again.current?.(); }, [lit, second]);
  return <canvas key={core.career.name + core.total} ref={canvas} aria-hidden className={className} />;
}
