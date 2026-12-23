"use client";

import { useLayoutEffect, useRef } from "react";

/** Where the calendar is wider than the screen, it starts at the round that matters: the next one. */
export function ShowNext() {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const strip = ref.current?.parentElement?.querySelector<HTMLElement>("[data-strip]");
    const cell = strip?.querySelector<HTMLElement>(".is-next") ?? strip?.querySelector<HTMLElement>("li:last-child .is-run");
    if (strip && cell) strip.scrollLeft = cell.getBoundingClientRect().left - strip.getBoundingClientRect().left - strip.clientWidth / 2;
  }, []);
  return <span ref={ref} hidden />;
}
