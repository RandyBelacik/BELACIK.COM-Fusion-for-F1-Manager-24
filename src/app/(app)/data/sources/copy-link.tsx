"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "@/components/ui/misc";

/** Shows the private workspace link with a copy button. */
export function CopyLink({ href }: { href: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <code className="min-w-0 truncate border-b border-line-strong py-1.5 font-mono text-[0.9375rem] text-fg">{href}</code>
      <button
        type="button"
        className={buttonClass("secondary")}
        onClick={async () => {
          await navigator.clipboard.writeText(href);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
