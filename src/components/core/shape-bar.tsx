"use client";

import { ChevronLeft, ChevronRight, LayoutGrid } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { FORMATIONS, type FormationId, type Layout } from "@/lib/core/layout";
import type { Core } from "@/lib/core/model";
import { paint, type ColorBy } from "./marks";
import { draw, HIGH, WIDE } from "./shape-gallery";
import { Sign } from "./shape-signs";

/** The shape under the pointer, drawn from the career that is open, before it is chosen. */
function Preview({ id, core, layout, by, light, x }: { id: FormationId; core: Core; layout: Layout; by: ColorBy; light: boolean; x: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const colour = useMemo(() => paint(core, layout, by, light), [core, layout, by, light]);
  const f = FORMATIONS.find((s) => s.id === id)!;
  useEffect(() => {
    const raf = requestAnimationFrame(() => { if (canvas.current) draw(canvas.current, layout, id, colour, light); });
    return () => cancelAnimationFrame(raf);
  }, [id, layout, colour, light]);
  return (
    <div className="shape-preview" aria-hidden style={{ left: x }}>
      <canvas ref={canvas} style={{ aspectRatio: `${WIDE} / ${HIGH}` }} />
      <b>{f.label}</b>
      <span>{f.reads}</span>
    </div>
  );
}

/** The shapes in a row: a sign for each, the chosen one in the middle with its name. A pointer that rests on one sees it before choosing. */
export function ShapeBar({ core, layout, form, by, light, choose, all }: { core: Core; layout: Layout; form: FormationId; by: ColorBy; light: boolean; choose: (id: FormationId) => void; all: () => void }) {
  const row = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<{ id: FormationId; x: number } | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(wait.current), []);
  // The chosen one is moved into the middle of the row; the name beside its sign makes it wider, so once more when that has grown.
  const first = useRef(true);
  useEffect(() => {
    const centre = () => {
      const [r, on] = [row.current, row.current?.querySelector<HTMLElement>("[aria-pressed=true]")];
      if (r && on) r.scrollTo({ left: on.offsetLeft - (r.clientWidth - on.offsetWidth) / 2, behavior: first.current || matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off" ? "auto" : "smooth" });
      first.current = false;
    };
    centre();
    const later = setTimeout(centre, 360);
    const watch = new ResizeObserver(centre);
    if (row.current) watch.observe(row.current);
    return () => { clearTimeout(later); watch.disconnect(); };
  }, [form]);
  const at = FORMATIONS.findIndex((x) => x.id === form);
  const step = (by: number) => choose(FORMATIONS[(at + by + FORMATIONS.length) % FORMATIONS.length].id);
  const rest = (id: FormationId, el: HTMLElement) => {
    clearTimeout(wait.current);
    // Moving along the row changes the picture at once; the first one waits for a pointer that stays.
    wait.current = setTimeout(() => {
      const [a, b] = [el.getBoundingClientRect(), el.closest(".core-formbar")!.getBoundingClientRect()];
      setOver({ id, x: Math.min(b.width - 124, Math.max(124, a.left + a.width / 2 - b.left)) });
    }, over ? 60 : 320);
  };
  const leave = () => { clearTimeout(wait.current); setOver(null); };
  return (
    <div className="core-formbar" onPointerLeave={leave}>
      <button type="button" className="form-step" onClick={() => step(-1)} aria-label="Shape before" title="Shape before (,)"><ChevronLeft aria-hidden className="size-4" /></button>
      <div ref={row} role="group" aria-label="Formation" className="core-forms" onScroll={() => over && leave()}>
        {FORMATIONS.map((x, i) => (
          <button key={x.id} type="button" aria-pressed={x.id === form} aria-label={x.label} aria-keyshortcuts={i < 10 ? String((i + 1) % 10) : undefined}
            onClick={() => { leave(); choose(x.id); }} onPointerEnter={(e) => { if (e.pointerType === "mouse") rest(x.id, e.currentTarget); }}>
            <Sign id={x.id} />
            <span>{x.label}</span>
          </button>
        ))}
      </div>
      <button type="button" className="form-step" onClick={() => step(1)} aria-label="Next shape" title="Next shape (.)"><ChevronRight aria-hidden className="size-4" /></button>
      <button type="button" className="form-all" onClick={all} title="All shapes side by side (V)" aria-label="All shapes side by side"><LayoutGrid aria-hidden className="size-3.5" /><span className="num">{at + 1}/{FORMATIONS.length}</span></button>
      {over && over.id !== form && <Preview {...over} core={core} layout={layout} by={by} light={light} />}
    </div>
  );
}
