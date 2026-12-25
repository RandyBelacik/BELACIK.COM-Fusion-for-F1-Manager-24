"use client";

import clsx from "clsx";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

export type TourStop = { id: string; /** Two or three words under the small picture. */ short: string; title: string; text: string; alt: string; href: string; open: string; wide: StaticImageData; phone: StaticImageData; caption: string; /** Shown whole instead of filling the frame. */ whole?: boolean };

/** The product in captures: one large picture, and a strip of all of them. Only the chosen picture is loaded in full. */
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
    <div>
      <div id="tour-panel" role="tabpanel" aria-labelledby={`tour-${s.id}`}>
        <div key={s.id} className="tour-head rise">
          <h3>{s.title}</h3>
          <div>
            <p>{s.text}</p>
            <Link href={s.href} className="link mt-2 inline-block text-sm">{s.open}</Link>
          </div>
        </div>
        <figure>
          <div className="land-view">
            <div className="tour-frame">
              <Image key={s.id} src={s.wide} alt={s.alt} sizes="(min-width: 1536px) 1408px, 100vw" className={clsx("rise max-sm:hidden", !s.whole && "object-cover! object-top")} />
              <Image src={s.phone} alt={s.alt} sizes="100vw" className="sm:hidden" />
            </div>
          </div>
          <figcaption className="mt-2 text-xs text-fg-3">{s.caption}</figcaption>
        </figure>
      </div>
      <div
        role="tablist"
        aria-label="Views of the product"
        className="tour-strip"
        onKeyDown={(e) => {
          const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: stops.length - 1 }[e.key];
          if (to == null) return;
          e.preventDefault();
          move(to);
        }}
      >
        {stops.map((x, i) => (
          <button key={x.id} ref={(el) => void (tabs.current[i] = el)} type="button" role="tab" id={`tour-${x.id}`} aria-selected={i === at} aria-controls="tour-panel" tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)}>
            <Image src={x.wide} alt="" sizes="128px" />
            {x.short}
          </button>
        ))}
      </div>
    </div>
  );
}
