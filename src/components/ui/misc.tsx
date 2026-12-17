import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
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
      {icon && (
        <div className="relative mb-4">
          <div
            aria-hidden
            className="absolute -inset-3 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--section)_14%,transparent),transparent)]"
          />
          <div className="icon-chip relative size-14 rounded-full [&>svg]:size-7">{icon}</div>
        </div>
      )}
      <h3 className="text-[15px] font-bold tracking-[-0.01em]">{title}</h3>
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
    "inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-semibold transition-[background-color,border-color,box-shadow,transform,filter] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
    variant === "primary" &&
      "bg-[linear-gradient(180deg,#167fa6,#0e7297)] text-white shadow-[0_1px_2px_rgb(14_114_151/0.35),inset_0_1px_0_rgb(255_255_255/0.15)] hover:brightness-110",
    variant === "secondary" && "border border-line-strong bg-panel text-fg shadow-[0_1px_1px_rgb(22_21_19/0.04)] hover:border-fg-3 hover:bg-[#fbfaf9]",
    variant === "ghost" && "text-fg-2 hover:bg-elevated hover:text-fg",
  );
}

export function Skeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div className={clsx("skeleton", className)} style={style} aria-hidden />;
}

/** Loading state shaped like a page: title band, KPI row and two panels with table rows. */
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
      <div className="title-band flex items-center gap-4 px-5 py-6 md:px-7">
        <Skeleton className="hidden size-11 sm:block" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-72 max-w-full" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="panel flex gap-3 p-4">
            <Skeleton className="size-9 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-6 w-16" />
            </div>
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
