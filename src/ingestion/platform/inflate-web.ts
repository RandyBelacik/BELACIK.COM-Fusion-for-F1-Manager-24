import { concatBytes } from "../bytes";
import type { InflateFn } from "../adapters/f1m24/unpack";

const CHUNK = 1 << 20;

/**
 * Browser zlib inflate with the standard DecompressionStream ("deflate" = RFC 1950 zlib format).
 * Browsers raise an error on bytes after the end of the stream, so output read before an error is
 * kept; whether it is a complete SQLite database is checked afterwards from its own header.
 */
export const inflateWeb: InflateFn = async (input, maxBytes) => {
  const ds = new DecompressionStream("deflate");
  const writer = ds.writable.getWriter();
  const reader = ds.readable.getReader();
  const writing = (async () => {
    try {
      for (let i = 0; i < input.length; i += CHUNK) await writer.write(input.subarray(i, i + CHUNK) as Uint8Array<ArrayBuffer>);
      await writer.close();
    } catch {
      // the readable side failed or was cancelled
    }
  })();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        await writing;
        return null;
      }
      chunks.push(value);
    }
  } catch {
    // junk after the end of the stream, or corrupt data
  }
  await writing;
  return total === 0 ? null : concatBytes(chunks, total);
};
