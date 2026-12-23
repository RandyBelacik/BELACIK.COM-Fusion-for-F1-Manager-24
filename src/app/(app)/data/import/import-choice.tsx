"use client";

import type { ImportMode, StoredCareer } from "@/ingestion/career";
import { fmtDate } from "@/lib/format";

export const shortCareer = (name: string) => name.replace(/^F1 Manager 24 · /, "");

/** What the save does with the career that is here already. Replacing is the default; the choice is never remembered. */
export function ImportChoiceField({ careers, mode, target, several, disabled, onMode, onTarget }: { careers: StoredCareer[]; mode: ImportMode; target: number | null; /** More than one file is chosen. */ several: boolean; disabled: boolean; onMode: (m: ImportMode) => void; onTarget: (id: number) => void }) {
  if (!careers.length) return null;
  const chosen = careers.find((c) => c.id === target) ?? careers[0];
  const options: { id: ImportMode; label: string; text: string }[] = [
    { id: "replace", label: "Replace a career", text: several ? "The first save takes its place, the other saves are added to it." : "The save takes its place. The old one is removed." },
    { id: "merge", label: "Add to its career", text: "For several saves of one career. Older qualifying, pit stops and ratings stay, the newest save describes the present." },
    { id: "separate", label: "Keep as another career", text: "Stored beside the careers you have. Nothing is removed." },
  ];
  return (
    <fieldset disabled={disabled} className="border border-line">
      <legend className="ml-3 px-1 text-[13px] font-semibold">What the save does</legend>
      <div className="grid md:grid-cols-3">
        {options.map((o) => (
          <label key={o.id} className="choice relative flex cursor-pointer gap-2.5 border-t border-line p-3 first:border-t-0 has-checked:bg-accent-dim md:border-l md:border-t-0 md:first:border-l-0">
            <input type="radio" name="mode" value={o.id} checked={mode === o.id} onChange={() => onMode(o.id)} className="mt-0.5 size-4 shrink-0 accent-accent" />
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold">{o.label}</span>
              <span className="mt-0.5 block text-xs text-fg-2">{o.text}</span>
            </span>
          </label>
        ))}
      </div>
      {mode === "replace" && (
        <div className="border-t border-line px-3 py-2.5 text-[13px]">
          <label className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="text-fg-2">Career to replace</span>
            <select value={chosen.id} onChange={(e) => onTarget(Number(e.target.value))} className="field h-9 min-w-0 max-w-full flex-1 basis-56">
              {careers.map((c) => (
                <option key={c.id} value={c.id}>
                  {[shortCareer(c.name), c.years.length ? (c.years.length > 1 ? `${c.years[0]}–${c.years.at(-1)}` : c.years[0]) : null, c.date ? `state of ${fmtDate(c.date)}` : null].filter(Boolean).join(", ")}
                </option>
              ))}
            </select>
          </label>
          {chosen.files > 1 && (
            <p role="note" className="mt-2 text-xs text-warn">
              This career was put together from {chosen.files} saves. What only the older ones hold goes with it. Choose Add to its career to keep it.
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}
