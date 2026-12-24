"use client";

import { useEffect } from "react";

/** Keeps the screen from going dark while a show runs, where the browser allows it. The browser lets go when the tab is left, so it is asked again. */
export function useAwake(on: boolean): void {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let [lock, gone]: [WakeLockSentinel | null, boolean] = [null, false];
    const ask = () => { if (document.visibilityState === "visible") navigator.wakeLock.request("screen").then((l) => { if (gone) void l.release(); else lock = l; }, () => {}); };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => { gone = true; document.removeEventListener("visibilitychange", ask); void lock?.release(); };
  }, [on]);
}
