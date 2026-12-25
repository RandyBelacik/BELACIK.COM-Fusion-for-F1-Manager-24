"use client";

import { ArrowRight } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GAME_PARTS, INTERNAL, type CarArea, type CarView, type GamePart } from "@/components/car/car-drawing";
import type { CarLightData } from "@/components/stage/car-light";
import { Segmented } from "@/components/ui/popover";
import { PART_INFO, PART_STATS, statInfo } from "@/lib/car-knowledge";

/** The solid car is loaded after the page; until then its place is dark. */
const CarLight = dynamic(() => import("@/components/stage/car-light").then((m) => m.CarLight), { ssr: false });

const count = (p: GamePart) => `${PART_STATS[p].length} ${PART_STATS[p].length === 1 ? "value" : "values"}`;
const ALL = GAME_PARTS.reduce((n, p) => n + PART_STATS[p].length, 0);
const lower = (s: string) => s.replace(/^(?!DRS|ERS)./, (c) => c.toLowerCase());
const VIEWS: { id: CarView; label: string }[] = [
  { id: "bodywork", label: "Bodywork" },
  { id: "cutaway", label: "Cutaway" },
  { id: "exploded", label: "Exploded" },
];
/** What scrolling through the section shows, one after the other. */
const STEPS: { view: CarView; part: GamePart | null }[] = [
  { view: "bodywork", part: null },
  { view: "cutaway", part: "engine" },
  { view: "exploded", part: null },
  { view: "exploded", part: "floor" },
];

/** On the landing page: the car of the car page, with what a save holds for each part. No figures: no career is open here. */
export function HeroCar({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [part, setPart] = useState<GamePart | null>(null);
  const [view, setView] = useState<CarView>("bodywork");

  // Scrolling takes the car apart. What is pressed counts until the next step.
  useEffect(() => {
    const el = box.current!;
    let step = 0;
    const move = () => {
      const long = el.offsetHeight - window.innerHeight;
      if (long < window.innerHeight / 2) return;
      const k = Math.min(0.999, Math.max(0, -el.getBoundingClientRect().top / long));
      const next = Math.floor(k * STEPS.length);
      if (next === step) return;
      step = next;
      setView(STEPS[next].view);
      setPart(STEPS[next].part);
    };
    window.addEventListener("scroll", move, { passive: true });
    move();
    return () => window.removeEventListener("scroll", move);
  }, []);

  const select = (id: CarArea) => {
    if (!(GAME_PARTS as readonly string[]).includes(id)) return;
    setPart((p) => (p === id ? null : (id as GamePart)));
    if (INTERNAL.includes(id) && view === "bodywork") setView("cutaway");
  };
  const picture = useMemo<CarLightData>(
    () => ({ color: "#e9e2ee", view, on: part, tinted: false, tags: GAME_PARTS.map((id) => ({ area: id, name: PART_INFO[id].short, value: count(id) })) }),
    [view, part],
  );
  const info = part && PART_INFO[part];
  return (
    <div ref={box} className="car-film">
      <div className="car-film-in">
        <CarLight data={picture} onPick={select} label={`The car, ${view}${info ? `, ${lower(info.label)} chosen` : ""}. The parts stand as buttons below it.`} />
        <div className="land-in car-film-words">
          {children}
          <div aria-live="polite" className="car-film-read">
            <h3 className="display">{info ? info.label : "Nine parts"}</h3>
            <p>{info ? info.does : `${ALL} values for each car of every constructor, and the designs that led to them.`}</p>
            <p className="text-fg">{part ? PART_STATS[part].map((s, i) => (i ? lower(statInfo(part, s).label) : statInfo(part, s).label)).join(", ") : GAME_PARTS.map((p, i) => (i ? lower(PART_INFO[p].short) : PART_INFO[p].short)).join(", ")}</p>
            <Link href={part ? `/car?part=${part}` : "/car"} className="link mt-3 inline-flex items-center gap-1 text-[0.875rem]">
              See it in your career <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="car-film-row">
            <Segmented label="View" value={view} onChange={setView} options={VIEWS} />
            <div className="car-film-parts" role="group" aria-label="Parts">
              {GAME_PARTS.map((p) => (
                <button key={p} type="button" aria-pressed={p === part} onClick={() => select(p)}>
                  {PART_INFO[p].short}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
