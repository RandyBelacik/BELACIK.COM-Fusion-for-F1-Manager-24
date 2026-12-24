"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Renderer } from "@/components/core/gl";
import { Live } from "@/components/core/live";
import { session } from "@/components/core/load";
import { bloom, grain, type Ink, type Pen } from "@/components/stage/light";
import { inkNow } from "@/components/stage/canvas";
import { nameReactor, paintReactor, type ReactorRing } from "@/components/stage/reactor-light";
import { STAGES, stageStatus, type RunState } from "@/ingestion/browser/stages";
import { noise } from "@/lib/core/layout";
import type { Core } from "@/lib/core/model";
import type { CoreGraph } from "@/lib/core/types";

/** What the worker has said so far: the tables of the save with their rows, and the names of those it has read. */
export type Reading = { tables: [name: string, rows: number][]; read: string[] };

/** At most this many tables light up in a second. A fast computer reads them quicker than the eye can follow; the picture then lags behind the work, never ahead of it. */
const PACE = 140;
/** Seconds the career takes to grow. */
const GROWTH = 14;
const DOTS = 7000;
const nice = (n: number) => { const p = 10 ** Math.floor(Math.log10(Math.max(1, n))); return Math.ceil(n / p) * p; };
const still = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
const nothing = () => {};

type Place = { x: number; y: number; z: number };
type Cloud = { of: Reading["tables"]; per: number; dots: (Place & { table: number })[]; first: Map<string, number>; rows: number };
/** Every table takes a stretch of one sphere, as long as its rows. A dot stands for `per` rows, so the picture is a count and not an ornament. */
function cloud(tables: Reading["tables"]): Cloud {
  const rows = tables.reduce((a, t) => a + t[1], 0);
  const per = nice(rows / DOTS);
  const list = tables.flatMap(([, n], table) => Array.from({ length: Math.ceil(n / per) }, () => table));
  const dots = list.map((table, i) => {
    const y = 1 - (2 * (i + 0.5)) / list.length;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.399963;
    const h = 1 + 0.05 * (noise(i) - 0.5);
    return { x: Math.cos(a) * r * h, y: y * h, z: Math.sin(a) * r * h, table };
  });
  return { of: tables, per, rows, dots, first: new Map(tables.map((t, i) => [t[0], i])) };
}

/** Seconds a ring takes to light up. */
const WARM = 0.5;

/**
 * The save becoming the Core, in a reactor of seven rings: one for each step of the import, lit only when the step has run. While
 * the worker reads, each table inside lights up when the worker says that it has read it. When
 * all is stored the graph built from the result grows by date. Nothing is shown ahead of the work, and there are no percentages.
 */
