import { Suspense } from "react";
import { DocsNav, DocsNavView } from "@/components/site/docs-nav";

/** Documentation: sidebar plus page. Wide pages (methodology) use the full content column. */
export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-[1200px] gap-8 px-4 py-8 md:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-6 lg:self-start">
        <Suspense fallback={<DocsNavView pathname="" />}>
          <DocsNav />
        </Suspense>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
