import { connection } from "next/server";
import { Suspense } from "react";
import { AppRail, AppRailView, AppTopBar, AppTopBarView } from "@/components/layout/app-shell";
import { FixtureBanner } from "@/components/layout/fixture-banner";
import { hasOperationsData } from "@/services/extended";

/** Application chrome: dark workspace with a left rail, a breadcrumb/search bar and the demo-data notice. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-theme="dark" data-shell="app" className="flex min-h-dvh flex-1 bg-bg text-fg">
      <Suspense fallback={<AppRailView pathname="" />}>
        <Rail />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<AppTopBarView pathname="" />}>
          <TopBar />
        </Suspense>
        <Suspense fallback={null}>
          <FixtureBanner />
        </Suspense>
        <main id="main" className="w-full flex-1 px-4 pb-10 pt-5 lg:px-6">
          {children}
        </main>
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
  return <AppTopBar ops={await operations()} />;
}
