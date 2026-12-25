"use client";

import { useEffect, useRef, useState } from "react";

/** How long nobody has to touch it before it begins, how long a thought stays, and the pause to the next. A page is there to be read: it hears of a finding late and seldom. */
const PACE = { core: [20_000, 9_000, 6_000], page: [40_000, 12_000, 60_000] } as const;

const KEY = "core:thoughts";
/** What was shown before, on this device: the next visit goes on where the last one ended. */
const read = (): string[] => { try { const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(x) ? x.filter((i): i is string => typeof i === "string").slice(-80) : []; } catch { return []; } };
const keep = (ids: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(ids.slice(-80))); } catch { /* It then begins anew each time. */ } };

/**
 * Left alone, the Core goes through what it has found, one thing after the other: the records of a finding light up and one line says
 * what they are. The first movement of the person ends it. In the Core everything but
 * the picture and the finding steps back meanwhile (`data-idle` on the document). `idle` lasts from the first finding to that movement, `thought` is the finding in view.
 */
export function useThoughts<T extends { id: string }>(on: boolean, make: (shown: ReadonlySet<string>) => readonly T[], where: keyof typeof PACE = "core"): { thought: T | null; idle: boolean } {
  const [thought, setThought] = useState<T | null>(null);
  const [idle, setIdle] = useState(false);
  const left = useRef<readonly T[]>([]);
  const list = useRef(make);
  useEffect(() => { list.current = make; left.current = []; }, [make]);
  useEffect(() => {
    if (!on) return;
    const [IDLE, STAYS, PAUSE] = PACE[where];
    let t: ReturnType<typeof setTimeout> | undefined;
    let shown = false;
    const show = () => {
      if (document.hidden) return wait(IDLE);
      // The list is made when it is needed, in what is known by then about the person.
      const known = read();
      if (!left.current.length) left.current = list.current(new Set(known));
      const [now, ...rest] = left.current;
      if (!now) return;
      left.current = rest;
      keep([...known.filter((id) => id !== now.id), now.id]);
      shown = true;
      setIdle(true);
      if (where === "core") document.documentElement.dataset.idle = "";
      setThought(now);
      t = setTimeout(() => { hide(); wait(PAUSE); }, STAYS);
    };
    const hide = () => { if (shown) { shown = false; setThought(null); } };
    const wait = (ms: number) => { clearTimeout(t); t = setTimeout(show, ms); };
    const sign = (e: Event) => {
      // The line itself is there to be pressed.
      if (e.target instanceof Element && e.target.closest(".core-thought")) { clearTimeout(t); t = setTimeout(() => { hide(); wait(IDLE); }, STAYS); return; }
      if (e instanceof PointerEvent && e.type === "pointermove" && !e.movementX && !e.movementY) return;
      hide();
      setIdle(false);
      delete document.documentElement.dataset.idle;
      wait(IDLE);
    };
    const signs = ["pointermove", "pointerdown", "keydown", "wheel", "focusin"] as const;
    for (const k of signs) window.addEventListener(k, sign, { passive: true, capture: true });
    wait(IDLE);
    return () => { clearTimeout(t); setThought(null); setIdle(false); delete document.documentElement.dataset.idle; for (const k of signs) window.removeEventListener(k, sign, { capture: true }); };
  }, [on, where]);
  return { thought, idle };
}
