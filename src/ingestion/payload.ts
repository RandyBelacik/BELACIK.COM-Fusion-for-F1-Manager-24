/**
 * Decodes the dataset a browser uploads (gzip JSON). The payload is untrusted: a few kilobytes can expand to
 * millions of values, so its size and the number of values are checked before anything is parsed.
 */
import { gunzipSync } from "node:zlib";

/** Compressed limit: under Vercel's 4.5 MB limit for a request. A career of three seasons needs about 0.25 MB. */
export const MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;
/** Decompressed limit. A career of three seasons is about 2.3 MB of JSON with 160,000 values. */
export const MAX_JSON_BYTES = 32 * 1024 * 1024;
export const MAX_JSON_VALUES = 2_000_000;

const COMMA = 0x2c;
const BRACKET = 0x5b;
const BRACE = 0x7b;

export class PayloadError extends Error {}

export function decodePayload(gzip: Uint8Array): unknown {
  if (gzip.byteLength > MAX_PAYLOAD_BYTES) throw new PayloadError("The extracted data is too large to upload.");
  let json: Buffer;
  try {
    json = gunzipSync(gzip, { maxOutputLength: MAX_JSON_BYTES });
  } catch {
    throw new PayloadError("The extracted data could not be read, or is too large.");
  }
  // Each value follows a comma or opens with a bracket, so this bounds their number without parsing.
  let values = 0;
  for (const byte of json) if ((byte === COMMA || byte === BRACKET || byte === BRACE) && ++values > MAX_JSON_VALUES) throw new PayloadError("The extracted data holds too many values.");
  // PostgreSQL text cannot hold NUL, and JSON can only write it as this escape.
  if (json.includes("\\u0000")) throw new PayloadError("The extracted data contains characters that cannot be stored.");
  try {
    return JSON.parse(json.toString("utf8"));
  } catch {
    throw new PayloadError("The extracted data could not be read.");
  }
}
