import { Suspense } from "react";
import { SubNav, SubNavView } from "@/components/layout/sub-nav";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<SubNavView section="/compare" pathname="" />}>
        <SubNav section="/compare" />
      </Suspense>
      {children}
    </>
  );
}
