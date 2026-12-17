"use client";

import { buttonClass, EmptyState } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";

/** Shown for unexpected server errors. No stack trace or internal message is displayed. */
export default function ErrorPage({ reset, error }: { reset: () => void; error: Error & { digest?: string } }) {
  return (
    <Panel>
      <EmptyState
        title="Something went wrong"
        action={
          <button type="button" onClick={reset} className={buttonClass("secondary")}>
            Try again
          </button>
        }
      >
        <p>The page could not be loaded. If the database is not configured, check DATABASE_URL.</p>
        {error.digest && <p className="mt-1 font-mono text-xs text-fg-3">Reference: {error.digest}</p>}
      </EmptyState>
    </Panel>
  );
}
