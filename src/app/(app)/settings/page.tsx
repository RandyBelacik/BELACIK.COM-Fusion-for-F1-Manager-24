import type { Metadata } from "next";
import { AccentLight } from "@/components/stage/accent-light";
import { Stage } from "@/components/stage/stage";
import "@/components/stage/stage-analysis.css";
import { Settings } from "./settings";

export const metadata: Metadata = { title: "Appearance and charts" };

export default function SettingsPage() {
  return (
    <>
      <Stage title="Appearance and charts" size="Appearance" description="Kept in this browser, for you alone. Nothing here changes the data of a career." art={<AccentLight />} reads="A ring for every accent, the chosen one lit. Press another to change it. They stand still when motion is off." />
      <Settings />
    </>
  );
}
