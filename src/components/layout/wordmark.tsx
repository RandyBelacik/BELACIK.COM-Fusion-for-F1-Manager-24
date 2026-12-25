import clsx from "clsx";

/**
 * The brand is the product name set in type; there is no logo symbol. The cuts follow the supplied lockup, which is
 * unreadable at this size: "BELACIK" in heavy italic, ".COM" in light italic, "Fusion" upright in the brand colour.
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
        size === "lg" ? "text-[1.125rem]" : "text-[0.9375rem]",
        dark ? "text-white" : "text-fg",
        className,
      )}
    >
      <span className="brand-cut">
        BELACIK<span className="font-light">.COM</span>
      </span>{" "}
      <span className="font-semibold text-brand">Fusion</span>{" "}
      {!compact && (
        <span className={clsx("ml-1.5 hidden border-l pl-2.5 text-xs lg:inline", dark ? "border-white/20 text-white/50" : "border-line-strong text-fg-3")}>
          for F1 Manager 24
        </span>
      )}
    </span>
  );
}
