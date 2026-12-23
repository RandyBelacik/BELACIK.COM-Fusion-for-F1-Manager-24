# System architecture

BELACIK.COM Fusion is one Next.js application in front of one PostgreSQL database. Saves are read in the visitor's
browser; the server validates, stores and analyses what was extracted.

```mermaid
flowchart LR
  subgraph B[Browser]
    F[".sav file"] --> W["Import worker<br/>unpack, map, profile"]
    F -. "copy, only if the user asks" .-> I[("IndexedDB")]
    I --> X["Explorer worker<br/>raw tables"]
    UI["Pages, tables, charts"]
  end
  subgraph S["Next.js server (Node.js)"]
    A["Server actions<br/>src/app/(app)/data/actions.ts"] --> P["Import pipeline<br/>src/ingestion"]
    SV["Services<br/>src/services"] --> AN["Analytics<br/>src/lib/analytics"]
  end
  D[("PostgreSQL")]
  C["Command line<br/>scripts/import-save.ts"] --> P
  W -- "gzip JSON, max. 4 MB" --> A
  P -- "one transaction" --> D
  D --> SV
  AN --> UI
```

## Layers

| Layer | Location | Responsibility |
|---|---|---|
| Presentation | `src/app`, `src/components` | Server Components by default; client components for charts, grids, pickers and the explorer. Never queries the database |
| Services | `src/services` | All reads, scoped to the visitor's workspace, and the view models of the pages |
| The Core | `src/lib/core`, `src/services/core.ts`, `src/app/api/core` | The career as a graph, sent once; layout, windows (`screens/`), findings, files, console and terminal run in the browser with the functions of `lib/analytics`, also for the notes on other pages and the answers in the search. See [CORE.md](CORE.md) |
| Analytics | `src/lib/analytics` | Pure functions over plain rows, and the definition of every metric and parameter |
| Ingestion | `src/ingestion` | Adapters, canonical dataset, validation, career identity, persistence |
| Registry | `src/ingestion/registry` | What each raw field means (`f1m24.json`) and where it goes (`lineage.ts`); source of the data dictionary, the coverage page and the explorer's explanations |
| Database | `src/db`, `drizzle/` | Schema, migrations, connection |

Route groups in `src/app`: `(site)` is the public site (static, no database), `(app)` the application, `(report)` the
printable season report.

## Decisions

- **Adapters produce one canonical dataset.** Persistence knows only that shape, so another game means a new adapter,
  not a new database.
- **Parsing in the browser.** The save stays on the user's device, and Vercel's Hobby plan accepts at most 4.5 MB per
  request. The browser is not trusted: the server validates the dataset again.
- **Standings and statistics are calculated on request.** Nothing derived is stored, so a figure cannot disagree with
  the results below it. Pages with many figures share one read per request.
- **History is stored, not overwritten.** See [SNAPSHOTS.md](SNAPSHOTS.md).
- **Meaning is data.** Field meanings live in one registry instead of comments, and tests fail when the adapter reads a
  field that is not described there.
- **Static shell, streamed data.** With Next.js Cache Components a page renders its frame at once and streams the part
  that needs the database.
- **No accounts.** A workspace is opened by a secret link. This is a deliberate trade: no personal data to protect, but
  whoever has the link has the workspace.

## Technologies

| Concern | Choice | Why |
|---|---|---|
| Framework | Next.js 16.5 (App Router, Cache Components), React 19 | Database access stays on the server; one deployable unit |
| Language | TypeScript, strict | One type from the adapter to the chart |
| Database | PostgreSQL; PGlite locally and in tests | Constraints, partial indexes, transactions. PGlite is PostgreSQL in WebAssembly, so tests run the production SQL |
| Database access | Drizzle ORM, postgres.js with `prepare: false` | SQL-first, small runtime; works through a connection pooler. Prisma was the alternative: larger generated client |
| Validation | Zod, relational checks, database constraints | Three independent layers |
| Save reading | sql.js (SQLite in WebAssembly), `DecompressionStream` or `node:zlib` | Same code in the browser and in Node |
| Charts | Apache ECharts 6, SVG | Several linked panels with one cursor and zoom |
| Drawing of the Core | WebGL 2, written by hand | Tens of thousands of points at the frame rate of the screen; a 3D library would cost 135 KB or more for two shaders |
| Styling | Tailwind CSS 4 with tokens in `globals.css` | Hand-written components, no component library |
| Type | Archivo, JetBrains Mono (self-hosted by `next/font`) | Tabular figures and a condensed width; no request to Google at runtime |
| Tests | Vitest | Unit and integration tests in one runner |
| Hosting | Vercel (Hobby), Neon PostgreSQL | See [DEVELOPMENT.md](DEVELOPMENT.md#deploying) |
