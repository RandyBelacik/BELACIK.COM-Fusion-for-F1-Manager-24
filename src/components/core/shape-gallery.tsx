"use client";

import { X } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { FIELD_LINES, FORMATIONS, LINE_LIGHT, type FormationId, type Layout } from "@/lib/core/layout";
import type { Core } from "@/lib/core/model";
import { HOME } from "./gl";
import { paint, type ColorBy } from "./marks";

export const [WIDE, HIGH] = [232, 148];

/** A shape as a small drawing of the career that is open: some of its points and lines, seen from where the Core shows it. */
export function draw(canvas: HTMLCanvasElement, layout: Layout, id: FormationId, colour: { color: Float32Array; thread: Float32Array }, light: boolean) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = WIDE * dpr;
  canvas.height = HIGH * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = light ? "source-over" : "lighter";
  const cam = HOME[id];
  const [cy, sy, cp, sp] = [Math.cos(cam.yaw), Math.sin(cam.yaw), Math.cos(cam.pitch), Math.sin(cam.pitch)];
  const put = (p: Float32Array, i: number): [number, number, number] => {
    const [x, y, z] = [p[i * 3] - cam.target[0], p[i * 3 + 1] - cam.target[1], p[i * 3 + 2] - cam.target[2]];
    const deep = cam.dist * 0.86 - (cp * sy * x - sp * y + cp * cy * z);
    const f = (HIGH / 2 / Math.tan(0.36)) / Math.max(0.3, deep);
    return [WIDE / 2 + (cy * x - sy * z) * f, HIGH / 2 - (sp * sy * x + cp * y + sp * cy * z) * f, deep];
  };
  const hue = (a: Float32Array, i: number) => `rgb(${[0, 1, 2].map((k) => Math.round(Math.min(1, a[i * 3 + k]) * 255)).join(" ")})`;
  const t = layout.threads;
  const [field, driver] = LINE_LIGHT[id] ?? [1, 1];
  const every = Math.max(1, Math.round(t.count / 2 / 5200));
  ctx.lineWidth = 0.7;
  // Whole runs of lines, not single pieces of all of them, so that a line stays a line.
  for (let k = 0; k * 2 < t.count; k++) {
    const i = k * 2;
    if (id === "archive" || Math.floor(k / 48) % every || (t.driver[i] < 0 && !FIELD_LINES.has(id))) continue;
    const [a, b] = [put(t.positions[id], i), put(t.positions[id], i + 1)];
    ctx.globalAlpha = (light ? 0.5 : 0.42) * Math.min(1, t.driver[i] < 0 ? field * 0.6 : driver);
    ctx.strokeStyle = hue(colour.thread, i);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }
  const step = Math.max(1, Math.floor(layout.count / 3600));
  for (let i = 0; i < layout.count; i += step) {
    const f = layout.family[i];
    if (f === 5 || (f === 4) !== (id === "archive")) continue;
    const [x, y] = put(layout.positions[id], i);
    ctx.globalAlpha = 0.25 + 0.7 * layout.heat[i];
    ctx.fillStyle = hue(colour.color, i);
    const r = 0.7 + 0.7 * layout.heat[i];
    ctx.fillRect(x - r / 2, y - r / 2, r, r);
  }
}

/** All shapes side by side, each drawn from the open career, with the words that say how it is read. */
export function ShapeGallery({ core, layout, form, by, light, pick, play, ambient, close }: { core: Core; layout: Layout; form: FormationId; by: ColorBy; light: boolean; pick: (id: FormationId) => void; /** All of them one after the other, as a show. */ play: () => void; ambient: () => void; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const cells = useRef(new Map<string, HTMLCanvasElement>());
  const colour = useMemo(() => paint(core, layout, by, light), [core, layout, by, light]);
  useEffect(() => {
    const d = box.current;
    if (d && !d.open) d.showModal();
    d?.querySelector<HTMLElement>("li [aria-pressed=true]")?.focus();
  }, []);
  useEffect(() => {
    // One drawing per frame, so that the window opens at once.
    let [raf, i] = [0, 0];
    const next = () => {
      const f = FORMATIONS[i++];
      if (!f) return;
      const c = cells.current.get(f.id);
      if (c) draw(c, layout, f.id, colour, light);
      raf = requestAnimationFrame(next);
    };
    raf = requestAnimationFrame(next);
    return () => cancelAnimationFrame(raf);
  }, [layout, colour, light]);
  return (
    <dialog ref={box} className="shape-gallery" aria-label="Shapes of the Core" onClose={close} onClick={(e) => { if (e.target === box.current) box.current?.close(); }}>
      <header>
        <h2>Shapes</h2>
        <p>The same records, each time asked something else. Keys 1 to 0, comma and full stop for the one before and after.</p>
        <button type="button" className="core-ask" onClick={play}>Play them all</button>
        <button type="button" className="core-ask" title="One shape after the other without an end, each in a light of its own" onClick={ambient}>Leave them running</button>
        <button type="button" onClick={() => box.current?.close()} aria-label="Close"><X aria-hidden className="size-4" /></button>
      </header>
      <ul>
        {FORMATIONS.map((x, i) => (
          <li key={x.id}>
            <button type="button" aria-pressed={x.id === form} onClick={() => { pick(x.id); box.current?.close(); }}>
              <canvas ref={(c) => { if (c) cells.current.set(x.id, c); }} aria-hidden style={{ aspectRatio: `${WIDE} / ${HIGH}` }} />
              <b>{x.label}{i < 10 && <kbd>{(i + 1) % 10}</kbd>}</b>
              <span>{x.reads}</span>
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
