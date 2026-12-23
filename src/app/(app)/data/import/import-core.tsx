"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Renderer } from "@/components/core/gl";
import { Live } from "@/components/core/live";
import { session } from "@/components/core/load";
import type { RunState } from "@/ingestion/browser/stages";
import { noise } from "@/lib/core/layout";
import type { Core } from "@/lib/core/model";
import type { CoreGraph } from "@/lib/core/types";

/** What the worker has said so far: the tables of the save with their rows, and the names of those it has read. */
export type Reading = { tables: [name: string, rows: number][]; read: string[] };

/** At most this many tables light up in a second. A fast computer reads them quicker than the eye can follow; the picture then lags behind the work, never ahead of it. */
const PACE = 140;
/** Seconds the career takes to grow. It grows from what was read; the server stores meanwhile. */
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

/**
 * The save becoming the Core. While the worker reads, each table lights up when the worker says that it has read it. Then
 * the graph is built from the result and grows by date. Nothing is shown ahead of the work, and there are no percentages.
 */
export function ImportCore({ run, reading, graph, ready, stored }: { run: RunState | null; reading: RefObject<Reading>; graph: CoreGraph | null; ready: boolean; stored: boolean }) {
  const flat = useRef<HTMLCanvasElement>(null);
  const deep = useRef<HTMLCanvasElement>(null);
  /** How far the picture of the tables has come. It outlives the effect below, which starts anew when the run moves on. */
  const work = useRef<{ made: Cloud | null; told: number; since: number; lit: Float64Array }>({ made: null, told: -1, since: 0, lit: new Float64Array(0) });
  const [said, setSaid] = useState<{ table: string; done: number; all: number; per: number; rows: number } | null>(null);
  const [grown, setGrown] = useState<{ core: Core; day: number; records: number; done: boolean } | null>(null);
  /** The tables are all lit; the career may take the place of the file. */
  const [seen, setSeen] = useState(false);
  const core = seen ? graph : null;
  const busy = run != null && !run.end;
  const over = run?.end === "failed" || run?.end === "cancelled";

  // While reading: a plain canvas, because the drawing code of the Core is loaded only when there is a career to draw.
  useEffect(() => {
    if (core) return;
    const c = flat.current!;
    const ctx = c.getContext("2d")!;
    let raf = 0;
    const w = work.current;
    const quiet = still();
    const draw = (at: number) => {
      raf = 0;
      const b = c.getBoundingClientRect();
      const dpr = Math.min(2, devicePixelRatio || 1);
      if (c.width !== Math.round(b.width * dpr) || c.height !== Math.round(b.height * dpr)) [c.width, c.height] = [Math.round(b.width * dpr), Math.round(b.height * dpr)];
      const css = getComputedStyle(c);
      const [accent, fg, line] = ["--color-accent", "--color-fg", "--color-line-strong"].map((k) => css.getPropertyValue(k).trim());
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, b.width, b.height);
      const [cx, cy, R] = [b.width / 2, b.height / 2, Math.min(b.width, b.height) * 0.4];
      const { tables, read } = reading.current;
      if (w.made?.of !== tables && (w.made || tables.length)) {
        Object.assign(w, { made: tables.length ? cloud(tables) : null, told: -1, since: at, lit: new Float64Array(tables.length) });
        setSaid(null);
      }
      const { made, lit } = w;
      if (made) {
        const upTo = quiet ? read.length : Math.min(read.length, Math.floor(((at - w.since) / 1000) * PACE));
        for (const name of read.slice(Math.max(0, w.told), upTo)) lit[made.first.get(name) ?? 0] ||= at;
        if (upTo !== w.told) {
          w.told = upTo;
          setSaid({ table: read[upTo - 1] ?? "", done: upTo, all: tables.length, per: made.per, rows: made.rows });
        }
        if (graph && upTo >= read.length) setSeen(true);
      } else if (graph) setSeen(true);
      ctx.strokeStyle = ready || busy ? accent : line;
      ctx.lineWidth = 1;
      const turn = quiet ? 0.4 : at * 0.00018;
      if (!made) {
        // Nothing read yet: only the empty place, three rings around a point.
        for (const k of [0, 1, 2]) {
          ctx.beginPath();
          ctx.ellipse(cx, cy, R, R * Math.abs(Math.cos(turn * (busy ? 9 : 1) + (k * Math.PI) / 3)), (k * Math.PI) / 3, 0, Math.PI * 2);
          ctx.globalAlpha = ready || busy ? 0.75 : 0.9;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = ready || busy ? accent : line;
        ctx.fillRect(cx - 2.5, cy - 2.5, 5, 5);
      } else {
        const [s, k] = [Math.sin(turn), Math.cos(turn)];
        for (const d of made.dots) {
          const [x, z] = [d.x * k + d.z * s, d.z * k - d.x * s];
          const y = d.y * 0.94 - z * 0.34;
          const near = (z + 1.1) / 2.2;
          const age = lit[d.table] ? at - lit[d.table] : -1;
          const fresh = age >= 0 ? Math.max(0, 1 - age / 500) : 0;
          ctx.fillStyle = age < 0 ? line : fresh > 0.4 ? fg : accent;
          ctx.globalAlpha = (age < 0 ? 0.5 : 0.9) * (0.25 + 0.75 * near);
          const size = (age < 0 ? 1.1 : 1.6 + fresh * 2.4) * (0.7 + 0.6 * near);
          // A table that has just been read is still falling into place.
          const out = 1 + fresh * 0.22;
          ctx.fillRect(cx + x * R * out - size / 2, cy - y * R * out - size / 2, size, size);
        }
        ctx.globalAlpha = 1;
      }
      if (!quiet || busy || graph) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [core, graph, reading, ready, busy]);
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
      r.shift(0, 0.02);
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
    <div className="import-core" data-over={over || undefined}>
      {core ? <canvas key="deep" ref={deep} aria-hidden /> : <canvas key="flat" ref={flat} aria-hidden />}
      {!core && (busy || graph) && said && (
        <p className="import-says">
          <b>{said.done ? said.table : "Tables found"}</b>
          <span>{said.done} of {said.all} tables read, {said.rows.toLocaleString("en-GB")} rows</span>
          <span className="text-fg-3">{said.per === 1 ? "One dot is one row." : `One dot stands for ${said.per.toLocaleString("en-GB")} rows of a table.`}</span>
        </p>
      )}
      {grown && (
        <div className="import-says is-live">
          <Live core={grown.core} at={grown.day} light={document.documentElement.dataset.look === "light"} brief />
        </div>
      )}
      {grown && (
        <p className="import-end">
          <span className="core-figure">{grown.records.toLocaleString("en-GB")}</span>
          <span>{grown.done ? "records in the Core of this save" : `of ${grown.core.total.toLocaleString("en-GB")} records, by their date`}</span>
          {stored && <Link href="/core" className="import-enter">Enter the Core <ArrowRight aria-hidden className="size-4" /></Link>}
        </p>
      )}
    </div>
  );
}
