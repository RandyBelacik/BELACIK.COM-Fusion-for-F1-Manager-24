import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { onLight } from "@/lib/color";

export function TeamSwatch({ color, className }: { color: string | null; className?: string }) {
  return <span aria-hidden className={clsx("inline-block h-3.5 w-1 shrink-0 rounded-full", className)} style={{ background: onLight(color) }} />;
}

/** P1–P3 get medal tints; everything else neutral. */
export function PositionCell({ position }: { position: number | null }) {
  if (position == null) return <span className="text-fg-3">—</span>;
  const tone = position === 1 ? "text-gold" : position === 2 ? "text-silver" : position === 3 ? "text-bronze" : "text-fg";
  return <span className={clsx("num font-medium", tone)}>{position}</span>;
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && <div className="mb-3 text-fg-3">{icon}</div>}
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
  variant?: "primary" | "secondary" | "ghost";
}) {
  return <Link {...props} className={clsx(buttonClass(variant), className)} />;
}

export function buttonClass(variant: "primary" | "secondary" | "ghost" = "secondary") {
  return clsx(
    "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    variant === "primary" && "bg-accent text-white hover:bg-accent/90",
    variant === "secondary" && "border border-line-strong bg-panel text-fg hover:bg-elevated",
    variant === "ghost" && "text-fg-2 hover:bg-elevated hover:text-fg",
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton", className)} aria-hidden />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading">
      <Skeleton className="h-[74px] w-full" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-72 lg:col-span-2" />
        <Skeleton className="h-72" />
      </div>
      <Skeleton className="h-64 w-full" />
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
