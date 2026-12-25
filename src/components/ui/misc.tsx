import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { teamColor } from "@/lib/color";
import { FitBox } from "./fit-box";

export function TeamSwatch({ color, className }: { color: string | null; className?: string }) {
  return <span aria-hidden className={clsx("swatch inline-block h-3.5 w-1 shrink-0 rounded-full", className)} style={{ background: teamColor(color) }} />;
}

/** A driver or constructor with its team tick: the same height and baseline in every table and list. */
export function EntityLink({ href, color, children, className, sub }: { href: string; color?: string | null; children: ReactNode; className?: string; sub?: ReactNode }) {
  return (
    <Link href={href} className={clsx("flex min-w-0 items-center gap-2 hover:text-accent", className)}>
      {color !== undefined && <TeamSwatch color={color} />}
      <span className="truncate">{children}</span>
      {sub && <span className="shrink-0 text-xs text-fg-3">{sub}</span>}
    </Link>
  );
}

/** Filled medal chip for P1–P3 (timing-screen convention); the fill also tells P2 apart from plain text. */
export function podiumChip(position: number | null | undefined): string | null {
  if (position == null || position > 3) return null;
  return clsx(
    "chip num inline-grid h-5 min-w-5 place-items-center rounded-sm px-1 font-semibold leading-none text-[#0a0508]",
    position === 1 ? "bg-medal-1" : position === 2 ? "bg-medal-2" : "bg-medal-3",
  );
}

/** P1–P3 as medal chips; other positions recede, so the podium reads at a glance. */
export function PositionCell({ position }: { position: number | null }) {
  if (position == null) return <span className="text-fg-3">—</span>;
  const chip = podiumChip(position);
  return chip ? <span className={chip}>{position}</span> : <span className="num font-medium text-fg-3">{position}</span>;
}

/** Why there is nothing here, and one way on. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-[var(--inset,0.75rem)] py-4">
      <div className="min-w-0 max-w-2xl">
        <h3 className="text-[0.8125rem] font-semibold">{title}</h3>
        {children && <div className="mt-0.5 text-[0.8125rem] text-fg-2">{children}</div>}
      </div>
      {action}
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
    size === "md" ? "h-8 px-3 text-[0.8125rem]" : "h-7 px-2.5 text-xs",
    variant === "primary" && "bg-plate font-semibold text-plate-ink hover:bg-plate-hover",
    variant === "secondary" && "border border-line-strong bg-elevated text-fg hover:border-fg-3",
    variant === "ghost" && "text-fg-2 hover:bg-elevated hover:text-fg",
    variant === "danger" && "border border-neg/50 text-neg hover:bg-neg/10",
  );
}

export function Skeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div className={clsx("skeleton", className)} style={style} aria-hidden />;
}

/** Loading state shaped like a page: its opening with a title, one large object, two supporting tables. */
export function PageSkeleton({ bare }: { /** The page opens without a picture. */ bare?: boolean } = {}) {
  const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => (
      <div key={i} className="flex h-7 items-center gap-3 border-b border-line">
        <Skeleton className="h-2.5 w-5" />
        <Skeleton className="h-2.5" style={{ width: `${38 - ((i * 7) % 18)}%` }} />
        <Skeleton className="ml-auto h-2.5 w-10" />
      </div>
    ));
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      <div className={clsx("stage is-wait", bare && "is-bare")}>
        <div className="stage-copy">
          <Skeleton className="mb-4 h-2.5 w-40" />
          <Skeleton className="h-14 w-[26rem] max-w-full sm:h-20" />
        </div>
      </div>
      <div className="panel-primary">
        <div className="pb-3 pt-4">
          <Skeleton className="h-5 w-56" />
        </div>
        {rows(10)}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="panel-secondary">
            <div className="pb-3 pt-4">
              <Skeleton className="h-4 w-36" />
            </div>
            {rows(6)}
          </div>
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/** Scroll container of a plain table. `relative` keeps visually hidden text inside it, so the page never scrolls sideways. */
export function TableWrap({ children, maxHeight, label }: { children: ReactNode; maxHeight?: number; label?: string }) {
  return (
    <FitBox data-scroll className="cq relative overflow-x-auto" style={maxHeight ? { maxHeight, overflowY: "auto" } : undefined} still={!!maxHeight} {...(label ? { tabIndex: 0, role: "region", "aria-label": label } : {})}>
      {children}
    </FitBox>
  );
}

export function Explain({ children }: { children: ReactNode }) {
  return <p className="mt-2 max-w-4xl text-xs leading-5 text-fg-3">{children}</p>;
}
