import clsx from "clsx";

/** Text wordmark. "Fusion" is the product; BELACIK.COM is the publisher. */
export function Wordmark({ className, compact, tone = "light" }: { className?: string; compact?: boolean; tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  return (
    <span className={clsx("inline-flex items-center gap-2 whitespace-nowrap leading-none", className)}>
      <LogoMark />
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

/** Product mark: a slanted "F" on a brand-red tile (same drawing as src/app/icon.svg). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={clsx("size-[18px] shrink-0", className)}>
      <rect width="32" height="32" rx="7" fill="#c74634" />
      <path d="M32 0v25a7 7 0 0 1-7 7H0z" fill="#000" opacity=".12" />
      <path d="M12.2 7.5h13.3l-1.4 4H16l-.95 2.8h7.4l-1.4 4h-7.4L11.4 24.5H7z" fill="#fff" />
    </svg>
  );
}
