import Link from "next/link";
import { REPO_URL } from "@/components/site/links";
import { ShortcutsButton } from "./command-menu";

/** Compact application footer: build, documentation and project links. The public site has its own footer. */
export function SiteFooter() {
  const version = process.env.NEXT_PUBLIC_BUILD_VERSION || "0.1.dev";
  const sha = process.env.NEXT_PUBLIC_BUILD_SHA;
  return (
    <footer className="mt-8 border-t border-line bg-panel">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 text-xs text-fg-3 md:px-6">
        <span>
          BELACIK.COM Fusion · <span className="num" title={sha ? `Commit ${sha}` : undefined}>Build {version}</span>
          {sha && <span className="ml-2 font-mono text-[11px] text-fg-3/80">{sha}</span>}
        </span>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-4 gap-y-1 text-fg-2">
          <Link href="/" className="hover:text-fg hover:underline">
            Product home
          </Link>
          <Link href="/docs" className="hover:text-fg hover:underline">
            Documentation
          </Link>
          <Link href="/docs/methodology" className="hover:text-fg hover:underline">
            Methodology
          </Link>
          <Link href="/about" className="hover:text-fg hover:underline">
            About
          </Link>
          <a href={REPO_URL} className="hover:text-fg hover:underline">
            Source code
          </a>
          <ShortcutsButton className="hover:text-fg hover:underline" />
        </nav>
      </div>
    </footer>
  );
}
