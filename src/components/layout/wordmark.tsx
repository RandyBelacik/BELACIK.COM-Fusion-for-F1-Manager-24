import clsx from "clsx";

/** Text wordmark. "Fusion" is the product; BELACIK.COM is the publisher. */
export function Wordmark({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={clsx("inline-flex items-baseline gap-1.5 whitespace-nowrap leading-none", className)}>
      <span className="text-[13px] font-bold tracking-[-0.01em] text-fg">
        BELACIK<span className="text-accent">.</span>COM
      </span>
      <span className="text-[13px] font-medium tracking-[-0.01em] text-fg-2">Fusion</span>
      {!compact && <span className="hidden text-xs text-fg-3 lg:inline">for F1 Manager 24</span>}
    </span>
  );
}
