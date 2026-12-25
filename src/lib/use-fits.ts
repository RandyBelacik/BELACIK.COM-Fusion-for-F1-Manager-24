"use client";

import { useEffect, useRef } from "react";

/**
 * Marks a box that scrolls sideways when what is in it fits. Such a box can stop being a scroll container, and only then do the
 * column names of a table inside it stay in view while the page moves (`[data-fits]` in `globals.css`).
 */
export function useFits<T extends HTMLElement>(off?: boolean) {
  const box = useRef<T>(null);
  useEffect(() => {
    const b = box.current;
    if (!b || off) return;
    const look = () => b.toggleAttribute("data-fits", b.scrollWidth <= b.clientWidth + 1);
    const size = new ResizeObserver(look);
    size.observe(b);
    if (b.firstElementChild) size.observe(b.firstElementChild);
    look();
    return () => { size.disconnect(); b.removeAttribute("data-fits"); };
  }, [off]);
  return box;
}
