import type { ReactNode } from "react";

export type MetaItem = { label: string; value: ReactNode };

/**
 * Page header: one compact block. A short context line (career, round) above a condensed title, facts set
 * inline on the right, actions last. No boxes, no icons; explanations belong in /docs.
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
    <header className="mb-5 border-b border-line pb-4">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          {eyebrow && <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-fg-3">{eyebrow}</div>}
          <h1 className="display text-[26px] font-semibold leading-8 text-fg">{title}</h1>
          {description && <p className="mt-1 max-w-3xl text-[13px] leading-5 text-fg-3">{description}</p>}
        </div>
        {(facts?.length || actions || aside) && (
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            {facts && facts.length > 0 && (
              <dl className="flex flex-wrap gap-x-6 gap-y-2">
                {facts.map((m) => (
                  <div key={m.label} className="min-w-0">
                    <dt className="text-[11px] text-fg-3">{m.label}</dt>
                    <dd className="num mt-0.5 text-[13px] font-medium text-fg">{m.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {aside}
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
        )}
      </div>
    </header>
  );
}
