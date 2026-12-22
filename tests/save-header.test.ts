import { describe, expect, it } from "vitest";
import { readSaveMetadata } from "@/ingestion/adapters/f1m24/header";

const i32 = (n: number) => { const b = Buffer.alloc(4); b.writeInt32LE(n); return b; };
const str = (s: string) => Buffer.concat([i32(s.length + 1), Buffer.from(s + "\0", "latin1")]);
const prop = (name: string, type: string, value: Buffer, size: number) => Buffer.concat([str(name), str(type), i32(size), i32(0), value]);
const text = (name: string, v: string) => prop(name, "StrProperty", Buffer.concat([Buffer.from([0]), str(v)]), v.length + 5);
const day = (v: number) => { const b = Buffer.alloc(9); b.writeBigInt64LE(BigInt(v), 1); return prop("Day", "Int64Property", b, 8); };
const flag = (name: string, v: boolean) => prop(name, "BoolProperty", Buffer.from([v ? 1 : 0, 0]), 0);

/** Same property layout as a real save, with invented values. */
function header(ids: string[]) {
  const block = (id: string, d: number, edited: boolean) => Buffer.concat([text("Checksum", "0123456789abcdef0123456789abcdef"), text("CareerID", id), text("FirstName", "Secret"), day(d), flag("ExternallyModified_Updated", edited)]);
  return Buffer.concat([Buffer.from("GVAS"), Buffer.alloc(18), str("++volta24+game+1.11.0"), Buffer.alloc(200), ...ids.map((id, i) => block(id, 45000 + i, i === 1))]);
}

describe("save metadata", () => {
  it("reads career id, build and the dated states by property name", () => {
    const id = "0a".repeat(16);
    const meta = readSaveMetadata(header([id, id]));
    expect(meta).toEqual({
      gameVersion: "1.11.0",
      careerId: id.toUpperCase(),
      states: [
        { day: 45000, checksum: "0123456789abcdef0123456789abcdef", editedByTool: false },
        { day: 45001, checksum: "0123456789abcdef0123456789abcdef", editedByTool: true },
      ],
    });
    expect(JSON.stringify(meta)).not.toContain("Secret");
  });

  it("does not choose between contradicting ids and survives a header that ends early", () => {
    expect(readSaveMetadata(header(["0a".repeat(16), "0b".repeat(16)])).careerId).toBeNull();
    const full = header(["0a".repeat(16)]);
    for (const cut of [0, 5, 60, 280, full.length - 3]) expect(() => readSaveMetadata(full.subarray(0, cut))).not.toThrow();
  });
});
