"use client";

import clsx from "clsx";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

export type TourStop = { id: string; title: string; text: string; alt: string; href: string; open: string; wide: StaticImageData; phone: StaticImageData; caption: string };

/** The product in captures, one at a time. Only the chosen picture is loaded. */
export function Tour({ stops }: { stops: TourStop[] }) {
  const [at, setAt] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const s = stops[at];
  const move = (to: number) => {
    const i = (to + stops.length) % stops.length;
    setAt(i);
    tabs.current[i]?.focus();
  };
  return (
    <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <div
        role="tablist"
        aria-label="Views of the product"
        aria-orientation="vertical"
        className="flex gap-1 max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-4 lg:flex-col"
        onKeyDown={(e) => {
          const to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: stops.length - 1 }[e.key];
          if (to == null) return;
          e.preventDefault();
          move(to);
        }}
      >
        {stops.map((x, i) => (
          <button
            key={x.id}
            ref={(el) => void (tabs.current[i] = el)}
            type="button"
            role="tab"
            id={`tour-${x.id}`}
            aria-selected={i === at}
            aria-controls="tour-panel"
            tabIndex={i === at ? 0 : -1}
            onClick={() => setAt(i)}
            className={clsx("display shrink-0 px-3 py-1.5 text-left text-[1.1875rem] leading-7 transition-[color,translate] duration-300 max-lg:border-b-2 max-lg:border-line lg:px-0", i === at ? "border-plate! text-accent lg:translate-x-3" : "text-fg-3 hover:text-fg")}
          >
            {x.title}
          </button>
        ))}
      </div>
      <div id="tour-panel" role="tabpanel" aria-labelledby={`tour-${s.id}`} className="min-w-0">
        <figure key={s.id} className="rise">
          <div className="land-view">
            <Image src={s.wide} alt={s.alt} sizes="(min-width: 1320px) 980px, 100vw" className="h-auto w-full max-sm:hidden" />
            <Image src={s.phone} alt={s.alt} sizes="100vw" className="h-auto w-full sm:hidden" />
          </div>
          <figcaption className="mt-3 grid gap-x-8 gap-y-2 md:grid-cols-[minmax(0,1fr)_auto]">
            <p className="max-w-[44rem] text-[0.9375rem] leading-6 text-fg-2">{s.text}</p>
            <Link href={s.href} className="link text-sm md:text-right">
              {s.open}
            </Link>
            <p className="text-xs text-fg-3">{s.caption}</p>
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
