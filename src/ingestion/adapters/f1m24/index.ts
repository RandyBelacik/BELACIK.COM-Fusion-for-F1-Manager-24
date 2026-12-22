import { nodePlatform } from "../../platform/node";
import type { DataSourceAdapter } from "../types";
import { extractF1m24, F1M24_ADAPTER_VERSION } from "./adapter";
import { looksLikeSave } from "./unpack";

/** Server-side F1 Manager 24 adapter (node:zlib + sql.js from disk). */
export const f1m24Adapter: DataSourceAdapter = {
  id: "f1m24",
  label: "F1 Manager 24 save",
  version: F1M24_ADAPTER_VERSION,
  detect: (head) => looksLikeSave(head),
  extract: (bytes, filename, options) => extractF1m24(bytes, filename, options, nodePlatform),
};
