# Research sources

Only sources that were actually consulted are listed, with what was taken from each. "Read" means the
page or file content was retrieved; "Found" means it appeared in search results but was not read.
Dates are when they were consulted (2026-12-17).

## Existing projects

| Source | Status | Used for |
|---|---|---|
| DatabaseEditor, https://github.com/IUrreta/DatabaseEditor (README, LICENSE, package.json on branch `release`) | Read | F1 Manager 23/24 support, JS + sql.js + pako stack, GPL-3.0 LICENSE vs `LGPL-3.0-or-later` in package.json, credit to xAranaktu's repacker. Source directories could not be read (blocked for automated access). |
| F1-Manager-2022-SaveFile-Repacker, https://github.com/xAranaktu/F1-Manager-2022-SaveFile-Repacker | Found (credited in DatabaseEditor README) | To read next for the exact save layout |
| Racing League Tools organisation, https://github.com/Racing-League-Tools | Read (org page, RLT-Recorder README) | Three public repos: RLT-Recorder (C#, MIT; records F1 game UDP telemetry to dump files that the separate RLT app imports; results and points are computed in RLT, not in this repo), startup_data (JavaScript, contents not read), Racing-League-Tools-Public (info). No F1 Manager save handling found. Reusable idea: dump-then-import pipeline. |
| Swofty Launcher installer (uploaded binaries) | Inspected locally (strings, file type) | See DATA_EXTRACTION.md: F1 25 mod launcher installer; not relevant to F1 Manager 24 saves |
| Database Editor on Overtake, https://overtake.gg/downloads/database-editor.70912 | Found | Community distribution of DatabaseEditor |

## Formats and standards

| Source | Used for |
|---|---|
| SQLite database file format, https://www.sqlite.org/fileformat.html | Header fields used to locate and size embedded databases (magic, page size at offset 16, page count at 28, version-valid-for at 92) |
| RFC 1950, ZLIB Compressed Data Format, https://www.rfc-editor.org/rfc/rfc1950 | zlib header validation |

## Platform

| Source | Used for |
|---|---|
| Next.js 16.5 documentation shipped in `node_modules/next/dist/docs` (Cache Components, partialPrefetching, serverActions.bodySizeLimit, mutating data) | Rendering model and configuration |
| Vercel changelog, "Vercel Functions now support request bodies up to 20MiB", https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib | Web upload limit (found via search; confirm on the page before citing in the thesis) |
| Neon free plan documentation, https://neon.com/docs/introduction/free-plan | Found; limits not yet read, verify before choosing a plan |
| Drizzle vs Prisma comparisons, e.g. https://www.prisma.io/docs/orm/v7/more/comparisons/prisma-and-drizzle | Found; decision rests on verified properties (no codegen, SQL-first) rather than these articles |

## Still to research (thesis chapters 1.1–1.6)

Academic sources for motorsport data analytics, relational database theory (Codd; normal forms),
data visualisation principles (e.g. Tufte, Few), sports statistics, and ML fundamentals. None have been
collected yet; do not cite anything not read.
