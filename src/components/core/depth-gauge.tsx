"use client";

import { useEffect, useRef, type RefObject } from "react";
import { ALONE, EDGE } from "@/lib/core/near";
import { CLOSEST, FARTHEST } from "./gl";

/** From the furthest to the closest the camera goes, on a scale where each doubling is as long as the last. */
const [LOW, HIGH] = [Math.log(1 / FARTHEST), Math.log(CLOSEST)];
const place = (close: number) => (Math.log(close) - LOW) / (HIGH - LOW);
/** What is written beside the points from each distance on. */
const STEPS = [[1, "Whole"], [EDGE[0], "Names"], [EDGE[1], "Records"], [EDGE[2], "Every detail"], [ALONE, "One record"]] as const;

/** How close the camera is, at the edge of the picture. It comes up while the distance changes and can be pulled. */
export function DepthGauge({ sayRef, zoom, home }: { sayRef: RefObject<((close: number) => void) | null>; zoom: (f: number) => void; home: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const pull = useRef<HTMLInputElement>(null);
  const now = useRef(1);
  useEffect(() => {
    let rest: ReturnType<typeof setTimeout> | undefined;
    sayRef.current = (close) => {
      now.current = close;
      const [b, p] = [box.current, pull.current];
      if (!b || !p) return;
      b.style.setProperty("--at", String(place(close)));
      p.setAttribute("aria-valuetext", `${close.toFixed(1)} times as close`);
      if (document.activeElement !== p || !p.matches(":active")) p.value = String(place(close));
      b.dataset.step = String(STEPS.findLastIndex((s) => close >= s[0] * 0.98));
      b.dataset.live = "";
      clearTimeout(rest);
      if (Math.abs(close - 1) < 0.12) rest = setTimeout(() => delete b.dataset.live, 1400);
    };
    return () => { clearTimeout(rest); sayRef.current = null; };
  }, [sayRef]);
  return (
    <div ref={box} className="depth-gauge">
      <input ref={pull} type="range" min={0} max={1} step={0.005} defaultValue={place(1)} aria-label="How close the camera is" onDoubleClick={home}
        onChange={(e) => zoom(now.current / Math.exp(LOW + Number(e.target.value) * (HIGH - LOW)))} />
      <ol aria-hidden>{STEPS.map(([at, label], i) => <li key={label} data-i={i} style={{ bottom: `${place(at) * 100}%` }}>{label}</li>)}</ol>
    </div>
  );
}
