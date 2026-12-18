"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { buttonClass } from "@/components/ui/misc";

/** Shown for unexpected server errors. No stack trace or internal message is displayed. */
export default function ErrorPage({ reset, error }: { reset: () => void; error: Error & { digest?: string } }) {
  return (
    <section className="py-10">
      <p className="text-[13px] font-medium text-neg">Unexpected error</p>
      <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.01em]">The page could not be loaded</h1>
      <p className="mt-2 max-w-xl text-[14px] leading-6 text-fg-2">Try again in a moment. If you run Fusion yourself, check that DATABASE_URL is set.</p>
      {error.digest && <p className="mt-2 font-mono text-xs text-fg-3">Reference: {error.digest}</p>}
      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" onClick={reset} className={buttonClass("primary")}>
          <RotateCcw className="size-4" strokeWidth={1.75} aria-hidden /> Try again
        </button>
        <Link href="/dashboard" className={buttonClass("secondary")}>
          Championship overview
        </Link>
      </div>
    </section>
  );
}
