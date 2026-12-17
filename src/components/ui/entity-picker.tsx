"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import clsx from "clsx";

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
export function EntityPicker({ options, selected, max = 6, noun }: { options: PickerOption[]; selected: number[]; max?: number; noun: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [adding, setAdding] = useState("");
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);

  const push = (ids: number[]) => {
    const next = new URLSearchParams(params);
    if (ids.length) next.set("ids", ids.join(","));
    else next.delete("ids");
    start(() => router.push(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  return (
    <div className={clsx("flex flex-wrap items-center gap-2", pending && "opacity-70")} aria-busy={pending}>
      {selected.map((id) => {
        const o = byId.get(id);
        if (!o) return null;
        return (
          <span key={id} className="inline-flex h-8 items-center gap-2 rounded border border-line-strong bg-elevated pl-2 pr-1 text-[13px]">
            <span className="h-3.5 w-1 rounded-full" style={{ background: o.color ?? "var(--color-fg-3)" }} aria-hidden />
            {o.label}
            <button
              type="button"
              onClick={() => push(selected.filter((x) => x !== id))}
              aria-label={`Remove ${o.label}`}
              className="rounded p-0.5 text-fg-3 hover:bg-panel hover:text-fg"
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
            className="h-8 rounded border border-dashed border-line-strong bg-transparent pl-7 pr-2 text-[13px] text-fg-2 hover:border-fg-3"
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

/** Scope selector: one season of the source, or all its seasons. */
export function ScopeSelect({ seasons, value }: { seasons: { id: number; year: number }[]; value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-2">
      <span className="eyebrow">Scope</span>
      <select
        value={value}
        disabled={pending}
        onChange={(e) => {
          const next = new URLSearchParams(params);
          next.set("scope", e.target.value);
          start(() => router.push(`${pathname}?${next.toString()}`, { scroll: false }));
        }}
        className="h-8 rounded border border-line-strong bg-elevated px-2 text-[13px]"
      >
        <option value="all">All seasons</option>
        {seasons.map((s) => (
          <option key={s.id} value={s.id}>
            {s.year} season
          </option>
        ))}
      </select>
    </label>
  );
}

/** Switching source clears the selection: entrants never span sources. */
export function SourceSelect({ sources, value }: { sources: { id: number; name: string }[]; value: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  if (sources.length < 2) return null;
  return (
    <label className="flex items-center gap-2">
      <span className="eyebrow">Source</span>
      <select
        value={value}
        disabled={pending}
        onChange={(e) =>
          start(() =>
            router.push(`${pathname}?source=${e.target.value}`, {
              scroll: false,
            }),
          )
        }
        className="h-8 rounded border border-line-strong bg-elevated px-2 text-[13px]"
      >
        {sources.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  );
}
