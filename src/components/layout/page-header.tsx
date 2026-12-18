import type { ReactNode } from "react";

export type MetaItem = { label: string; value: ReactNode };

/**
 * Page title band. `meta` renders as a labelled facts row (instead of "A · B · C" strings),
 * values that are missing are dropped by the caller.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  meta,
  aside,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  meta?: MetaItem[];
  /** Optional right-hand visual, e.g. a team colour block or a headline number. */
  aside?: ReactNode;
  /** Accepted for compatibility; page titles carry no icon. */
  icon?: ReactNode;
}) {
  const facts = meta?.filter((m) => m.value != null && m.value !== "" && m.value !== "—");
  return (
    <header className="border-b border-line pb-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <div className="min-w-0">
            {eyebrow && <div className="mb-1 text-xs font-medium text-fg-3">{eyebrow}</div>}
            <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.01em] text-fg md:text-2xl">{title}</h1>
            {description && <p className="mt-1.5 max-w-3xl text-[13px] leading-5 text-fg-2">{description}</p>}
          </div>
        </div>
        {(actions || aside) && (
          <div className="flex flex-wrap items-center gap-2">
            {aside}
            {actions}
          </div>
        )}
      </div>
      {facts && facts.length > 0 && (
        <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
          {facts.map((m) => (
            <div key={m.label} className="min-w-0">
              <dt className="text-[11px] font-medium text-fg-3">{m.label}</dt>
              <dd className="mt-0.5 text-[13px] font-semibold text-fg">{m.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
}
