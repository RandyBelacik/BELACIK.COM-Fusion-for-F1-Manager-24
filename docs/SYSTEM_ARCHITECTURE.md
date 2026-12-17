# System architecture

BELACIK.COM Fusion is one Next.js application with clearly separated layers. There are no microservices.

```mermaid
flowchart LR
  subgraph Client[Browser]
    UI[Pages & client components<br/>tables, charts, pickers]
  end
  subgraph Server[Next.js server · Node.js runtime]
    P[Server Components<br/>src/app/**/page.tsx]
    A[Server Actions<br/>src/app/data/actions.ts]
    S[Services<br/>src/services]
    AN[Analytics engine<br/>src/lib/analytics · pure functions]
    IN[Ingestion<br/>src/ingestion]
  end
  CLI[Local import helper<br/>scripts/import-save.ts]
  DB[(PostgreSQL)]
  UI --> P
  UI --> A
  P --> S --> DB
  P --> AN
  A --> IN --> DB
  CLI --> IN
```

## Layers

| Layer | Location | Responsibility |
|---|---|---|
| Presentation | `src/app`, `src/components` | Pages, layout, tables, charts. Server Components by default; client components only for interactivity (sorting, pickers, charts, upload form). |
| Application / services | `src/services` | All read queries (`data.ts`), page view models (`views.ts`), comparison URL state (`compare.ts`). UI never queries the database directly. |
| Analytics engine | `src/lib/analytics` | Pure, framework-free functions over flat facts: driver/team stats, standings, progression, head-to-head. Unit tested. |
| Ingestion | `src/ingestion` | Adapters (`DataSourceAdapter`), canonical model + validation (Zod + relational checks), transactional persistence, import records, duplicate detection. |
| Database | `src/db`, `drizzle/` | Drizzle schema, SQL migrations, connection handling. |

## Key decisions

- **Adapter-based ingestion.** Each source (`f1m24`, future games, datasets) converts its format to one
  canonical dataset. Persistence only knows the canonical shape, so adding a source does not touch the
  database layer.
- **Standings are derived, not stored.** They are computed from results on each request; there is no
  second copy that can drift.
- **One source = one universe.** Every entity belongs to exactly one data source; two careers never share rows.
- **Request-time rendering.** With Next.js Cache Components, every data view is wrapped in `<Suspense>`
  and calls `connection()`, so pages render a static shell plus streamed, always-fresh data.
- **Portable import.** Save processing is plain Node.js (zlib + sql.js WebAssembly), so the same code runs
  in a serverless function, in `next dev`, and in the local CLI helper (`npm run import:save`) for files
  larger than the hosted upload limit.
- **Embedded database for development.** Without `DATABASE_URL` the app uses PGlite (PostgreSQL compiled to
  WebAssembly) stored in `.data/pglite`. Production requires a real PostgreSQL URL.
