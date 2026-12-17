"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

export type SeasonOption = { id: number; label: string };

/** Changes the ?season= parameter of the current page. */
export function SeasonSelect({ options, value }: { options: SeasonOption[]; value?: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-2 text-xs text-fg-3">
      <span className="eyebrow">Season</span>
      <select
        className="h-8 rounded border border-line-strong bg-elevated px-2 text-[13px] text-fg disabled:opacity-60"
        value={value ?? ""}
        disabled={pending}
        onChange={(e) => {
          const next = new URLSearchParams(params);
          next.set("season", e.target.value);
          start(() => router.push(`${pathname}?${next.toString()}`));
        }}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
