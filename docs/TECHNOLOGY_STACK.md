# Technology stack

Versions are those installed on 2026-12-17 (`package.json`).

| Concern | Choice | Why | Alternatives considered |
|---|---|---|---|
| Framework | Next.js 16.5 (App Router, Cache Components, Turbopack), React 19.3 | Server Components keep DB access on the server; one deployable unit on Vercel | — (prescribed) |
| Language | TypeScript 5, `strict` | Type safety across DB, analytics and UI | — |
| Styling | Tailwind CSS 4 with design tokens in `globals.css` | Fast, consistent tokens | shadcn/ui: its CLI needs network access not available here; components are hand-written in the same spirit (`src/components/ui`) |
| Icons | lucide-react | — | — |
| Fonts | Geist Sans / Geist Mono (`geist` package, self-hosted) | Neutral, legible UI face with tabular figures; mono only for identifiers; no runtime Google Fonts request | Inter, IBM Plex |
| Database | PostgreSQL (prod), PGlite (local dev/tests) | Relational integrity, CHECKs, enums; PGlite runs real PostgreSQL in-process so tests exercise the same SQL | SQLite (different SQL dialect from production) |
| ORM | Drizzle ORM 0.45 + drizzle-kit | SQL-first, no code generation step or engine binary, thin runtime suited to serverless, schema readable for the thesis | Prisma: heavier generated client and a generate step; its npm `latest` tag pointed to a release candidate (8.0.0-rc.43) on 2026-12-17 |
| DB driver | postgres.js (`prepare: false` for transaction poolers) | Works with Neon/Supabase pooled URLs and plain PostgreSQL | `@neondatabase/serverless` (Neon-specific) |
| Validation | Zod 4 + relational checks + DB constraints | Defence in depth | — |
| Save parsing | Node `zlib` + sql.js (SQLite in WebAssembly) | Pure JS/WASM: portable to serverless and CLI, no native build | Python service: no technical need yet |
| Charts | Apache ECharts 6 (tree-shaken core, SVG renderer) | Rich interaction (tooltips, legends, zoom), many series, custom theme | Recharts (less flexible for dense analytics), Chart.js |
| Tests | Vitest 5 (unit + PGlite integration), Playwright (manual browser checks) | Fast, TS-native | — |

## Database hosting

Not yet provisioned (needs the owner's account). Recommended: **Neon** via the Vercel Marketplace
integration (serverless PostgreSQL, free plan, pooled connection string, branching per preview). Supabase is
an equivalent alternative. Check the provider's current free-plan limits before choosing; they change often.

## Deployment (Vercel)

1. Import the GitHub repository in Vercel. `vercel.json` pins the framework to Next.js, so a wrong
   preset in the project settings (e.g. "Other", which fails with "No Output Directory named public")
   no longer matters.
2. Add a PostgreSQL database (e.g. Neon integration) so `DATABASE_URL` is set for Production and Preview.
3. Migrations run automatically during the Vercel build whenever `DATABASE_URL` is set (`buildCommand`
   in `vercel.json`). Without it the build still succeeds, but pages show the "database not configured"
   error until the variable is added and the project is redeployed.
4. Visitors import saves on the site; each gets a private workspace. Locally,
   `DATABASE_URL=… npm run import:save -- file.sav` imports into a new workspace and prints its link.

Constraints: on the Hobby plan Vercel Functions accept request bodies of at most 4.5 MB (20 MiB is a
Pro-plan beta; Vercel docs, "Functions limitations"). Saves are therefore parsed in the browser and only
the extracted data is posted. The serverless filesystem is not persistent; nothing is written to disk at runtime.
