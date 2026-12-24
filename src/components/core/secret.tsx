"use client";

import { useEffect, useRef, useState } from "react";
import { teamColor } from "@/lib/color";
import type { Found } from "@/lib/core/secrets";
import { useStored } from "@/lib/use-stored";

const still = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Pictures of signs one after the other; without motion only the last. */
export function Play({ list, ms }: { list: string[]; ms: number }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setAt((i) => (still() ? list.length - 1 : i + 1)), still() ? 0 : ms);
    if (at >= list.length - 1) clearTimeout(t);
    return () => clearTimeout(t);
  }, [at, list.length, ms]);
  return <pre className="core-play" aria-live="off">{list[Math.min(at, list.length - 1)]}</pre>;
}

/** Words in the colours of their cars, lit one after the other. */
export function Art({ rows }: { rows: NonNullable<Found["art"]> }) {
  return <div className="core-art">{rows.map((r, i) => <p key={i}>{r.map((w, k) => <span key={k} style={w.c ? { color: teamColor(w.c), animationDelay: `${((i * 7 + k * 5) % 11) * 0.23}s` } : undefined} data-lit={w.c ? "" : undefined}>{w.t}</span>)}</p>)}</div>;
}

const readBest = (raw: unknown, fallback: number) => (typeof raw === "number" && raw > 0 && raw < 5000 ? raw : fallback);
const LAMP = 700;

/** Five lamps come on, go out after a while nobody knows, and the time to the press is measured. */
export function LampTest() {
  const [lit, setLit] = useState(0);
  const [state, setState] = useState<"ready" | "on" | "go" | "early" | "done">("ready");
  const [ms, setMs] = useState(0);
  const [best, setBest] = useStored("core:reaction", 0, readBest);
  const out = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => stop, []);
  const press = () => {
    if (state === "on") { stop(); setState("early"); return; }
    if (state === "go") {
      const took = Math.round(performance.now() - out.current);
      setMs(took);
      setState("done");
      if (!best || took < best) setBest(took);
      return;
    }
    setLit(0);
    setState("on");
    const hold = LAMP * 5 + 500 + Math.random() * 2500;
    timers.current = [
      ...[1, 2, 3, 4, 5].map((n) => setTimeout(() => setLit(n), n * LAMP)),
      // The clock starts with the picture in which the lamps are out.
      setTimeout(() => { setLit(0); setState("go"); requestAnimationFrame((t) => { out.current = t; }); out.current = performance.now(); }, hold),
    ];
  };
  const says = { ready: "Press to start", on: lit < 5 ? "Wait" : "Wait for it", go: "Go!", early: "Jump start. Again?", done: `${ms} ms. Again?` }[state];
  return (
    <div className="core-lamps" data-state={state}>
      <button type="button" onPointerDown={(e) => { e.preventDefault(); press(); }} onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); press(); } }}>
        <span aria-hidden>{[0, 1, 2, 3, 4].map((i) => <i key={i} data-lit={i < lit || undefined} />)}</span>
        <b role="status">{says}</b>
      </button>
      {best > 0 && <p>Your best: {best} ms. It stays in this browser and includes the delay of your screen and your mouse.</p>}
    </div>
  );
}
