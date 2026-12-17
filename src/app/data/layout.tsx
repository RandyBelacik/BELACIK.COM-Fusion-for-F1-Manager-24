import { Suspense } from "react";
import { SubNav, SubNavView } from "@/components/layout/sub-nav";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<SubNavView section="/data" pathname="" />}>
        <SubNav section="/data" />
      </Suspense>
      {children}
    </>
  );
}
