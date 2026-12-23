"use client";

import { useEffect, useRef } from "react";
import type { Core } from "@/lib/core/model";

/**
 * A career as a small Core, without names and without anything to press: the reactor with some of its races lit. Drawn by the same
 * code from the same graph. Without WebGL 2 nothing is shown, and nothing is lost: what it says stands beside it as text.
 */
export function MiniCore({ core, lit }: { core: Core; /** Races whose records shine. Null: all of them. */ lit: ReadonlySet<number> | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const races = useRef(lit);
  const again = useRef<(() => void) | null>(null);
  useEffect(() => {
    let gone = false;
    let off = () => {};
    (async () => {
      const [{ layoutCore }, { createRenderer }, { paint }] = await Promise.all([import("@/lib/core/layout"), import("./gl"), import("./marks")]);
      const c = canvas.current;
      if (gone || !c) return;
      const layout = layoutCore(core);
      const light = document.documentElement.dataset.look === "light";
      const bg = getComputedStyle(c).getPropertyValue("--color-panel").trim();
      const hex = /^#([0-9a-f]{6})$/i.exec(bg)?.[1];
      const r = createRenderer(c, layout, "reactor", { light, bg: hex ? [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number] : light ? [1, 1, 1] : [0, 0, 0] }, { frame: () => {} });
      if (!r) return;
      const p = paint(core, layout, "family", light);
      r.paint(p.color, p.size, p.thread);
      // At this size the glow of the large picture would run together into one light.
      r.tune({ glow: 0.16, size: 0.5, lines: 0.7, turn: 1, scan: 0 });
      const still = matchMedia("(prefers-reduced-motion: reduce)");
      const pace = () => r.motion(!still.matches && document.documentElement.dataset.motion !== "off");
      const shine = () => {
        const on = races.current;
        const state = new Float32Array(layout.count).fill(on ? 0.1 : 0.7);
        if (on) {
          core.sets.forEach((s, si) => {
            const k = s.links.indexOf("race");
            if (k >= 0) s.rows.forEach((row, i) => { if (on.has(row[k] as number)) state[layout.first[si] + i] = 1; });
          });
          for (const i of on) state[i] = 1.2;
        }
        r.light(state, Float32Array.from(layout.threads.driver, (d) => (d < 0 ? 0.6 : 0.2)));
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
  useEffect(() => { races.current = lit; again.current?.(); }, [lit]);
  return <canvas key={core.career.name + core.total} ref={canvas} aria-hidden className="versus-core" />;
}
