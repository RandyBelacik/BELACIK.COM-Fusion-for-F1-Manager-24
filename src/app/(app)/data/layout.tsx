import { Suspense } from "react";
import { SubNav, SubNavView } from "@/components/layout/sub-nav";

/** Section tabs for the "data" group (see components/layout/nav.ts). */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<SubNavView group="data" pathname="" />}>
        <SubNav group="data" />
      </Suspense>
      {children}
    </>
  );
}
