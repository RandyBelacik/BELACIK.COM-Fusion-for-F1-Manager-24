"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { REPO_URL } from "./links";

export const DOCS_PAGES = [
  { href: "/docs", label: "Getting started" },
  { href: "/docs/methodology", label: "Methodology" },
  { href: "/docs/data", label: "Data reference" },
  { href: "/docs/explorer", label: "Data explorer" },
];

/** Sidebar of the documentation. Render inside <Suspense>. */
export function DocsNav() {
  return <DocsNavView pathname={usePathname()} />;
}

export function DocsNavView({ pathname }: { pathname: string }) {
  return (
    <>
      <div className="max-lg:hidden">
        <Links pathname={pathname} />
      </div>
      {/* On phones and tablets the page itself comes first. */}
      <details className="border-y border-line py-2 text-[0.8125rem] lg:hidden">
        <summary className="cursor-pointer font-semibold">Documentation pages</summary>
        <div className="pt-3">
          <Links pathname={pathname} />
        </div>
      </details>
    </>
  );
}

function Links({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Documentation pages" className="text-[0.8125rem]">
      <div className="mb-2 text-xs font-semibold text-fg max-lg:hidden">Documentation</div>
      <ul className="border-l border-line">
        {DOCS_PAGES.map((p) => {
          const here = pathname === p.href;
          return (
            <li key={p.href}>
              <Link
                href={p.href}
                aria-current={here ? "page" : undefined}
                className={clsx("-ml-px block border-l-2 py-1.5 pl-3 transition-colors", here ? "border-accent font-medium text-fg" : "border-transparent text-fg-2 hover:text-fg")}
              >
                {p.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mb-2 mt-6 text-xs font-semibold text-fg">In the repository</div>
      <ul className="space-y-1.5 text-fg-2">
        {[
          ["Save format", "docs/SAVE_FORMAT.md"],
          ["Data dictionary", "docs/DATA_DICTIONARY.md"],
          ["Career snapshots", "docs/SNAPSHOTS.md"],
          ["Database design", "docs/DATABASE_DESIGN.md"],
          ["System architecture", "docs/SYSTEM_ARCHITECTURE.md"],
          ["Known limitations", "docs/KNOWN_LIMITATIONS.md"],
        ].map(([label, path]) => (
          <li key={path}>
            <a href={`${REPO_URL}/blob/main/${path}`} target="_blank" rel="noopener noreferrer" className="hover:text-fg hover:underline">
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
