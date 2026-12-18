import clsx from "clsx";
import type { ReactNode } from "react";

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClassName,
  flush,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Remove body padding (tables run edge to edge). */
  flush?: boolean;
}) {
  return (
    <section className={clsx("panel flex min-w-0 flex-col", className)}>
      {(title || actions) && (
        <div className="flex min-h-10 items-center justify-between gap-3 border-b border-line px-4 py-2">
          <div className="flex min-w-0 items-start">
            <div className="min-w-0">
              {title && <h2 className="truncate text-[13px] font-semibold">{title}</h2>}
              {subtitle && <p className="text-xs text-fg-3 sm:truncate">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={clsx("min-w-0 flex-1", !flush && "p-4", bodyClassName)}>{children}</div>
    </section>
  );
}
