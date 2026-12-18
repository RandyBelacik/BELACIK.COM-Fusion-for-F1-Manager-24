import type { Metadata } from "next";
import { Archivo, JetBrains_Mono } from "next/font/google";
import "./globals.css";

/* Archivo: one grotesque family whose width axis gives the hierarchy (condensed for titles and figures).
   JetBrains Mono: identifiers and timing values only. Both self-hosted at build time by next/font. */
const sans = Archivo({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-ui", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin", "latin-ext"], variable: "--font-code", display: "swap" });

export const metadata: Metadata = {
  title: { default: "BELACIK.COM Fusion", template: "%s · BELACIK.COM Fusion" },
  description: "Career analytics for F1 Manager 24: import a save and read standings, results, comparisons and the team operations behind them.",
  applicationName: "BELACIK.COM Fusion",
};

/** Document shell shared by the public site (route group "(site)") and the application ("(app)"). */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-1.5 focus:text-sm">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
