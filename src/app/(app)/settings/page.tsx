import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Settings } from "./settings";

export const metadata: Metadata = { title: "Appearance and charts" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Appearance and charts" description="Kept in this browser, for you alone. Nothing here changes the data of a career." />
      <Settings />
    </>
  );
}
