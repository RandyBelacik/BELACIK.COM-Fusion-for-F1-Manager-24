"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { fmtDate } from "@/lib/format";

export type StateOption = { id: number; date: string; rounds: number };

/** The two dated states being compared; the choice is in the address. */
export function StatePicker({ states, from, to }: { states: StateOption[]; from: number; to: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const go = (key: "from" | "to", id: string) => {
    const next = new URLSearchParams(params);
    next.set("from", String(from));
    next.set("to", String(to));
    next.set(key, id);
    start(() => router.push(`${pathname}?${next}`, { scroll: false }));
  };
  const select = (key: "from" | "to", label: string, value: number, options: StateOption[]) => (
    <label className="flex items-center gap-2 text-[0.8125rem]">
      <span className="text-fg-3">{label}</span>
      <select className="field num" value={value} disabled={pending} onChange={(e) => go(key, e.target.value)}>
        {options.map((s) => (
          <option key={s.id} value={s.id}>
            {fmtDate(s.date)}, {s.rounds} {s.rounds === 1 ? "round" : "rounds"}
          </option>
        ))}
      </select>
    </label>
  );
  const at = (id: number) => states.findIndex((s) => s.id === id);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {select("from", "From", from, states.slice(0, at(to)))}
      {select("to", "To", to, states.slice(at(from) + 1))}
    </div>
  );
}
