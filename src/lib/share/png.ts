/**
 * A picture that carries its card: the code stands in a text chunk of the PNG, so the file itself can be dropped into Fusion.
 * Apps that make a new picture out of it lose the text; the link beside it does not depend on that.
 */
const KEY = "Fusion card";
const SIGN = [137, 80, 78, 71, 13, 10, 26, 10];

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const latin = (s: string) => Uint8Array.from(s, (x) => x.charCodeAt(0) & 255);

/** Every chunk of a PNG: its name and where its data lie. */
function* chunks(b: Uint8Array): Generator<{ name: string; from: number; to: number; next: number }> {
  if (SIGN.some((x, i) => b[i] !== x)) return;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let at = 8; at + 12 <= b.length; ) {
    const long = v.getUint32(at);
    const next = at + 12 + long;
    if (next > b.length) return;
    yield { name: String.fromCharCode(...b.subarray(at + 4, at + 8)), from: at + 8, to: at + 8 + long, next };
    at = next;
  }
}

export function withCard(png: Uint8Array, code: string): Uint8Array<ArrayBuffer> {
  const head = chunks(png).next().value;
  if (!head) return Uint8Array.from(png);
  const body = latin(`tEXt${KEY}\0${code}`);
  const made = new Uint8Array(png.length + body.length + 8);
  const v = new DataView(made.buffer);
  made.set(png.subarray(0, head.next));
  v.setUint32(head.next, body.length - 4);
  made.set(body, head.next + 4);
  v.setUint32(head.next + 4 + body.length, crc(body));
  made.set(png.subarray(head.next), head.next + 8 + body.length);
  return made;
}

/** The code in a picture, or null when it carries none. */
export function cardIn(png: Uint8Array): string | null {
  for (const x of chunks(png)) {
    if (x.name !== "tEXt" || x.to - x.from > 40_000) continue;
    const text = new TextDecoder("latin1").decode(png.subarray(x.from, x.to));
    if (text.startsWith(`${KEY}\0`)) return text.slice(KEY.length + 1);
  }
  return null;
}
