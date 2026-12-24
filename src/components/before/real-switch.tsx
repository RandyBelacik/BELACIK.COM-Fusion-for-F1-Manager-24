"use client";

import { useSyncExternalStore } from "react";
import { Segmented } from "@/components/ui/popover";
import { chooseReal, usesRealHere } from "@/lib/reference/load";

// A change loads the page anew, so there is nothing to listen to.
const still = () => () => {};
/** What was chosen in this browser; the page is built without it. */
export const useRealHistory = () => useSyncExternalStore(still, usesRealHere, () => true);

/** Whether the time before the career is told by the real results or by the save alone. Everything is read again after a change. */
export function RealSwitch() {
  const on = useRealHistory();
  return <Segmented label="Time before the career" value={on ? "real" : "save"} onChange={(v) => { if ((v === "real") !== on) chooseReal(v === "real"); }} options={[{ id: "real", label: "Real history" }, { id: "save", label: "Save data only" }]} />;
}
