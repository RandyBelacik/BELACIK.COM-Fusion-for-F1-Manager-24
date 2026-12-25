"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { BEFORE_KEY, parseBefore } from "@/lib/appearance";
import { useStored } from "@/lib/use-stored";

/** Shows or hides the time before the career on every page and in the Core. */
export function BeforeSwitch({ label = "Show across Fusion" }: { label?: string }) {
  const [on, set] = useStored(BEFORE_KEY, true, parseBefore);
  return (
    <label className="flex h-8 cursor-pointer items-center gap-2 text-[0.8125rem] text-fg-2">
      <input type="checkbox" className="tick" checked={on} onChange={(e) => set(e.target.checked)} />
      {label}
    </label>
  );
}

/** Brings the chosen season into the visible part of a row that scrolls sideways. */
export function ShowChosen() {
  const here = useRef<HTMLSpanElement>(null);
  const year = useSearchParams().get("year");
  useEffect(() => {
    const row = here.current?.parentElement;
    const cell = row?.querySelector<HTMLElement>("[aria-current]")?.parentElement;
    if (row && cell) row.scrollLeft = cell.offsetLeft - (row.clientWidth - cell.offsetWidth) / 2;
  }, [year]);
  return <span ref={here} hidden />;
}
