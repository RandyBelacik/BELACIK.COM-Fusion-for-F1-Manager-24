import { SitePublicFooter } from "@/components/site/site-public-footer";
import { SiteTopBar } from "@/components/site/site-top-bar";

/** Public site chrome: landing page, documentation and the project page. Always dark; printed pages use the light tokens. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-theme="dark" className="flex min-h-dvh flex-1 flex-col bg-bg text-fg">
      <SiteTopBar />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SitePublicFooter />
    </div>
  );
}
