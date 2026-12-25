import { useStored } from "./use-stored";

const parse = (raw: unknown, fallback: boolean) => (typeof raw === "boolean" ? raw : fallback);

/** Whether the site may be heard: one switch for all of it, off until somebody turns it on, remembered by this browser. */
export const useHeard = () => useStored("core:sound", false, parse);
