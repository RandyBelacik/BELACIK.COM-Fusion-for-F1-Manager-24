import { Suspense } from "react";
import { FixtureBanner } from "@/components/layout/fixture-banner";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader, SiteHeaderView } from "@/components/layout/site-header";

/** Application chrome: product header with navigation and search, fixture banner, compact footer. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<SiteHeaderView pathname="" />}>
        <SiteHeader />
      </Suspense>
      <Suspense fallback={null}>
        <FixtureBanner />
      </Suspense>
      <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 md:px-6 md:py-8">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
