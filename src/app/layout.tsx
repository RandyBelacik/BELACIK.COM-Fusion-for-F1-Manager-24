import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Suspense } from "react";
import { FixtureBanner } from "@/components/layout/fixture-banner";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader, SiteHeaderView } from "@/components/layout/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "BELACIK.COM Fusion", template: "%s · BELACIK.COM Fusion" },
  description: "Standings, results and comparisons from your F1 Manager 24 career save.",
  applicationName: "BELACIK.COM Fusion",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-1.5 focus:text-sm">
          Skip to content
        </a>
        <Suspense fallback={<SiteHeaderView pathname="" />}>
          <SiteHeader />
        </Suspense>
        <Suspense fallback={null}>
          <FixtureBanner />
        </Suspense>
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 md:px-6 md:py-8">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
