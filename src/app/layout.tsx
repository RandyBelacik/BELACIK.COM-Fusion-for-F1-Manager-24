import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Suspense } from "react";
import { FixtureBanner } from "@/components/layout/fixture-banner";
import { Sidebar, SidebarView } from "@/components/layout/sidebar";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Motorsport Lens", template: "%s · Motorsport Lens" },
  description: "Database and analytics system for motorsport simulation data.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-1.5 focus:text-sm">
          Skip to content
        </a>
        <div className="md:flex">
          <Suspense fallback={<SidebarView pathname="" />}>
            <Sidebar />
          </Suspense>
          <div className="min-w-0 flex-1">
            <Suspense fallback={null}>
              <FixtureBanner />
            </Suspense>
            <main id="main" className="mx-auto max-w-[1440px] px-4 py-5 md:px-6 md:py-6">
              {children}
            </main>
          </div>
        </div>
      </body>
    </html>
  );
}
