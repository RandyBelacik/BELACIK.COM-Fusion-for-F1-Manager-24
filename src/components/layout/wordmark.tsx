import clsx from "clsx";

/** Text wordmark. "Fusion" is the product; BELACIK.COM is the publisher. */
export function Wordmark({ className, compact, tone = "light" }: { className?: string; compact?: boolean; tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  return (
    <span className={clsx("inline-flex items-center gap-2 whitespace-nowrap leading-none", className)}>
      <span aria-hidden className="block size-2.5 rounded-[1px] bg-brand" />
      <span className={clsx("text-[14px] font-extrabold tracking-[-0.01em]", dark ? "text-white" : "text-fg")}>BELACIK.COM</span>
      <span className={clsx("text-[14px] font-medium tracking-[-0.01em]", dark ? "text-white/80" : "text-fg-2")}>Fusion</span>
      {!compact && (
        <span className={clsx("hidden border-l pl-2 text-xs lg:inline", dark ? "border-white/20 text-white/55" : "border-line-strong text-fg-3")}>
          F1 Manager 24
        </span>
      )}
    </span>
  );
}
