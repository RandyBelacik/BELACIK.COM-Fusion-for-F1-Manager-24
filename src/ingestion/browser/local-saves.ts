/**
 * Save files kept on this device (IndexedDB), so the Data Explorer can read raw records after an import
 * without uploading them. Browser only. Only on request, and the user can delete copies at any time.
 */
const DB_NAME = "fusion-saves";
const STORE = "files";
/** Oldest copies are removed beyond this count; a save is a few MB. */
export const MAX_LOCAL_SAVES = 12;

export type LocalSave = { sha256: string; filename: string; bytes: number; storedAt: number };
type Stored = LocalSave & { blob: Blob };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "sha256" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("The save store is in use by another tab."));
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error ?? req.error);
      tx.onabort = () => reject(tx.error ?? new Error("Storage was refused."));
    });
  } finally {
    db.close();
  }
}

export async function listLocalSaves(): Promise<LocalSave[]> {
  const all = (await run("readonly", (s) => s.getAll())) as Stored[];
  return all.map(({ sha256, filename, bytes, storedAt }) => ({ sha256, filename, bytes, storedAt })).sort((a, b) => b.storedAt - a.storedAt);
}

export async function getLocalSave(sha256: string): Promise<Blob | null> {
  const row = (await run("readonly", (s) => s.get(sha256))) as Stored | undefined;
  return row?.blob ?? null;
}

export async function putLocalSave(file: File, sha256: string): Promise<void> {
  await run("readwrite", (s) => s.put({ sha256, filename: file.name, bytes: file.size, storedAt: Date.now(), blob: new Blob([file]) } satisfies Stored));
  const extra = (await listLocalSaves()).slice(MAX_LOCAL_SAVES);
  for (const s of extra) await deleteLocalSave(s.sha256);
}

export async function deleteLocalSave(sha256: string): Promise<void> {
  await run("readwrite", (s) => s.delete(sha256));
}

export async function clearLocalSaves(): Promise<void> {
  await run("readwrite", (s) => s.clear());
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
