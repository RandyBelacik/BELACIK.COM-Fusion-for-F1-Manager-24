"use client";

import clsx from "clsx";
import { memo, useState, type CSSProperties } from "react";
import { PART_INFO, OTHER_INFO } from "@/lib/car-knowledge";
import { CarSide, CarTop, GAME_PARTS, INTERNAL, OTHER_AREAS, type CarArea, type CarView, type GamePart, type PartWrapper } from "./car-drawing";

/** Label of each area in units of the drawing: where the label stands and the point it names. */
const SLOTS: { id: CarArea; x: number; top: boolean; at: [number, number] }[] = [
  { id: "front_wing", x: 60, top: true, at: [84, -118] },
  { id: "suspension", x: 246, top: true, at: [246, -84] },
  { id: "cockpit", x: 425, top: true, at: [452, -16] },
  { id: "side_pods", x: 610, top: true, at: [570, -122] },
  { id: "floor", x: 810, top: true, at: [800, -152] },
  { id: "rear_wing", x: 1070, top: true, at: [1094, -70] },
  { id: "tyres", x: 60, top: false, at: [172, 172] },
  { id: "body", x: 270, top: false, at: [300, 24] },
  { id: "ers", x: 500, top: false, at: [540, 28] },
  { id: "engine", x: 700, top: false, at: [648, 28] },
  { id: "gearbox", x: 900, top: false, at: [846, 14] },
];
/** Where a label stands in the exploded view: the point moves with its part. */
const MOVED: Partial<Record<CarArea, [number, number]>> = { front_wing: [-62, 0], rear_wing: [62, 0], side_pods: [0, -62], tyres: [0, 46] };
const BOX = { x: -70, y: -330, w: 1270, h: 660 };

export const areaInfo = (id: CarArea) => (GAME_PARTS as readonly string[]).includes(id) ? PART_INFO[id as GamePart] : OTHER_INFO[id as (typeof OTHER_AREAS)[number]];

export type StageProps = {
  /** Team colour as hex. */
  base: string;
  view: CarView;
  selected: CarArea | null;
  onSelect: (id: CarArea) => void;
  /** Colours by part when the drawing shows a value; parts without one step back. */
  tint?: Partial<Record<CarArea, string>> | null;
  /** Second line of a label. */
  values?: Partial<Record<CarArea, string>>;
  side?: boolean;
  /** Areas that get a label. */
  labels?: readonly CarArea[];
  className?: string;
};

/**
 * The car as an instrument: plan and side elevation share one selection. Labels are real buttons, so the keyboard and
 * screen readers get the same nine parts as the pointer.
 */
export const CarStage = memo(function CarStage({ base, view, selected, onSelect, tint, values, side = true, labels, className }: StageProps) {
  const [near, setNear] = useState<CarArea | null>(null);
  const Part: PartWrapper = ({ id, children, className: cls }) => (
    <g data-part={id} className={clsx("car-part", cls, selected === id && "is-on", near === id && "is-near", tint && (tint[id] ? "is-tinted" : "is-ghost"))} style={tint?.[id] ? ({ "--car-base": tint[id] } as CSSProperties) : undefined}>
      {children}
    </g>
  );
  const areaOf = (t: EventTarget | null) => (t as Element | null)?.closest<SVGGElement>("[data-part]")?.dataset.part as CarArea | undefined;
  const pointer = {
    onClick: (e: React.MouseEvent) => {
      const id = areaOf(e.target);
      if (id) onSelect(id);
    },
    onPointerOver: (e: React.PointerEvent) => e.pointerType === "mouse" && setNear(areaOf(e.target) ?? null),
    onPointerLeave: () => setNear(null),
  };
  const slots = SLOTS.filter((s) => !labels || labels.includes(s.id));
  const px = (x: number) => `${((x - BOX.x) / BOX.w) * 100}%`;
  return (
    <div className={clsx("car-stage", className)} style={{ "--car-base": base } as CSSProperties}>
      <div className="relative">
        <svg viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`} className="car car-plan is-live w-full" data-view={view} aria-hidden {...pointer}>
          <path d={`M${BOX.x + 20} 0H${BOX.x + BOX.w - 20}`} stroke="var(--color-line-strong)" strokeDasharray="18 5 3 5" />
          {CarTop({ Part })}
          <g className="car-leaders">
            {slots.map((s) => {
              const m = view === "exploded" ? (MOVED[s.id] ?? [0, 0]) : [0, 0];
              const [ax, ay] = [s.at[0] + m[0], s.at[1] + m[1]];
              const y0 = s.top ? BOX.y + 72 : BOX.y + BOX.h - 72;
              const on = selected === s.id || near === s.id;
              return (
                <g key={s.id} className={clsx("car-leader", on && "is-on", view === "bodywork" && INTERNAL.includes(s.id) && "is-under")}>
                  <path d={`M${s.x} ${y0}V${y0 + (s.top ? 14 : -14)}L${ax} ${ay}`} />
                  <circle cx={ax} cy={ay} r={on ? 6 : 4} />
                </g>
              );
            })}
          </g>
        </svg>
        <div className="car-labels">
          {slots.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={selected === s.id}
              onClick={() => onSelect(s.id)}
              onPointerEnter={() => setNear(s.id)}
              onPointerLeave={() => setNear(null)}
              onFocus={() => setNear(s.id)}
              onBlur={() => setNear(null)}
              className="car-label"
              style={{ left: px(s.x), [s.top ? "top" : "bottom"]: 0 }}
            >
              <span className="block font-semibold">{areaInfo(s.id).short}</span>
              <span className="num block text-[11px] leading-[14px] opacity-75">{values?.[s.id] ?? (INTERNAL.includes(s.id) ? "Under the cover" : (OTHER_AREAS as readonly string[]).includes(s.id) ? "Nothing stored" : "—")}</span>
            </button>
          ))}
        </div>
      </div>
      {side && (
        <svg viewBox={`${BOX.x} -205 ${BOX.w} 240`} className="car car-side is-live mt-1 w-full" data-view={view} aria-hidden {...pointer}>
          <path d={`M${BOX.x + 20} 0H${BOX.x + BOX.w - 20}`} stroke="var(--color-line-strong)" />
          {CarSide({ Part })}
          <g className="car-dim">
            <path d="M220 6V24M940 6V24M220 18H455M705 18H940" />
            <path d="M228 14L220 18L228 22M932 14L940 18L932 22" />
            <text x="580" y="23" textAnchor="middle">
              Wheelbase 3,600 mm at most
            </text>
          </g>
        </svg>
      )}
    </div>
  );
});
