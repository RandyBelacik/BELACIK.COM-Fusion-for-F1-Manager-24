"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Item = { id: string; title: string; text: string; value: string; rule: string; href: string };

/**
 * What the Core notices about the thing a page is on, or about the whole career without one. The rules run in the browser
 * over the same records as in the Core, once the strip comes near the window, so a page never waits for them.
 */
export function CoreNotes({ career, view, node, max = 4, without }: { career: number; /** What the pages count, for the links. */ view?: string; node?: string; max?: number; /** Ids of what the page says itself, separated by spaces. */ without?: string }) {
  const box = useRef<HTMLElement>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  useEffect(() => {
    let gone = false;
    const near = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      near.disconnect();
      Promise.all([import("./graph"), import("@/lib/core/about"), import("@/lib/core/signals"), import("@/lib/core/model")])
        .then(async ([{ graphFor }, { about }, { signals }, { findNode }]) => {
          const core = await graphFor(career);
          const i = node ? findNode(core, node) : -1;
          const list = node ? (i < 0 ? [] : about(core, i)) : signals(core);
          const q = (extra: Record<string, string>) => `/core?${new URLSearchParams({ ...(view ? { season: view } : {}), ...extra })}`;
          if (!gone) setItems(list.filter((n) => !without?.split(" ").includes(n.id)).slice(0, max).map((n) => ({ id: n.id, title: n.title, text: n.text, value: n.value, rule: n.rule, href: q(node ? { node, note: n.id } : { find: n.id }) })));
        })
        // The strip is an addition: without it the page is complete, so a failure stays quiet.
        .catch(() => !gone && setItems([]));
    }, { rootMargin: "200px" });
    near.observe(box.current!);
    return () => {
      gone = true;
      near.disconnect();
    };
  }, [career, view, node, max, without]);
  if (items && !items.length) return null;
  return (
    <section ref={box} aria-label="Noticed by the Core" className="core-strip no-print" data-count={items?.length ?? max}>
      {items ? items.map((n) => (
        <Link key={n.id} href={n.href} title={n.rule} className="core-strip-item">
          <span className="flex items-baseline justify-between gap-3"><span className="text-fg-3">{n.title}</span><ArrowUpRight aria-hidden className="size-3.5 shrink-0" /></span>
          <b>{n.value}</b>
          <span className="line-clamp-2">{n.text}</span>
        </Link>
      )) : Array.from({ length: max }, (_, i) => <span key={i} className="core-strip-item" aria-hidden />)}
    </section>
  );
}
