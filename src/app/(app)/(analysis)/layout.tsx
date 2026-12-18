import { Suspense } from "react";
import { SubNav, SubNavView } from "@/components/layout/sub-nav";

/** Section tabs for the "analysis" group (see components/layout/nav.ts). */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<SubNavView group="analysis" pathname="" />}>
        <SubNav group="analysis" />
      </Suspense>
      {children}
    </>
  );
}
