# Data explorer

Opens any table of a save, also those the rest of Fusion does not use (`/data/explorer`). The public guide for users
is `/docs/explorer`; this document is about how it is built.

## Where it runs

| Part | File |
|---|---|
| Web Worker: unpacks the file and keeps every state open in memory | `src/ingestion/browser/explorer-worker.ts` |
| Typed requests between page and worker | `explorer-protocol.ts`, `explorer-client.ts` |
| Read access to the tables | `src/ingestion/raw/explorer.ts` |
| Names for codes and people | `src/ingestion/raw/labels.ts` |
| Copies of saves on the device (IndexedDB) | `src/ingestion/browser/local-saves.ts` |
| Page | `src/components/explorer/` |

**Raw rows never leave the browser.** The worker's only network request is for the SQLite engine, from the same
site. The table, filters, search text and record in view sit in the address after `#`, a part that
browsers do not send, so the server does not know them.

## What it offers

- Tables by area, with row counts and the status of their meaning; search over tables and fields.
- Records: 100 per page, sorting, search, filters by column, column chooser, CSV of the filtered rows.
- The names behind ids and codes, taken from the save's own lists. The stored value stays visible. Search and filters
  accept a name too: "Austrian" finds every row that points to that race (`src/components/explorer/name-match.ts`).
- A record's inspector: every field with its meaning, unit and status, the record it refers to, the records that
  refer to it, and where Fusion stores and shows the field. If the save was imported, *Open in Fusion* leads to the driver, constructor or
  race the record names (`/api/entities`, limited to the visitor's workspace).
- Changes between two states of a save: changed fields with both values, added rows, and the number of removed ones.
- Read-only SQL for one state.

The address holds the table, filters, search text and the record, but not the sorting, so the browser's back button works and a view can be
bookmarked. It opens only where the save is.

## Limits

| Limit | Value | Reason |
|---|---|---|
| Rows per request | 500 | Keeps the page responsive |
| Text per value | 2,000 characters | The player's tables hold images as text |
| SQL | One statement: SELECT, WITH, EXPLAIN or a schema PRAGMA, with `query_only` on | The database is a copy in memory; the limit protects the session, not the file |
| Copies kept on the device | 12 newest | A save is a few MB |
| Row comparison | Tables with a primary key | Without a key, rows cannot be matched |

Table and column names are checked against the schema before they reach SQL; values are bound as parameters.

## Copies on the device

Importing keeps no copy unless the box in the import form is ticked. A copy is stored in IndexedDB under the site's
address, readable by anyone who uses the same browser profile, and can be deleted in the explorer. Deleting a
workspace on the server does not delete copies on a device.
