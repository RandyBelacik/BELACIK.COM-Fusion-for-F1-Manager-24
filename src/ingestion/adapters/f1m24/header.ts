/**
 * Metadata in front of the compressed databases of an F1 Manager 24 save.
 *
 * The file starts with an Unreal Engine "GVAS" header (class CareerSaveGame) holding one CareerSaveMetaData
 * block per embedded database, in the same order as the databases. Checked on two careers (five blocks):
 * - CareerID is a 32-digit hexadecimal id, equal in every block of a career and different between careers;
 * - Day equals Player_State.Day of the matching database;
 * - Checksum is the MD5 of that SQLite database;
 * - the branch string ("++volta24+game+1.11.0") carries the game build.
 * The blocks also hold the player's name and logo. Those properties are never read here.
 *
 * Properties are found by name: int32 length + text + NUL for the name, the same for the type, then two int32
 * (size, array index) and the value. Reading by name survives added or reordered properties.
 */
export type SaveMetadata = {
  gameVersion: string | null;
  careerId: string | null;
  states: { day: number; checksum: string | null; editedByTool: boolean }[];
};

const latin = new TextDecoder("latin1");

type Hit = { at: number; value: string | number | boolean };

export function readSaveMetadata(header: Uint8Array): SaveMetadata {
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const version = /\+\+volta\d+\+\w+\+(\d+(?:\.\d+){1,3})/.exec(latin.decode(header.subarray(0, 256)))?.[1] ?? null;
  const days = properties(header, view, "Day");
  const sums = properties(header, view, "Checksum");
  const edited = properties(header, view, "ExternallyModified_Updated");
  const ids = new Set(properties(header, view, "CareerID").map((h) => String(h.value).toUpperCase()).filter((v) => /^[0-9A-F]{32}$/.test(v)));
  // Checksum opens a block, so each property belongs to the last block that started before it.
  const starts = sums.map((s) => s.at);
  const within = (hits: Hit[], i: number) => hits.find((h) => h.at > starts[i] && h.at < (starts[i + 1] ?? Infinity));
  const states = starts.flatMap((_, i) => {
    const day = Number(within(days, i)?.value);
    if (!Number.isInteger(day)) return [];
    const sum = String(sums[i].value).toLowerCase();
    return [{ day, checksum: /^[0-9a-f]{32}$/.test(sum) ? sum : null, editedByTool: within(edited, i)?.value === true }];
  });
  return { gameVersion: version, careerId: ids.size === 1 ? [...ids][0] : null, states };
}

function properties(b: Uint8Array, view: DataView, name: string): Hit[] {
  const wanted = [...name].map((c) => c.charCodeAt(0));
  const hits: Hit[] = [];
  for (let i = b.indexOf(wanted[0], 4); i >= 0 && i + name.length + 8 < b.length; i = b.indexOf(wanted[0], i + 1)) {
    if (view.getInt32(i - 4, true) !== name.length + 1 || !wanted.every((c, k) => b[i + k] === c) || b[i + name.length] !== 0) continue;
    const typeAt = i + name.length + 1;
    const type = readString(b, view, typeAt);
    if (!type) continue;
    const p = type.end + 8; // size and array index
    let value: Hit["value"] | undefined;
    if (type.text === "StrProperty") value = readString(b, view, p + 1)?.text;
    else if (type.text === "Int64Property" && p + 9 <= b.length) value = Number(view.getBigInt64(p + 1, true));
    else if (type.text === "BoolProperty" && p < b.length) value = b[p] === 1;
    if (value !== undefined) hits.push({ at: i, value });
  }
  return hits;
}

function readString(b: Uint8Array, view: DataView, at: number): { text: string; end: number } | null {
  if (at + 4 > b.length) return null;
  const n = view.getInt32(at, true);
  if (n < 1 || n > 256 || at + 4 + n > b.length) return null;
  return { text: latin.decode(b.subarray(at + 4, at + 4 + n - 1)), end: at + 4 + n };
}
