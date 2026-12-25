import clsx from "clsx";
import type { ReactNode } from "react";
import { PanelTools } from "@/components/charts/panel-tools";

export type PanelLevel = "primary" | "secondary" | "bare" | "well";

/**
 * A titled part of a page. `primary` is the answer to the page's question (one per page), `secondary` everything
 * that supports it, `bare` has no rule or box, `well` holds plots and raw data. `subtitle` carries scope or unit
 * only ("2028, main races"); `source` says where the numbers come from.
 */
export function Panel({
  title,
  subtitle,
  actions,
  source,
  children,
  className,
  bodyClassName,
  flush,
  level = "secondary",
  id,
  chart,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** Provenance line: stored or calculated, sample, date of the state. */
  source?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Remove body padding (tables run edge to edge). */
  flush?: boolean;
  level?: PanelLevel;
  id?: string;
  /** The panel shows a chart made of rows: adds its look and export. The text names it in stored settings. */
  chart?: string | { id: string; marks: boolean };
}) {
  const tools = chart && typeof title === "string" ? <PanelTools {...(typeof chart === "string" ? { id: chart } : chart)} title={title} subtitle={typeof subtitle === "string" ? subtitle : undefined} /> : null;
  return (
    <section
      id={id}
      className={clsx(
        "flex min-w-0 scroll-mt-14 flex-col",
        level === "primary" && "panel-primary",
        level === "secondary" && "panel-secondary",
        level === "well" && "panel-well",
        className,
      )}
    >
      {(title || actions) && <PanelHeading title={title} subtitle={subtitle} actions={tools ? <>{actions}{tools}</> : actions}/>}
      <div data-panel-body className={clsx("min-w-0 flex-1", !flush && "pb-2 pt-1", !flush && !title && !actions && "pt-4", level === "well" && !flush && "px-3 pb-3", bodyClassName)}>{children}</div>
      {source && <p className={clsx("max-w-[52rem] pb-2 pt-2.5 text-[0.6875rem] leading-4 text-fg-3", level === "well" && "px-3")}>{source}</p>}
    </section>
  );
}

export function PanelHeading({ title, subtitle, actions }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-2 pt-3.5">
      <div className="flex min-w-0 flex-1 basis-44 flex-wrap items-baseline gap-x-2.5">
        {title && <h2 className="panel-title">{title}</h2>}
        {subtitle && <p className="text-xs text-fg-3">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
