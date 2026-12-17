# Motorsport Lens

Database and analytics system for motorsport simulation data. First supported source: **F1 Manager 24**.
Practical part of the maturitná práca *"Motorsport Lens – Database and Analytics System for Motorsport
Data Processing"* (BELACIK.COM Fusion for F1 Manager 24).

- Next.js 16 · React 19 · TypeScript (strict) · Tailwind CSS 4
- PostgreSQL · Drizzle ORM · Zod
- Apache ECharts · Vitest

## Quick start

```bash
npm install
npm run db:migrate        # embedded PostgreSQL (PGlite) in ./.data when DATABASE_URL is unset
npm run db:seed-fixture   # optional: fictional development data, clearly labelled in the UI
npm run dev               # http://localhost:3000
```

Import a save:

```bash
npm run inspect:save -- path/to/save.sav            # show the embedded database structure
npm run import:save -- path/to/save.sav --career "My career"
```

or use **Data Management → Import Data** in the app.

## Scripts

| Script | Purpose |
|---|---|
| `dev`, `build`, `start` | Next.js |
| `test`, `typecheck`, `lint` | Quality checks |
| `db:generate` | Generate a migration after editing `src/db/schema.ts` |
| `db:migrate` | Apply migrations (`DATABASE_URL` or embedded DB) |
| `db:seed-fixture` | Load the fictional development fixture |
| `db:reset-local` | Delete the embedded local database |
| `import:save`, `inspect:save` | Local save import / inspection (prints a link to the workspace) |
| `workspace:list` | List workspaces and their private links |

## Configuration

See `.env.example`. Production requires `DATABASE_URL`. Anyone can import a save; each visitor's data is
kept in a private workspace opened by a secret link (no accounts). `DISABLE_WEB_IMPORTS=1` makes a
deployment read-only.

## Documentation

`docs/` holds the architecture, database design, data extraction research, analytics methodology,
design system, testing, sources, progress and limitations. `CLAUDE.md` is the entry point for
development sessions.

## Status

Public milestone: anyone can import an F1 Manager 24 save; it is read in the browser and stored in the
visitor's private workspace. The table mapping was verified on a real save (points match the game's own
standings); see `docs/DATA_EXTRACTION.md`.
