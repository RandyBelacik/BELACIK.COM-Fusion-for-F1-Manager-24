"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import clsx from "clsx";

export type SeasonOption = { id: number; label: string };

/** Changes the ?season= parameter of the current page. */
export function SeasonSelect({ options, value, tone = "light" }: { options: SeasonOption[]; value?: number; tone?: "light" | "dark" }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <label className={clsx("flex items-center gap-2 text-xs", tone === "dark" ? "text-white/70" : "text-fg-3")}>
      <span className={clsx("font-medium", tone === "dark" ? "text-white/70" : "text-fg-2")}>Season</span>
      <select
        className={clsx("field", tone === "dark" && "field-dark")}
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
