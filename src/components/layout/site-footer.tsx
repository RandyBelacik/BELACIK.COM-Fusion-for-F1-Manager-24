import Link from "next/link";
import { Wordmark } from "./wordmark";

const REPO_URL = "https://github.com/RandyBelacik/BELACIK.COM-Fusion-for-F1-Manager-24";

export function SiteFooter() {
  const version = process.env.NEXT_PUBLIC_BUILD_VERSION || "0.1.dev";
  const sha = process.env.NEXT_PUBLIC_BUILD_SHA;
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-4 text-xs text-fg-3 md:px-6">
        <Wordmark compact />
        <span className="num" title={sha ? `Commit ${sha}` : undefined}>
          Build {version}
          {sha && <span className="text-fg-3/70"> · {sha}</span>}
        </span>
        <span className="hidden sm:inline">Not affiliated with Frontier Developments, Formula 1 or the FIA.</span>
        <span className="ml-auto flex gap-4">
          <Link href="/about" className="hover:text-fg">
            Methodology
          </Link>
          <a href={`${REPO_URL}/blob/main/MATURITNA_PRACA.md`} className="hover:text-fg">
            Maturitná práca
          </a>
          <a href={REPO_URL} className="hover:text-fg">
            Source
          </a>
        </span>
      </div>
    </footer>
  );
}
