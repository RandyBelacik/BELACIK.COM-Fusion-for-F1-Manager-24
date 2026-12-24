"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import type { Renderer } from "@/components/core/gl";
import { FIELD_LINES, FORMATIONS, LINE_LIGHT, type FormationId, type Layout } from "@/lib/core/layout";
import type { CoreGraph } from "@/lib/core/types";

const SHAPES = FORMATIONS.filter((f) => !["archive", "wall", "space"].includes(f.id));

/** The field lines are the skin of the reactor; in the other shapes the lines of the drivers take over. */
const light = (r: NonNullable<Renderer>, l: Layout, f: FormationId) =>
  r.light(new Float32Array(l.count).fill(1), Float32Array.from(l.threads.driver, (d) => (d < 0 ? (FIELD_LINES.has(f) ? (LINE_LIGHT[f]?.[0] ?? 1) : 0) : (LINE_LIGHT[f]?.[1] ?? 1))));

/**
 * The opening of the site: the Core itself, running on the fictional demo career. The drawing code and the career are
 * loaded after the page stands; without WebGL 2 the words stand alone.
 */
export function HeroCore({ children }: { children: ReactNode }) {
  const [form, setForm] = useState<FormationId>("reactor");
  const [ready, setReady] = useState(false);
  const [turning, setTurning] = useState(true);
  /** Counts restored graphics contexts: a browser takes them from tabs in the background. */
  const [life, setLife] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const marks = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<Renderer>(null);
  const placed = useRef<Layout>(null);
  const shown = useRef<FormationId>("reactor");

  useEffect(() => {
    const c = canvas.current!;
    const m = marks.current!;
    let off = () => {};
    let gone = false;
    (async () => {
      const [{ createCore, ofKind }, { layoutCore }, { createRenderer }, { drawMarks, guides, paint, UNMARKED }, graph] = await Promise.all([
        import("@/lib/core/model"),
        import("@/lib/core/layout"),
        import("@/components/core/gl"),
        import("@/components/core/marks"),
        fetch("/demo/core.json").then((r) => r.json() as Promise<CoreGraph>),
      ]);
      if (gone) return;
      const core = createCore(graph);
      const layout = layoutCore(core);
      const shapes = guides(core, layout);
      const css = getComputedStyle(c);
      const v = (k: string) => css.getPropertyValue(k).trim();
      const ink = { fg: v("--color-fg"), mute: v("--color-fg-3"), line: v("--color-line-strong"), plate: v("--color-accent"), plateInk: v("--color-plate-ink"), box: v("--color-bg") };
      const font = v("--font-code") || "monospace";
      const marked = { ...UNMARKED, labels: ofKind(core, "team") };
      const words = { tag: (i: number): [string] => [core.nodes[i].n], beside: (): [string, string] => ["", ""], lines: () => [] };
      const ctx = m.getContext("2d")!;
      const r = createRenderer(c, layout, shown.current, { light: false, bg: [0.027, 0.024, 0.039] }, {
        fly: true,
        frame: () => {
          const { width, height } = r!.size();
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          if (m.width !== Math.round(width * dpr) || m.height !== Math.round(height * dpr)) {
            m.width = Math.round(width * dpr);
            m.height = Math.round(height * dpr);
          }
          drawMarks(ctx, r!, core, layout, shapes[shown.current], marked, ink, words, font);
        },
      });
      if (!r) return;
      renderer.current = r;
      const p = paint(core, layout, "team", false);
      r.paint(p.color, p.size, p.thread);
      const still = matchMedia("(prefers-reduced-motion: reduce)");
      const pace = () => r.motion(!still.matches && document.documentElement.dataset.motion !== "off");
      pace();
      const fit = () => {
        const b = c.getBoundingClientRect();
        const wide = b.width >= 1024;
        r.shift(wide ? 0.44 : 0, wide ? 0.02 : -0.46);
        marked.covered = [...c.parentElement!.querySelectorAll("[data-cover]")].map((e) => {
          const q = e.getBoundingClientRect();
          return [q.left - b.left, q.top - b.top, q.width, q.height];
        });
        r.wake();
      };
      fit();
      // Dragging sideways turns it; the page keeps the wheel and the vertical swipe.
      let x: number | null = null;
      const down = (e: PointerEvent) => {
        x = e.clientX;
        c.setPointerCapture(e.pointerId);
      };
      const move = (e: PointerEvent) => {
        if (x == null) return;
        r.camera.yaw += (e.clientX - x) * 0.005;
        x = e.clientX;
        r.wake();
      };
      const up = () => (x = null);
      // Off the screen it does not have to be drawn.
      const seen = new IntersectionObserver(([e]) => (e.isIntersecting ? pace() : r.motion(false)));
      seen.observe(c);
      const restored = () => setLife((n) => n + 1);
      c.addEventListener("webglcontextrestored", restored);
      window.addEventListener("hero:fit", fit);
      c.addEventListener("pointerdown", down);
      c.addEventListener("pointermove", move);
      c.addEventListener("pointerup", up);
      c.addEventListener("pointercancel", up);
      still.addEventListener("change", pace);
      window.addEventListener("resize", fit);
      off = () => {
        seen.disconnect();
        c.removeEventListener("webglcontextrestored", restored);
        window.removeEventListener("hero:fit", fit);
        c.removeEventListener("pointerdown", down);
        c.removeEventListener("pointermove", move);
        c.removeEventListener("pointerup", up);
        c.removeEventListener("pointercancel", up);
        still.removeEventListener("change", pace);
        window.removeEventListener("resize", fit);
        r.destroy();
      };
      light(r, layout, shown.current);
      placed.current = layout;
      setReady(true);
    })().catch(() => {});
    return () => {
      gone = true;
      off();
      renderer.current = null;
    };
  }, [life]);
  // The row of buttons came with the picture; labels keep off it too.
  useEffect(() => void (ready && window.dispatchEvent(new Event("hero:fit"))), [ready, life]);
  useEffect(() => renderer.current?.calm(!turning), [turning, ready, life]);

  const choose = (f: FormationId) => {
    setForm(f);
    shown.current = f;
    const r = renderer.current;
    const l = placed.current;
    if (!r || !l) return;
    r.formation(f);
    light(r, l, f);
  };

  return (
    <div className="hero-core">
      <canvas ref={canvas} data-ready={ready} className="hero-canvas" aria-hidden />
      <canvas ref={marks} data-ready={ready} className="hero-canvas pointer-events-none" aria-hidden />
      <div className="pointer-events-none relative mx-auto flex min-h-[inherit] max-w-[1320px] flex-col px-4 py-8 md:px-6 lg:justify-center">
        <div data-cover className="pointer-events-auto max-w-[34rem]">{children}</div>
        {ready && (
          <div data-cover className="hero-shapes pointer-events-auto">
            <div className="flex items-stretch gap-px">
              <button type="button" className="core-play" aria-label={turning ? "Hold the picture still" : "Let the picture move"} title={turning ? "Hold still" : "Let it move"} onClick={() => setTurning(!turning)}>{turning ? <Pause aria-hidden className="size-3.5" /> : <Play aria-hidden className="size-3.5" />}</button>
            <div role="group" aria-label="Shape of the Core" className="core-forms">
              {SHAPES.map((x) => (
                <button key={x.id} type="button" aria-pressed={x.id === form} onClick={() => choose(x.id)}>{x.label}</button>
              ))}
            </div>
            </div>
            <p className="mt-2 text-xs leading-4 text-fg-3">{SHAPES.find((x) => x.id === form)!.reads} Running on the demo career, fictional data.</p>
          </div>
        )}
      </div>
    </div>
  );
}
