"use client";

import { Printer } from "lucide-react";
import { buttonClass } from "@/components/ui/misc";

export function PrintButton() {
  return (
    <button type="button" className={buttonClass("primary")} onClick={() => window.print()}>
      <Printer className="size-4" strokeWidth={1.75} aria-hidden /> Print or save as PDF
    </button>
  );
}
