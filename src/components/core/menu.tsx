"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

export type Item = { label: string; hint?: string; do: () => void } | null;
export type MenuAt = { x: number; y: number; title: string; sub?: string; items: Item[] };

/** The menu of the right button. It closes with a choice, a click elsewhere or Escape, and gives the focus back. */
export function PointMenu({ at, close }: { at: MenuAt; close: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: at.x, top: at.y });
  useLayoutEffect(() => {
    const r = box.current!.getBoundingClientRect();
    setPlace({ left: Math.max(4, Math.min(at.x, window.innerWidth - r.width - 4)), top: Math.max(4, Math.min(at.y, window.innerHeight - r.height - 4)) });
  }, [at]);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    box.current!.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) close(); };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("wheel", away, true);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("wheel", away, true);
      window.removeEventListener("blur", close);
      if (was?.isConnected && (document.activeElement === document.body || !document.activeElement)) was.focus({ preventScroll: true });
    };
  }, [close]);
  return (
    <div
      ref={box}
      role="menu"
      aria-label={at.title}
      className="core-menu"
      style={place}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        const list = [...box.current!.querySelectorAll<HTMLElement>("button")];
        const i = list.indexOf(document.activeElement as HTMLElement);
        const to = { ArrowDown: (i + 1) % list.length, ArrowUp: (i - 1 + list.length) % list.length, Home: 0, End: list.length - 1 }[e.key];
        if (to != null) { e.preventDefault(); list[to].focus(); }
        else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); close(); }
        else if (/^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey) {
          e.stopPropagation();
          const next = [...list.slice(i + 1), ...list.slice(0, i + 1)].find((b) => b.textContent!.toLowerCase().startsWith(e.key.toLowerCase()));
          next?.focus();
        }
      }}
    >
      <p><b>{at.title}</b>{at.sub && <span>{at.sub}</span>}</p>
      {at.items.map((x, i) => (x ? <button key={i} type="button" role="menuitem" tabIndex={-1} onClick={() => { close(); x.do(); }}><span>{x.label}</span>{x.hint && <kbd>{x.hint}</kbd>}</button> : <hr key={i} />))}
    </div>
  );
}
