import type { Metadata } from "next";
import { Stage } from "@/components/stage/stage";
import "@/components/stage/stage-analysis.css";
import { Settings } from "./settings";

export const metadata: Metadata = { title: "Appearance and charts" };

export default function SettingsPage() {
  return (
    <>
      <Stage title="Appearance and charts" size="Appearance" description="Kept in this browser, for you alone. Nothing here changes the data of a career." />
      <Settings />
    </>
  );
}
