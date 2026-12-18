import { SitePublicFooter } from "@/components/site/site-public-footer";
import { SiteTopBar } from "@/components/site/site-top-bar";

/** Public site chrome: landing page, documentation and the project page. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteTopBar />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SitePublicFooter />
    </>
  );
}
