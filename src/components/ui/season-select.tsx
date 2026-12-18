"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

export type SeasonOption = { id: number; label: string };

/** Changes the ?season= parameter of the current page. */
export function SeasonSelect({ options, value }: { options: SeasonOption[]; value?: number; tone?: "light" | "dark" }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-2 text-xs text-fg-3">
      <span>Season</span>
      <select
        className="field field-sm max-w-[18rem]"
        value={value ?? ""}
        disabled={pending}
        aria-busy={pending || undefined}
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
