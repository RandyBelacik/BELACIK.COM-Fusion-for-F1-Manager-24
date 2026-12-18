import Link from "next/link";
import { SITE_NAV } from "@/components/layout/nav";
import { Wordmark } from "@/components/layout/wordmark";
import { buttonClass } from "@/components/ui/misc";

/** Header of the public site (landing, documentation, about). The app has its own header. */
export function SiteTopBar() {
  return (
    <header className="border-b border-[#3a3632] bg-band text-white">
      <div className="mx-auto flex h-[52px] max-w-[1200px] items-center gap-6 px-4 md:px-6">
        <Link href="/" className="shrink-0" aria-label="BELACIK.COM Fusion, home">
          <Wordmark tone="dark" />
        </Link>
        <nav aria-label="Site" className="hidden md:block">
          <ul className="flex gap-1">
            {SITE_NAV.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="px-3 py-2 text-[13px] text-white/70 transition-colors hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Link href="/dashboard" className={`${buttonClass("primary")} ml-auto`}>
          Open the app
        </Link>
      </div>
    </header>
  );
}
