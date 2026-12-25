import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AppRail, AppRailView, AppTopBar, AppTopBarView } from "@/components/layout/app-shell";
import { Deck } from "@/components/core/deck";
import { FollowMarks } from "@/components/layout/follow";
import { Lamp } from "@/components/layout/lamp";
import { DropSave } from "@/components/layout/drop-save";
import { Flight } from "@/components/layout/flight";
import { FixtureBanner } from "@/components/layout/fixture-banner";
import type { ContextSeason } from "@/components/layout/context-bar";
import { listSeals, resolveSeason } from "@/services/data";
import type { SealRace } from "@/lib/seal";
import { hasOperationsData, saveDates } from "@/services/extended";

/** Workspaces are private: crawlers may fetch a page, but never list it. */
export const metadata: Metadata = { robots: { index: false } };

/** Application chrome: dark workspace with a left rail, a breadcrumb/search bar and the demo-data notice. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-shell="app" className="flex min-h-dvh flex-1 bg-bg text-fg">
      <Lamp />
      <Suspense fallback={<AppRailView pathname="" />}>
        <Rail />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<AppTopBarView pathname="" />}>
          <TopBar />
        </Suspense>
        <main id="main" className="w-full flex-1 overflow-x-clip px-4 pb-10 pt-5 lg:px-6">
          {children}
        </main>
        <Suspense fallback={null}>
          <DropSave />
          <Flight />
        </Suspense>
        {/* Last in the column, stuck to the window: the console of the Core and the notice of the demo appear without moving the page. */}
        <div className="foot">
          <Suspense fallback={null}>
            <Foot />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

/** Whether the Operations pages have anything to show; on a database error the group stays as normal. */
async function operations(): Promise<boolean> {
  await connection();
  return hasOperationsData().catch(() => true);
}

async function Rail() {
  return <AppRail ops={await operations()} />;
}

async function TopBar() {
  const ops = await operations();
  // The page itself reports a database error; the bar then only loses its season picker.
  const [context, seals] = await Promise.all([seasonContext().catch(() => ({ seasons: [], current: "" })), listSeals().catch(() => new Map<number, SealRace[]>())]);
  return <AppTopBar ops={ops} context={{ ...context, seals: Object.fromEntries([...seals].slice(0, 8)) }} />;
}

async function Foot() {
  await connection();
  const context = await seasonContext().catch(() => null);
  return context && <><FollowMarks /><Deck {...context} /><FixtureBanner {...context} /></>;
}

async function seasonContext(): Promise<{ seasons: ContextSeason[]; current: string }> {
  const [{ view, all }, dates] = await Promise.all([resolveSeason(undefined), saveDates()]);
  return {
    current: view,
    seasons: all.map((s) => ({
      id: s.id,
      year: s.year,
      sourceId: s.sourceId,
      sourceName: s.sourceName,
      fixture: s.sourceKind === "dev_fixture",
      completed: s.completedRaces,
      total: s.totalRaces,
      asOf: dates.get(s.sourceId) ?? null,
    })),
  };
}
