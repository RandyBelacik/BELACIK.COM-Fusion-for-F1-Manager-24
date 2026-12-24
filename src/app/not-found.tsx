import Link from "next/link";
import { ColdLight } from "@/components/stage/cold-light";
import { Stage } from "@/components/stage/stage";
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
      <main id="main" className="w-full flex-1 overflow-x-clip px-4 pt-16 lg:px-6">
        <Stage
          tall
          title="Nothing at this address"
          kicker="404"
          art={<ColdLight lost />}
          description="The address does not exist, or the record belongs to a career that was removed or to another workspace."
          actions={<ul className="flex flex-wrap gap-x-6 gap-y-2 text-[14px]">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="link">
                {l.label}
              </Link>
            </li>
          ))}
          </ul>}
        />
      </main>
    </div>
  );
}
