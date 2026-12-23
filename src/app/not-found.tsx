import Link from "next/link";
import { SiteTopBar } from "@/components/site/site-top-bar";

const LINKS = [
  { href: "/", label: "Product home" },
  { href: "/core", label: "The Core" },
  { href: "/dashboard", label: "Championship overview" },
  { href: "/drivers", label: "Drivers" },
  { href: "/docs", label: "Documentation" },
];

/** Global 404: plain page with the public header (it can be reached from any URL). */
export default function NotFound() {
  return (
    <div data-theme="dark" className="flex min-h-dvh flex-1 flex-col bg-bg text-fg">
      <SiteTopBar />
      <main id="main" className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-16 md:px-6">
        <p className="num text-[13px] font-medium text-fg-3">404</p>
        <h1 className="display mt-1 text-[40px] leading-none">Nothing at this address</h1>
        <p className="mt-2 max-w-xl text-[15px] leading-6 text-fg-2">
          The address does not exist, or the record belongs to a career that was removed or to another workspace.
        </p>
        <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[14px]">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="link">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
