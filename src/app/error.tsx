"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { buttonClass } from "@/components/ui/misc";

/** Shown for unexpected server errors. No stack trace or internal message is displayed. */
export default function ErrorPage({ reset, error }: { reset: () => void; error: Error & { digest?: string } }) {
  return (
    <section className="hero px-6 py-12 md:px-12 md:py-16" style={{ ["--hero-glow" as string]: "#c2341f" }}>
      <div className="max-w-xl">
        <div className="text-xs font-medium text-white/60">Unexpected error</div>
        <h1 className="mt-2 text-[32px] font-extrabold leading-tight tracking-[-0.03em] md:text-[40px]">Something went wrong.</h1>
        <p className="mt-3 text-[15px] leading-6 text-white/75">The page could not be loaded. If the database is not configured, check DATABASE_URL.</p>
        {error.digest && <p className="mt-2 font-mono text-xs text-white/55">Reference: {error.digest}</p>}
        <div className="mt-6 flex flex-wrap gap-2">
          <button type="button" onClick={reset} className={buttonClass("primary")}>
            <RotateCcw className="size-4" aria-hidden /> Try again
          </button>
          <Link href="/dashboard" className="glass inline-flex h-9 items-center px-3.5 text-sm font-medium transition-colors hover:bg-white/15">
            Back to the overview
          </Link>
        </div>
      </div>
    </section>
  );
}
