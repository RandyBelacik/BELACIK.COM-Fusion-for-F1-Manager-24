import type { ReactNode } from "react";

export type MetaItem = { label: string; value: ReactNode };

/**
 * Page head: a band across the pane with the title, what it covers, a few headline facts and actions. Tabs that follow
 * join the band. Explanations belong in /docs.
 */
export function PageHeader({ title, description, actions, meta, field }: { /** Its shape in the Core. */ field?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode; meta?: MetaItem[] }) {
  return (
    <header className="page-band">
      {field}
      <div className={field ? "min-w-0 basis-full" : "min-w-0"}>
        <h1 className="display text-[28px] leading-8 text-fg sm:text-[32px] sm:leading-9">{title}</h1>
        {description && <p className="mt-0.5 text-[13px] leading-5 text-fg-3">{description}</p>}
      </div>
      <div className="flex flex-wrap items-end gap-x-7 gap-y-2">
        <Figures items={meta} />
        {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

const present = (items?: MetaItem[]) => items?.filter((m) => m.value != null && m.value !== "" && m.value !== "—") ?? [];

/** Headline facts of a page: label above, value in the display cut. */
export function Figures({ items }: { items?: MetaItem[] }) {
  const facts = present(items);
  if (!facts.length) return null;
  return (
    <dl className="flex flex-wrap gap-x-7 gap-y-2">
      {facts.map((m) => (
        <div key={m.label} className="min-w-0">
          <dt className="text-[11px] leading-4 text-fg-3">{m.label}</dt>
          <dd className="num display text-[19px] font-bold leading-6 text-fg">{m.value}</dd>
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
