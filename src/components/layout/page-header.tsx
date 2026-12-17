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
  icon,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  meta?: MetaItem[];
  /** Optional right-hand visual, e.g. a team colour block or a headline number. */
  aside?: ReactNode;
  /** Section icon (lucide), shown in a chip tinted with the section colour. */
  icon?: ReactNode;
}) {
  const facts = meta?.filter((m) => m.value != null && m.value !== "" && m.value !== "—");
  return (
    <header className="title-band px-5 py-5 md:px-7 md:py-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          {icon && <span className="icon-chip mt-0.5 hidden size-11 sm:inline-flex [&>svg]:size-5">{icon}</span>}
          <div className="min-w-0">
            {eyebrow && <div className="mb-1 text-xs font-semibold text-[var(--section)]">{eyebrow}</div>}
            <h1 className="text-2xl font-extrabold tracking-[-0.02em] text-fg md:text-[30px] md:leading-9">{title}</h1>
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
        <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3 border-t border-line pt-3">
          {facts.map((m) => (
            <div key={m.label} className="min-w-0 border-l-2 border-[color-mix(in_oklab,var(--section)_35%,white)] pl-3">
              <dt className="text-[11px] font-medium text-fg-3">{m.label}</dt>
              <dd className="mt-0.5 text-[13px] font-semibold text-fg">{m.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
}
