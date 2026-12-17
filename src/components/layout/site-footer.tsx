import Link from "next/link";
import { ShortcutsButton } from "./command-menu";
import { Wordmark } from "./wordmark";

const REPO_URL = "https://github.com/RandyBelacik/BELACIK.COM-Fusion-for-F1-Manager-24";

export function SiteFooter() {
  const version = process.env.NEXT_PUBLIC_BUILD_VERSION || "0.1.dev";
  const sha = process.env.NEXT_PUBLIC_BUILD_SHA;
  return (
    <footer className="mt-8 border-t border-line bg-panel">
      <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-6 text-xs text-fg-3 sm:grid-cols-[1fr_auto] md:px-6">
        <div className="space-y-2">
          <Wordmark compact />
          <p className="max-w-xl">
            Career analytics for F1 Manager 24 saves. Practical part of a maturitná práca. Not affiliated with Frontier Developments, Formula 1 or the FIA.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <nav aria-label="Footer" className="flex gap-4 text-fg-2">
            <Link href="/about" className="hover:text-fg hover:underline">
              Methodology
            </Link>
            <a href={`${REPO_URL}/blob/main/MATURITNA_PRACA.md`} className="hover:text-fg hover:underline">
              Maturitná práca
            </a>
            <a href={REPO_URL} className="hover:text-fg hover:underline">
              Source code
            </a>
            <ShortcutsButton className="hover:text-fg hover:underline" />
          </nav>
          <span className="num" title={sha ? `Commit ${sha}` : undefined}>
            Build {version}
            {sha && <span className="ml-2 font-mono text-[11px] text-fg-3/80">{sha}</span>}
          </span>
        </div>
      </div>
    </footer>
  );
}
