import Image from "next/image";
import Link from "next/link";
import { CHANGELOG_URL, INSTAGRAM_URL, REPO_URL, THESIS_URL } from "./links";

const COLUMNS: { title: string; links: { label: string; href: string; external?: boolean }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Open the app", href: "/dashboard" },
      { label: "Import a save", href: "/data/import" },
      { label: "Analysis workspace", href: "/analysis" },
      { label: "Changelog", href: CHANGELOG_URL, external: true },
    ],
  },
  {
    title: "Documentation",
    links: [
      { label: "Getting started", href: "/docs" },
      { label: "Methodology", href: "/docs/methodology" },
      { label: "Data reference", href: "/docs/data" },
      { label: "Data explorer", href: "/docs/explorer" },
      { label: "Privacy and workspaces", href: "/docs#privacy" },
    ],
  },
  {
    title: "Project",
    links: [
      { label: "About the project", href: "/about" },
      { label: "Maturitná práca", href: THESIS_URL, external: true },
      { label: "GitHub", href: REPO_URL, external: true },
      { label: "Instagram", href: INSTAGRAM_URL, external: true },
    ],
  },
];

/** Footer of the public site: BELACIK.COM brand mark, link columns, legal line and build. */
export function SitePublicFooter() {
  const version = process.env.NEXT_PUBLIC_BUILD_VERSION || "0.1.dev";
  return (
    <footer data-theme="dark" className="mt-auto border-t border-line bg-band text-fg">
      <div className="mx-auto grid max-w-[1320px] gap-8 px-4 py-10 md:grid-cols-[1.3fr_repeat(3,1fr)] md:px-6">
        <div className="space-y-3">
          {/* The parent brand. Fusion is the product; BELACIK.COM is the label it is published under. */}
          <Image
            src="/brand/belacik-com-light.png"
            alt="BELACIK.COM"
            width={1466}
            height={147}
            unoptimized
            className="h-auto w-[176px]"
          />
          <p className="max-w-xs text-[13px] leading-5 text-fg-2">Fusion reads F1 Manager 24 career saves. It is a BELACIK.COM project.</p>
        </div>
        {COLUMNS.map((c) => (
          <nav key={c.title} aria-label={`${c.title} links`}>
            <h2 className="text-xs font-semibold text-fg">{c.title}</h2>
            <ul className="mt-3 space-y-2 text-[13px] text-fg-2">
              {c.links.map((l) => (
                <li key={l.label}>
                  {l.external ? (
                    <a href={l.href} className="hover:text-fg hover:underline" rel="noopener noreferrer" target="_blank">
                      {l.label}
                    </a>
                  ) : (
                    <Link href={l.href} className="hover:text-fg hover:underline">
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1320px] flex-wrap justify-between gap-2 px-4 py-4 text-xs text-fg-3 md:px-6">
          <span>© 2026 Randy Belacik. All rights reserved. Not affiliated with Frontier Developments, Formula 1 or the FIA.</span>
          <span className="num">Build {version}</span>
        </div>
      </div>
    </footer>
  );
}
