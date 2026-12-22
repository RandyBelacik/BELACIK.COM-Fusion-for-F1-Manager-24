import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false } };

/** Printed documents: light paper, no application chrome. The page is laid out for A4 and prints as it looks. */
export default function ReportLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="mx-auto w-full max-w-[960px] flex-1 bg-panel px-4 py-6 sm:px-10 print:max-w-none print:p-0">
      {children}
    </main>
  );
}
