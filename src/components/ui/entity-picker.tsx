"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import clsx from "clsx";
import { teamColor } from "@/lib/color";

export type PickerOption = {
  id: number;
  label: string;
  sublabel?: string;
  color?: string | null;
};

/**
 * Multi-select that stores the selection in the URL (?ids=1,2,3) so comparisons are shareable
 * and server-rendered.
 */
export function EntityPicker({ options, selected, max = 5, noun }: { options: PickerOption[]; selected: number[]; max?: number; noun: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [adding, setAdding] = useState("");
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);

  const push = (ids: number[]) => {
    const next = new URLSearchParams(params);
    if (ids.length) next.set("ids", ids.join(","));
    else next.set("ids", "");
    start(() => router.push(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  return (
    <div className={clsx("flex flex-wrap items-center gap-2", pending && "opacity-70")} aria-busy={pending}>
      {selected.map((id) => {
        const o = byId.get(id);
        if (!o) return null;
        return (
          <span key={id} className="inline-flex h-8 items-center gap-2 rounded border border-line-strong bg-elevated pl-2 pr-1 text-[0.8125rem]">
            <span className="h-3.5 w-1 rounded-full" style={{ background: teamColor(o.color) }} aria-hidden />
            {o.label}
            <button
              type="button"
              onClick={() => push(selected.filter((x) => x !== id))}
              aria-label={`Remove ${o.label}`}
              className="grid size-6 place-items-center rounded text-fg-3 hover:bg-panel hover:text-fg"
            >
              <X className="size-3.5" />
            </button>
          </span>
        );
      })}
      {selected.length < max && (
        <label className="relative inline-flex items-center">
          <span className="sr-only">Add {noun}</span>
          <Plus className="pointer-events-none absolute left-2 size-3.5 text-fg-3" />
          <select
            value={adding}
            onChange={(e) => {
              const id = Number(e.target.value);
              setAdding("");
              if (id) push([...selected, id]);
            }}
            className="field border-dashed bg-transparent pl-7 text-fg-2 shadow-none"
          >
            <option value="">Add {noun}…</option>
            {options
              .filter((o) => !selected.includes(o.id))
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                  {o.sublabel ? ` · ${o.sublabel}` : ""}
                </option>
              ))}
          </select>
        </label>
      )}
      <span className="text-xs text-fg-3">
        {selected.length}/{max}
      </span>
    </div>
  );
}
