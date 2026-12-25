"use client";

import { useState } from "react";
import { Download, Play, Square } from "lucide-react";
import { buttonClass } from "@/components/ui/misc";
import { downloadCsv } from "@/lib/csv";
import type { RawValue } from "@/ingestion/raw/explorer";
import { rawText } from "./format";
import type { Explorer } from "./use-explorer";

/** Developer mode: read-only SQL on the copy of the save in this browser tab. */
export function SqlView({ x, table }: { x: Explorer; table: string | null }) {
  const [sql, setSql] = useState(table ? `SELECT *\nFROM "${table}"\nLIMIT 100` : "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
  const [result, setResult] = useState<{ columns: string[]; rows: RawValue[][]; truncated: boolean; ms: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const run = async () => {
    setRunning(true);
    setError(null);
    try {
      setResult(await x.worker().call("sql", { state: x.loc.state, sql }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "The query failed.");
    } finally {
      setRunning(false);
    }
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <form
        className="border-b border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <label htmlFor="sql" className="text-xs text-fg-3">
          SQLite, read only. Runs on this device. Ctrl+Enter runs the query.
        </label>
        <textarea
          id="sql"
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void run();
            }
          }}
          rows={6}
          spellCheck={false}
          className="field mt-1 block h-auto w-full resize-y py-2 font-mono text-xs leading-5"
        />
        <div className="mt-2 flex items-center gap-2">
          <button type="submit" disabled={running} className={buttonClass("primary", "sm")}>
            <Play className="size-3.5" /> {running ? "Running…" : "Run"}
          </button>
          {running && (
            <button type="button" onClick={x.stop} className={buttonClass("secondary", "sm")}>
              <Square className="size-3.5" /> Stop
            </button>
          )}
          {result && !running && (
            <>
              <span className="num text-xs text-fg-3">
                {result.rows.length.toLocaleString("en-GB")} rows{result.truncated && " (cut off here)"}, {result.ms} ms
              </span>
              <button type="button" className="icon-btn ml-auto" aria-label="Download the result as CSV" title="Download the result as CSV" onClick={() => downloadCsv("query", result.columns, result.rows)}>
                <Download className="size-4" />
              </button>
            </>
          )}
        </div>
      </form>
      {error && (
        <p role="alert" className="px-3 py-2 font-mono text-xs text-neg">
          {error}
        </p>
      )}
      {result && !error && (
        <div className="min-h-0 flex-1 overflow-auto" tabIndex={0} role="region" aria-label="Query result">
          <table className="table-data compact">
            <thead>
              <tr>
                {result.columns.map((c, i) => (
                  <th key={i} className="font-mono text-[0.6875rem]!">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j} className={typeof v === "number" ? "r num" : undefined}>
                      <span className="inline-block max-w-96 truncate align-bottom">{v === null ? <span className="italic text-fg-3">null</span> : rawText(v)}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
