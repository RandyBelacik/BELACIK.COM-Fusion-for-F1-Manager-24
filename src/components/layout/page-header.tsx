import type { ReactNode } from "react";

export type MetaItem = { label: string; value: ReactNode };

/**
 * Page header in one line: condensed title, what it covers, facts and actions. Explanations belong in /docs.
 */
export function PageHeader({ title, description, actions, meta }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; meta?: MetaItem[] }) {
  return (
    <header className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className="display text-[20px] font-extrabold leading-6 text-fg">{title}</h1>
        {description && <p className="text-[13px] leading-5 text-fg-3">{description}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Facts items={meta} />
        {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/** Facts in one line: quiet label, value. Missing ones are left out. */
export function Facts({ items }: { items?: MetaItem[] }) {
  const facts = items?.filter((m) => m.value != null && m.value !== "" && m.value !== "—");
  if (!facts?.length) return null;
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] leading-5">
      {facts.map((m) => (
        <div key={m.label} className="flex min-w-0 items-baseline gap-1.5">
          <dt className="text-xs text-fg-3">{m.label}</dt>
          <dd className="num min-w-0 font-medium text-fg">{m.value}</dd>
        </div>
      ))}
    </dl>
  );
}
