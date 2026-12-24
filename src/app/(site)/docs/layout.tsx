import { Suspense } from "react";
import { DocsNav, DocsNavView } from "@/components/site/docs-nav";

/** Documentation: sidebar plus page. Wide pages (methodology) use the full content column. */
export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="land-in grid gap-x-16 gap-y-8 pb-24 pt-10 lg:grid-cols-[13rem_minmax(0,1fr)] lg:pt-20">
      <aside className="lg:sticky lg:top-10 lg:self-start">
        <Suspense fallback={<DocsNavView pathname="" />}>
          <DocsNav />
        </Suspense>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
