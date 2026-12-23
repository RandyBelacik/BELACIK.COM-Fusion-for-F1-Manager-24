"use client";

import { ImageDown } from "lucide-react";
import { lazy, Suspense } from "react";
import { Popover } from "@/components/ui/popover";
import type { Ground, Sheet } from "./export";

export type ChartTable = { head: string[]; rows: (string | number | null)[][] };
export type ExportProps = { title: string; draw: (ground: Ground, opts: { title: boolean; legend: boolean }) => Promise<Sheet> | Sheet; table?: () => ChartTable; defaultGround: "dark" | "light" };

/** The drawing of pictures is loaded when the menu opens: most visits never export. */
const ExportBody = lazy(() => import("./export-body").then((m) => ({ default: m.ExportBody })));

export function ExportMenu(props: ExportProps) {
  return (
    <Popover label="Export chart" icon={<ImageDown className="size-4" strokeWidth={1.75} />}>
      <Suspense fallback={<p className="text-xs text-fg-3">Opening…</p>}>
        <ExportBody {...props} />
      </Suspense>
    </Popover>
  );
}
