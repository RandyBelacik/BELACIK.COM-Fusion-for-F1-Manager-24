import type { ReactNode } from "react";

export type MetaItem = { label: string; value: ReactNode };

const present = (items?: MetaItem[]) => items?.filter((m) => m.value != null && m.value !== "" && m.value !== "—") ?? [];

/** Headline facts of a page: label above, value in the display cut. */
export function Figures({ items }: { items?: MetaItem[] }) {
  const facts = present(items);
  if (!facts.length) return null;
  return (
    <dl className="flex flex-wrap gap-x-7 gap-y-2">
      {facts.map((m) => (
        <div key={m.label} className="min-w-0">
          <dt className="text-[0.6875rem] leading-4 text-fg-3">{m.label}</dt>
          <dd className="num display text-[1.1875rem] font-bold leading-6 text-fg">{m.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Facts in one line: quiet label, value. Missing ones are left out. */
export function Facts({ items }: { items?: MetaItem[] }) {
  const facts = present(items);
  if (!facts.length) return null;
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] leading-5">
      {facts.map((m) => (
        <div key={m.label} className="flex min-w-0 items-baseline gap-1.5">
          <dt className="text-xs text-fg-3">{m.label}</dt>
          <dd className="num min-w-0 font-medium text-fg">{m.value}</dd>
        </div>
      ))}
    </dl>
  );
}
