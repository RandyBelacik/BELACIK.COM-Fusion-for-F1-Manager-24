/** Small Uint8Array helpers that behave the same in Node and in the browser (no Buffer). */

export function startsWith(buf: Uint8Array, prefix: Uint8Array, at = 0): boolean {
  if (buf.length - at < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) if (buf[at + i] !== prefix[i]) return false;
  return true;
}

export function indexOf(buf: Uint8Array, needle: Uint8Array, from = 0): number {
  if (needle.length === 0) return from;
  let i = buf.indexOf(needle[0], from);
  while (i >= 0 && i <= buf.length - needle.length) {
    if (startsWith(buf, needle, i)) return i;
    i = buf.indexOf(needle[0], i + 1);
  }
  return -1;
}

export const readU16BE = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
export const readU32BE = (b: Uint8Array, o: number) => ((b[o] << 24) >>> 0) + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]);

export function concatBytes(chunks: Uint8Array[], total = chunks.reduce((n, c) => n + c.length, 0)): Uint8Array {
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}
