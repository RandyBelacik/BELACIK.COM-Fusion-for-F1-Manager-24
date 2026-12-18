"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { REPO_URL } from "./links";

export const DOCS_PAGES = [
  { href: "/docs", label: "Getting started" },
  { href: "/docs/methodology", label: "Methodology" },
  { href: "/docs/data", label: "Data reference" },
];

/** Sidebar of the documentation. Render inside <Suspense>. */
export function DocsNav() {
  return <DocsNavView pathname={usePathname()} />;
}

export function DocsNavView({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Documentation" className="text-[13px]">
      <div className="mb-2 text-xs font-semibold text-fg">Documentation</div>
      <ul className="border-l border-line">
        {DOCS_PAGES.map((p) => {
          const here = pathname === p.href;
          return (
            <li key={p.href}>
              <Link
                href={p.href}
                aria-current={here ? "page" : undefined}
                className={clsx("-ml-px block border-l-2 py-1.5 pl-3", here ? "border-fg font-medium text-fg" : "border-transparent text-fg-2 hover:text-fg")}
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
          ["Data extraction", "docs/DATA_EXTRACTION.md"],
          ["Data inventory", "docs/DATA_INVENTORY.md"],
          ["Known limitations", "docs/KNOWN_LIMITATIONS.md"],
          ["System architecture", "docs/SYSTEM_ARCHITECTURE.md"],
          ["Research", "docs/research/motorsport-software-analysis.md"],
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
