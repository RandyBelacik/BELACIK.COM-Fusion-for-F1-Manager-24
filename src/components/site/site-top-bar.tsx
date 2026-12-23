import Link from "next/link";
import { SITE_NAV } from "@/components/layout/nav";
import { Wordmark } from "@/components/layout/wordmark";
import { buttonClass } from "@/components/ui/misc";

/** Header of the public site (landing, documentation, about): dark like the application, the name in type, one action. */
export function SiteTopBar() {
  return (
    <header data-theme="dark" className="no-print border-b border-line bg-bg text-fg">
      <div className="mx-auto flex h-14 max-w-[1320px] items-center gap-6 px-4 md:px-6">
        <Link href="/" className="shrink-0">
          <Wordmark />
        </Link>
        <nav aria-label="Site" className="max-md:hidden">
          <ul className="flex gap-1">
            {SITE_NAV.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="px-3 py-2 text-[13px] text-fg-2 transition-colors hover:text-fg">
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
      <nav aria-label="Site" className="border-t border-line md:hidden">
        <ul className="flex px-1">
          {SITE_NAV.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="flex h-10 items-center px-3 text-[13px] text-fg-2 hover:text-fg">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
