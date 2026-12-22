"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ExplorerClient } from "@/ingestion/browser/explorer-client";
import type { RawTable, SaveState } from "@/ingestion/browser/explorer-protocol";
import { deleteLocalSave, getLocalSave, listLocalSaves, putLocalSave, type LocalSave } from "@/ingestion/browser/local-saves";
import type { RawFilter, RawValue } from "@/ingestion/raw/explorer";
import { loadRegistry } from "@/ingestion/registry";
import type { Registry } from "@/ingestion/registry/types";
import type { EntityPages } from "@/services/data";

export type ExplorerTab = "records" | "fields" | "changes" | "sql";
export type OpenSave = { sha256: string; filename: string; states: SaveState[]; stored: boolean };

/**
 * Everything that identifies a view, kept in the address so that the back button and bookmarks work. It sits after
 * the "#", which a browser never sends: filter values come from the save and must not reach a server log.
 */
export type ExplorerLocation = { state: number; table: string | null; tab: ExplorerTab; field: string | null; filters: RawFilter[]; /** Text searched in the records. */ search: string; /** Row id of the opened record. */ record: number | null };

const TABS: ExplorerTab[] = ["records", "fields", "changes", "sql"];

const KEYS = ["save", "state", "table", "tab", "field", "where", "find", "record"];
const MOVED = "explorer:moved";
const currentHash = () => window.location.hash.slice(1);

function subscribe(changed: () => void) {
  const events = ["hashchange", "popstate", MOVED];
  for (const e of events) window.addEventListener(e, changed);
  return () => events.forEach((e) => window.removeEventListener(e, changed));
}

function moveTo(p: URLSearchParams, how: "push" | "replace") {
  const url = `${window.location.pathname}${p.size ? `#${p}` : ""}`;
  if (how === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event(MOVED));
}

function readLocation(p: URLSearchParams): ExplorerLocation {
  const tab = p.get("tab") as ExplorerTab;
  let filters: RawFilter[] = [];
  try {
    const f: unknown = JSON.parse(p.get("where") ?? "[]");
    if (Array.isArray(f)) filters = f.filter((x): x is RawFilter => !!x && typeof x.column === "string" && ["eq", "ne", "gt", "lt", "contains", "null", "notnull"].includes(x.op)).slice(0, 8);
  } catch {
    // a hand-edited URL: ignore the filter part
  }
  return { state: Math.max(0, Number(p.get("state")) || 0), table: p.get("table"), tab: TABS.includes(tab) ? tab : "records", field: p.get("field"), filters, search: p.get("find") ?? "", record: p.has("record") && Number.isSafeInteger(Number(p.get("record"))) ? Number(p.get("record")) : null };
}

