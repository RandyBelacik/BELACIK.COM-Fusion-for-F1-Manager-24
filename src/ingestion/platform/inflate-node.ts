import { inflateSync } from "node:zlib";
import type { InflateFn } from "../adapters/f1m24/unpack";

/** Server-side zlib inflate; node:zlib stops at the end of the stream and ignores trailing bytes. */
export const inflateNode: InflateFn = async (input, maxBytes) => {
  try {
    const out = inflateSync(input, { maxOutputLength: maxBytes });
    return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
  } catch {
    return null;
  }
};
