import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { teamColor } from "@/lib/color";

export function TeamSwatch({ color, className }: { color: string | null; className?: string }) {
  return <span aria-hidden className={clsx("inline-block h-3.5 w-1 shrink-0 rounded-full", className)} style={{ background: teamColor(color) }} />;
}

/** Filled medal chip for P1–P3 (timing-screen convention); the fill also tells P2 apart from plain text. */
export function podiumChip(position: number | null | undefined): string | null {
  if (position == null || position > 3) return null;
  return clsx(
    "num inline-grid h-5 min-w-5 place-items-center rounded-sm px-1 font-semibold leading-none text-bg",
    position === 1 ? "bg-gold" : position === 2 ? "bg-silver" : "bg-bronze",
  );
}

/** P1–P3 as medal chips; other positions recede, so the podium reads at a glance. */
export function PositionCell({ position }: { position: number | null }) {
  if (position == null) return <span className="text-fg-3">—</span>;
  const chip = podiumChip(position);
  return chip ? <span className={chip}>{position}</span> : <span className="num font-medium text-fg-3">{position}</span>;
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && <div className="mb-3 text-fg-3 [&>svg]:size-5 [&>svg]:stroke-[1.75]">{icon}</div>}
      <h3 className="text-sm font-semibold">{title}</h3>
      {children && <div className="mt-1 max-w-md text-[13px] text-fg-2">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ButtonLink({
  variant = "secondary",
  className,
  ...props
}: ComponentProps<typeof Link> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  return <Link {...props} className={clsx(buttonClass(variant), className)} />;
}

/**
 * Buttons: 32 px, 4 px radius, no motion. Disabled is a neutral fill (never a faded accent); danger is for
 * destructive actions only.
 */
export function buttonClass(variant: "primary" | "secondary" | "ghost" | "danger" = "secondary", size: "sm" | "md" = "md") {
  return clsx(
    "inline-flex shrink-0 items-center justify-center gap-1.5 rounded font-medium transition-colors duration-100",
    "disabled:cursor-not-allowed disabled:border-transparent disabled:bg-elevated disabled:text-fg-disabled",
    size === "md" ? "h-8 px-3 text-[13px]" : "h-7 px-2.5 text-xs",
    variant === "primary" && "bg-accent-fill text-white hover:bg-accent-fill-hover",
    variant === "secondary" && "border border-line-strong bg-elevated text-fg hover:border-control",
    variant === "ghost" && "text-fg-2 hover:bg-elevated hover:text-fg",
    variant === "danger" && "border border-neg/50 text-neg hover:bg-neg/10",
  );
}

export function Skeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div className={clsx("skeleton", className)} style={style} aria-hidden />;
}

/** Loading state shaped like a page: header, figures row and two panes with table rows. */
export function PageSkeleton() {
  const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => (
      <div key={i} className="flex items-center gap-3 border-t border-line px-4 py-2.5">
        <Skeleton className="h-3 w-5" />
        <Skeleton className="h-3 w-1" />
        <Skeleton className="h-3" style={{ width: `${38 - ((i * 7) % 18)}%` }} />
        <Skeleton className="ml-auto h-3 w-10" />
      </div>
    ));
  return (
    <div className="space-y-4" role="status" aria-label="Loading">
      <div className="flex items-center gap-4 border-b border-line pb-4">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-72 max-w-full" />
        </div>
      </div>
      <div className="panel grid grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2 border-line px-4 py-3 [&+&]:border-l">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-16" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="panel overflow-hidden lg:col-span-2">
          <div className="px-4 py-3.5">
            <Skeleton className="h-3.5 w-40" />
          </div>
          {rows(8)}
        </div>
        <div className="panel overflow-hidden">
          <div className="px-4 py-3.5">
            <Skeleton className="h-3.5 w-28" />
          </div>
          {rows(8)}
        </div>
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export function TableWrap({ children, maxHeight }: { children: ReactNode; maxHeight?: number }) {
  return (
    <div className="overflow-x-auto" style={maxHeight ? { maxHeight, overflowY: "auto" } : undefined}>
      {children}
    </div>
  );
}

export function Explain({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-xs leading-5 text-fg-3">{children}</p>;
}
