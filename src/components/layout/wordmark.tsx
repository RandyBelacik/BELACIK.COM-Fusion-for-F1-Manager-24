import clsx from "clsx";

/**
 * The brand is the product name set in type; there is no logo symbol. "BELACIK.COM" is semibold with
 * slightly open tracking, "Fusion" regular weight, and the dot in brand red is the only accent.
 */
export function Wordmark({
  className,
  compact,
  tone = "light",
  size = "md",
}: {
  className?: string;
  compact?: boolean;
  tone?: "light" | "dark";
  size?: "md" | "lg";
}) {
  const dark = tone === "dark";
  return (
    <span
      className={clsx(
        "inline-flex items-baseline gap-[0.32em] whitespace-nowrap leading-none",
        size === "lg" ? "text-[18px]" : "text-[15px]",
        dark ? "text-white" : "text-fg",
        className,
      )}
    >
      <span className="font-semibold tracking-[0.02em]">
        BELACIK<span className="text-brand">.</span>COM
      </span>
      <span className="font-normal">Fusion</span>
      {!compact && (
        <span className={clsx("ml-1.5 hidden border-l pl-2.5 text-xs lg:inline", dark ? "border-white/20 text-white/50" : "border-line-strong text-fg-3")}>
          for F1 Manager 24
        </span>
      )}
    </span>
  );
}
