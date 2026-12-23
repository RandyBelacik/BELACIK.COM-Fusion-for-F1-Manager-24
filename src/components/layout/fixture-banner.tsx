"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { withoutContext } from "@/lib/context";
import type { ContextSeason } from "./context-bar";
import { useCurrentSeason } from "./season-in-view";

/** Notice at the lower edge of every page that shows the fictional demo career. Other careers are not called into question. */
export function FixtureBanner({ seasons, current }: { seasons: ContextSeason[]; current: number | null }) {
  const shown = useCurrentSeason() ?? current;
  const pathname = usePathname();
  const season = seasons.find((s) => s.id === shown) ?? seasons.find((s) => s.id === current) ?? seasons[0];
  if (!season?.fixture || withoutContext(pathname)) return null;
  return (
    <aside aria-label="Demo career" className="fixture-note no-print sticky bottom-0 z-20">
      <p className="border-t border-warn/50 bg-panel px-4 py-1.5 text-xs text-fg-2 lg:px-6">
        <span className="font-medium text-warn">Demo career.</span> Every name and result here is fictional.{" "}
        <Link href="/data/sources" className="link">
          Remove it
        </Link>
      </p>
    </aside>
  );
}