export function ImportCore({ run, reading, graph, ready, stored }: { run: RunState | null; reading: RefObject<Reading>; graph: CoreGraph | null; ready: boolean; stored: boolean }) {
  const flat = useRef<HTMLCanvasElement>(null);
  const deep = useRef<HTMLCanvasElement>(null);
  /** How far the picture of the tables has come. It outlives the effect below, which starts anew when the run moves on. */
  const work = useRef<{ made: Cloud | null; told: number; since: number; lit: Float64Array }>({ made: null, told: -1, since: 0, lit: new Float64Array(0) });
  const [said, setSaid] = useState<{ table: string; done: number; all: number; per: number; rows: number } | null>(null);
  const [grown, setGrown] = useState<{ core: Core; day: number; records: number; done: boolean } | null>(null);
  /** Everything is lit and stored; the career may take the place of the file. */
  const [seen, setSeen] = useState(false);
  const core = seen ? graph : null;
  const busy = run != null && !run.end;

  // While reading: a plain canvas, because the drawing code of the Core is loaded only when there is a career to draw.
  const warm = useRef<{ heat: number[]; pilot: number; began: number; last: number; full: number }>({ heat: STAGES.map(() => 0), pilot: 0, began: 0, last: 0, full: 0 });
  useEffect(() => {
    if (core) return;
    const c = flat.current!;
    const ctx = c.getContext("2d", { alpha: false })!;
    let raf = 0;
    let ink: Ink = inkNow(c);
    const looks = new MutationObserver(() => { ink = inkNow(c); raf ||= requestAnimationFrame(draw); });
    looks.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look", "data-accent", "data-motion"] });
    const size = new ResizeObserver(() => { raf ||= requestAnimationFrame(draw); });
    const w = work.current;
    const m = warm.current;
    function draw(at: number) {
      raf = 0;
      const quiet = still();
      const again = () => { if (!quiet || busy || graph) raf = requestAnimationFrame(draw); };
      const b = c.getBoundingClientRect();
      m.began ||= at;
      const { tables, read } = reading.current;
      if (w.made?.of !== tables && (w.made || tables.length)) {
        Object.assign(w, { made: tables.length ? cloud(tables) : null, told: -1, since: at, lit: new Float64Array(tables.length) });
        setSaid(null);
      }
      const { made, lit } = w;
      let all = true;
      if (made) {
        const upTo = quiet ? read.length : Math.min(read.length, Math.floor(((at - w.since) / 1000) * PACE));
        for (const name of read.slice(Math.max(0, w.told), upTo)) lit[made.first.get(name) ?? 0] ||= at;
        if (upTo !== w.told) {
          w.told = upTo;
          setSaid({ table: read[upTo - 1] ?? "", done: upTo, all: tables.length, per: made.per, rows: made.rows });
        }
        all = upTo >= read.length;
      }
      // Out of sight, or between two frames while it only waits: nothing to paint.
      if (!b.width || b.bottom < 0 || (!quiet && !busy && m.last && at - m.last < 30)) return again();
      const dt = quiet ? 9 : Math.min(0.1, (at - m.last) / 1000);
      m.last = at;
      const k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2_600_000 / (b.width * b.height)));
      const [cw, ch] = [Math.round(b.width * k), Math.round(b.height * k)];
      if (c.width !== cw || c.height !== ch) [c.width, c.height] = [cw, ch];
      const rings = STAGES.map((s, i): ReactorRing => {
        const status = stageStatus(run, s.id);
        const to = status === "done" ? 1 : status === "failed" ? 0.9 : status === "cancelled" ? 0.4 : 0;
        m.heat[i] += Math.max(-dt / WARM, Math.min(dt / WARM, to - m.heat[i]));
        const on = status === "running";
        return { heat: m.heat[i], on, share: on && run?.total ? (run.done ?? 0) / run.total : null, ...(status === "failed" || status === "cancelled" ? { end: status } : {}) };
      });
      // Every ring is lit and every table was seen: the career comes out of it.
      if (!graph || run?.end !== "finished" || m.heat.some((h) => h < 1)) m.full = 0;
      else if (all && at - (m.full ||= at) >= (quiet ? 0 : 700)) setSeen(true);
      const wants = ready || busy ? 1 : 0;
      m.pilot += Math.max(-dt * 3, Math.min(dt * 3, wants - m.pilot));
      const pen: Pen = { c: ctx, w: b.width, h: b.height, grow: quiet ? 1 : Math.min(1, (at - m.began) / 1600), t: quiet ? 2 : (at - m.began) / 1000, at: -1, look: [0, 0], ink, narrow: b.width < 720 };
      const reactor = { rings, pilot: m.pilot, dots: made?.dots ?? [], read: (table: number) => (lit[table] ? (at - lit[table] < 500 ? 1 - (at - lit[table]) / 500 : -1) : 0) };
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.fillStyle = ink.bg;
      ctx.fillRect(0, 0, b.width, b.height);
      paintReactor(pen, reactor);
      if (!ink.paper) { bloom(c, ctx, 0.55 - 0.02 * m.heat.reduce((a, h) => a + h, 0)); grain(ctx); }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      nameReactor(pen, reactor);
      c.dataset.on = "";
      again();
    }
    size.observe(c);
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); looks.disconnect(); size.disconnect(); };
  }, [core, graph, reading, ready, busy, run]);
  // Another file, or the same once more: the picture starts from the empty place.
  const [shown, setShown] = useState(graph);
  if (shown !== graph) {
    setShown(graph);
    setSeen(false);
  }

  // Then: the Core itself, built from what was read.
  useEffect(() => {
    if (!core) return;
    let off = nothing;
    let gone = false;
    (async () => {
      const [{ createCore }, { layoutCore }, { createRenderer }, { paint }] = await Promise.all([import("@/lib/core/model"), import("@/lib/core/layout"), import("@/components/core/gl"), import("@/components/core/marks")]);
      await new Promise((r) => setTimeout(r, 30));
      if (gone || !deep.current) return;
      const made = createCore(core);
      const layout = layoutCore(made);
      // Records with a date come in on it, the others spread over the whole growth, as in the picture.
      const dates = Float32Array.from(layout.time.subarray(layout.nodeCount)).sort();
      const undated = dates.findIndex((t) => t >= 0);
      const count = (share: number) => {
        let [a, z] = [Math.max(0, undated), dates.length];
        while (a < z) { const m = (a + z) >> 1; if (dates[m] <= share) a = m + 1; else z = m; }
        return Math.round(a - Math.max(0, undated) + Math.max(0, undated) * share);
      };
      const light = document.documentElement.dataset.look === "light";
      let last = -1;
      const tell = (share: number, done: boolean) => {
        const day = Math.floor(made.span[0] + Math.min(1, share) * (made.span[1] - made.span[0]));
        if (day === last && !done) return;
        last = day;
        setGrown({ core: made, day, records: done ? made.total : count(share), done });
      };
      // On a wide page the words stand on the left and the table on the right of it.
      const stand = (): [number, number, number] => (innerWidth < 720 ? [0, 0.02, 1] : [0.1, 0.16, 0.8]);
      let ended = false;
      let r: Renderer = null;
      try {
        r = createRenderer(deep.current, layout, "reactor", light ? { light: true, bg: [0.953, 0.945, 0.933] } : { light: false, bg: [0.022, 0.016, 0.03] }, {
          frame: () => {
            if (!r || ended) return;
            ended = !r.morphing();
            tell(r.grown(), ended);
          },
        });
      } catch {
        // Without WebGL 2 the words stand alone.
      }
      if (!r) return tell(1, true);
      const p = paint(made, layout, "family", light);
      r.paint(p.color, p.size, p.thread);
      r.light(new Float32Array(layout.count).fill(1), Float32Array.from(layout.threads.driver, (d) => (d < 0 ? 1 : 0.3)));
      r.motion(!still());
      r.shift(...stand());
      r.grow(GROWTH, 1, true);
      session.grown = true;
      off = r.destroy;
    })().catch(nothing);
    return () => {
      gone = true;
      off();
      setGrown(null);
    };
  }, [core]);

  return (
    <>
      <canvas ref={flat} className="stage-art" aria-hidden />
      {/* The Core is laid over the reactor when it has something to show. */}
      {core && <canvas ref={deep} className="stage-art" data-on={grown ? "" : undefined} aria-hidden />}
      {!core && (busy || graph) && said && (
        <p className="fire-says">
          <b>{said.done ? said.table : "Tables found"}</b>
          <span>{said.done} of {said.all} tables read, {said.rows.toLocaleString("en-GB")} rows</span>
          <span className="text-fg-3">{said.per === 1 ? "One dot is one row." : `One dot stands for ${said.per.toLocaleString("en-GB")} rows of a table.`}</span>
        </p>
      )}
      {grown && (
        <div className="fire-says is-live">
          <Live core={grown.core} at={grown.day} light={document.documentElement.dataset.look === "light"} brief />
        </div>
      )}
      {grown && (
        <p className="fire-end">
          <span className="core-figure">{grown.records.toLocaleString("en-GB")}</span>
          <span>{grown.done ? "records in the Core of this save" : `of ${grown.core.total.toLocaleString("en-GB")} records, by their date`}</span>
          {stored && <Link href="/core" className="import-enter">Enter the Core <ArrowRight aria-hidden className="size-4" /></Link>}
        </p>
      )}
    </>
  );
}