/** `imported`: files of this workspace that are stored, with the number of their career. */
export function useExplorer(imported: Record<string, number>) {
  const query = useSearchParams();
  const hash = useSyncExternalStore(subscribe, currentHash, () => "");
  const params = useMemo(() => new URLSearchParams(hash || query), [hash, query]);
  const loc = useMemo(() => readLocation(params), [params]);
  // A link from another page may name a save or a table in the query: it moves behind the "#" on arrival.
  useEffect(() => {
    if (KEYS.some((k) => query.has(k))) moveTo(new URLSearchParams(query), "replace");
  }, [query]);
  const client = useRef<ExplorerClient | null>(null);
  const [local, setLocal] = useState<LocalSave[] | null>(null);
  const [save, setSave] = useState<OpenSave | null>(null);
  const [tables, setTables] = useState<RawTable[]>([]);
  const [registry, setRegistry] = useState<Registry>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const worker = useCallback(() => (client.current ??= new ExplorerClient()), []);
  useEffect(
    () => () => {
      client.current?.dispose();
      client.current = null;
    },
    [],
  );

  const refreshLocal = useCallback(() => listLocalSaves().then(setLocal, () => setLocal([])), []);
  useEffect(() => {
    void refreshLocal();
    void loadRegistry().then(setRegistry, () => setRegistry({}));
  }, [refreshLocal]);

  const go = useCallback(
    (next: Partial<ExplorerLocation>, how: "push" | "replace" = "push") => {
      const p = new URLSearchParams(currentHash());
      const l = { ...readLocation(p), ...next };
      // A different table starts without the previous table's filters and field.
      if (next.table !== undefined && next.filters === undefined) l.filters = [];
      if (next.table !== undefined && next.field === undefined) l.field = null;
      if (next.table !== undefined && next.search === undefined) l.search = "";
      // The opened record belongs to one table, state and selection of rows.
      if (next.record === undefined && (next.table !== undefined || next.filters !== undefined || next.search !== undefined || next.state !== undefined)) l.record = null;
      const set = (k: string, v: string | null) => (v ? p.set(k, v) : p.delete(k));
      set("state", l.state ? String(l.state) : null);
      set("table", l.table);
      set("tab", l.tab === "records" ? null : l.tab);
      set("field", l.field);
      set("record", l.record == null ? null : String(l.record));
      set("where", l.filters.length ? JSON.stringify(l.filters) : null);
      set("find", l.search || null);
      moveTo(p, how);
    },
    [],
  );

  const open = useCallback(
    async (file: Blob, filename: string, stored: boolean) => {
      setBusy(`Reading ${filename}`);
      setError(null);
      try {
        const { states, sha256 } = await worker().call("open", { file });
        setTables([]);
        setSave({ sha256, filename, states, stored });
        const p = new URLSearchParams(currentHash());
        if (p.get("save") !== sha256) {
          p.set("save", sha256);
          p.delete("state");
          moveTo(p, "replace");
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "The save could not be read.");
      } finally {
        setBusy(null);
      }
    },
    [worker],
  );

  const openLocal = useCallback(
    async (s: LocalSave) => {
      const blob = await getLocalSave(s.sha256).catch(() => null);
      if (blob) await open(blob, s.filename, true);
      else setError("This copy is no longer stored in the browser. Choose the file again.");
    },
    [open],
  );

  const keep = useCallback(
    async (file: File) => {
      if (!save) return;
      try {
        await putLocalSave(file, save.sha256);
        setSave({ ...save, stored: true });
        await refreshLocal();
      } catch {
        setError("The browser refused to store the file. It stays open until you leave this page.");
      }
    },
    [save, refreshLocal],
  );

  const forget = useCallback(
    async (sha: string) => {
      await deleteLocalSave(sha).catch(() => undefined);
      setSave((s) => (s?.sha256 === sha ? { ...s, stored: false } : s));
      await refreshLocal();
    },
    [refreshLocal],
  );

  /** Ends a runaway query: the worker is replaced and the save opened again. */
  const stop = useCallback(() => {
    client.current?.restart();
    if (save?.stored) void openLocal({ sha256: save.sha256, filename: save.filename, bytes: 0, storedAt: 0 });
    else setSave(null);
  }, [save, openLocal]);

  // Open the save named in the URL, else the newest one kept on this device.
  const wanted = params.get("save");
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !local) return;
    started.current = true;
    const s = local.find((x) => x.sha256 === wanted) ?? (wanted ? undefined : local[0]);
    if (s) void Promise.resolve().then(() => openLocal(s));
  }, [local, wanted, openLocal]);

  const state = save ? Math.min(loc.state, save.states.length - 1) : 0;
  useEffect(() => {
    if (!save) return;
    let live = true;
    worker()
      .call("tables", { state })
      .then((t) => live && setTables(t))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [save, state, worker]);

  // Pages of the drivers, teams and races of this save, if it was imported.
  const source = save ? imported[save.sha256] : undefined;
  const [pages, setPages] = useState<{ source: number; pages: EntityPages } | null>(null);
  useEffect(() => {
    if (source == null) return;
    let live = true;
    fetch(`/api/entities?source=${source}`)
      .then((r) => (r.ok ? (r.json() as Promise<EntityPages>) : null))
      .then((p) => live && p && setPages({ source, pages: p }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [source]);

  // Names for ids, loaded once per state and table.
  const labelCache = useRef(new Map<string, Promise<Record<string, string> | null>>());
  const labels = useCallback(
    (table: string) => {
      const key = `${save?.sha256}|${state}|${table}`;
      const hit = labelCache.current.get(key);
      if (hit) return hit;
      const p = worker()
        .call("labels", { state, table })
        .catch(() => null);
      labelCache.current.set(key, p);
      return p;
    },
    [save?.sha256, state, worker],
  );

  return { loc: { ...loc, state }, pages: pages?.source === source ? (pages?.pages ?? null) : null, go, worker, local, save, tables, registry, busy, error, setError, open, openLocal, keep, forget, labels, stop };
}
export type Explorer = ReturnType<typeof useExplorer>;

/** Names for every id column of a table: column -> value -> name. */
export function useColumnLabels(x: Explorer, table: RawTable | undefined): Record<string, Record<string, string>> {
  const [state, setState] = useState<{ key: string; labels: Record<string, Record<string, string>> }>({ key: "", labels: {} });
  const { labels, registry } = x;
  const key = `${x.save?.sha256}|${x.loc.state}|${table?.name}`;
  useEffect(() => {
    if (!table) return;
    let live = true;
    const targets = table.columns.flatMap((c) => {
      const fk = table.foreignKeys.find((k) => k.from === c.name);
      const reg = registry[table.name]?.columns[c.name];
      const target = fk?.table ?? reg?.ref?.split(".")[0] ?? reg?.enum;
      return target && target !== table.name ? [{ column: c.name, target }] : [];
    });
    void Promise.all(targets.map(async (t) => [t.column, await labels(t.target)] as const)).then((all) => {
      if (live) setState({ key, labels: Object.fromEntries(all.filter((e): e is [string, Record<string, string>] => !!e[1])) });
    });
    return () => {
      live = false;
    };
  }, [table, labels, registry, key]);
  return state.key === key ? state.labels : {};
}

export const labelOf = (labels: Record<string, Record<string, string>>, column: string, v: RawValue) => (v === null ? null : (labels[column]?.[String(v)] ?? null));
