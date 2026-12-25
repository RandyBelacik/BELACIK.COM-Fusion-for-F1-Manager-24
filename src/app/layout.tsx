import type { Metadata } from "next";
import { Archivo, JetBrains_Mono } from "next/font/google";
import localFont from "next/font/local";
import { AppearanceSync } from "@/components/appearance/appearance-sync";
import { APPEARANCE_KEY, applyAppearance, BEFORE_KEY, DENSITY_KEY } from "@/lib/appearance";
import { siteUrl } from "@/lib/site-url";
import "./globals.css";

/* Archivo: one grotesque family whose width axis gives the hierarchy (wide for titles and figures).
   JetBrains Mono: numbers, table heads, panel titles and everything the machine says. Both self-hosted at build time by next/font. */
/* `subsets` are only what is fetched ahead: the letters of other languages come when a name needs them. */
const sans = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-ui", display: "swap" });
/* The heavy italic of the brand lockup: Archivo italic (SIL Open Font License) with the letters of the wordmark only, 100 KB less on the first visit. */
const cut = localFont({ src: "./fonts/archivo-italic-wordmark.woff2", weight: "100 900", style: "italic", variable: "--font-cut", display: "swap", preload: false, declarations: [{ prop: "font-stretch", value: "62% 125%" }] });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-code", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "BELACIK.COM Fusion", template: "%s · BELACIK.COM Fusion" },
  description: "Open an F1 Manager 24 save in your browser and read its seasons, races, finances, contracts and car development.",
  applicationName: "BELACIK.COM Fusion",
  openGraph: { siteName: "BELACIK.COM Fusion", type: "website", locale: "en_GB" },
  twitter: { card: "summary_large_image" },
};

const APPLY = `(${applyAppearance.toString()})(${JSON.stringify(APPEARANCE_KEY)},${JSON.stringify(DENSITY_KEY)},${JSON.stringify(BEFORE_KEY)})`;

/** Document shell shared by the public site (route group "(site)") and the application ("(app)"). */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${cut.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col">
        {/* Sets the chosen look before the first paint, so a reload never flashes the other one. */}
        <script dangerouslySetInnerHTML={{ __html: APPLY }} />
        <AppearanceSync />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-1.5 focus:text-sm">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
