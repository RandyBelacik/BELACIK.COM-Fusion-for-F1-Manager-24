"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { GAME_PARTS, INTERNAL, type CarArea, type CarView, type GamePart } from "@/components/car/car-drawing";
import { CarStage } from "@/components/car/car-stage";
import { PartIcon } from "@/components/car/part-icon";
import { Segmented } from "@/components/ui/popover";
import { PART_INFO, PART_STATS, statInfo } from "@/lib/car-knowledge";

const VALUES = Object.fromEntries(GAME_PARTS.map((p) => [p, `${PART_STATS[p].length} ${PART_STATS[p].length === 1 ? "value" : "values"}`])) as Partial<Record<CarArea, string>>;
const VIEWS: { id: CarView; label: string }[] = [
  { id: "bodywork", label: "Bodywork" },
  { id: "cutaway", label: "Cutaway" },
  { id: "exploded", label: "Exploded" },
];

/** The opening of the site: the drawing of the car page itself, with what a save holds for each part. No figures: no career is open here. */
export function HeroCar({ children }: { children: ReactNode }) {
  const [part, setPart] = useState<GamePart>("floor");
  const [view, setView] = useState<CarView>("cutaway");
  const info = PART_INFO[part];
  const select = (id: CarArea) => {
    if (!(GAME_PARTS as readonly string[]).includes(id)) return;
    setPart(id as GamePart);
    if (INTERNAL.includes(id) && view === "bodywork") setView("cutaway");
  };
  return (
    <div className="mx-auto max-w-[1320px] px-4 pb-6 pt-10 md:px-6 md:pt-12">
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div>{children}</div>
        <div aria-live="polite" className="hero-readout border-l-4 border-plate pl-4 lg:min-h-[13.5rem]">
          <p className="flex items-center gap-2 text-[13px] text-fg-2">
            <PartIcon id={part} size={18} /> In the save for this part
          </p>
          <h2 className="display mt-1 text-[26px] font-extrabold leading-7">{info.label}</h2>
          <p className="mt-2 text-[13px] leading-5 text-fg-2">{info.does}</p>
          <p className="mt-2.5 text-[13px] leading-5">{PART_STATS[part].map((s, i) => (i ? statInfo(part, s).label.replace(/^(?!DRS)./, (c) => c.toLowerCase()) : statInfo(part, s).label)).join(", ")}</p>
          <Link href={`/car?part=${part}`} className="link mt-2.5 inline-flex items-center gap-1 text-[13px]">
            See it in your career <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>
      <div className="relative mt-6">
        <CarStage base="#2fb6cf" view={view} selected={part} onSelect={select} values={VALUES} labels={GAME_PARTS} side={false} className="hero-car mx-auto max-w-[1120px]" />
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
          <Segmented label="View" value={view} onChange={setView} options={VIEWS} />
          <div className="hero-parts flex flex-wrap justify-center gap-1" role="group" aria-label="Parts">
            {GAME_PARTS.map((p) => (
              <button key={p} type="button" aria-pressed={p === part} onClick={() => select(p)} className="flex h-8 items-center gap-1.5 rounded-sm border border-line px-2 text-xs aria-pressed:border-plate aria-pressed:bg-plate aria-pressed:text-plate-ink">
                <PartIcon id={p} /> {PART_INFO[p].short}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
