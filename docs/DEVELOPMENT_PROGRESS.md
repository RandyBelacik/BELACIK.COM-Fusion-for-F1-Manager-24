# Development progress

Legend: ✅ implemented · 🟡 partial · ⏳ planned · ⛔ blocked

_Last updated: 2026-12-17_

## Milestone 1: Research and foundation

| Item | Status | Notes |
|---|---|---|
| Environment reconnaissance | ✅ | Repository was empty (no commits). Node 22, npm 10 available. |
| DatabaseEditor research | 🟡 | README/licence/dependencies read; source not readable from this environment |
| Racing League Tools research | 🟡 | Org and RLT-Recorder README read; code not inspected |
| Swofty Launcher inspection | ✅ | Binaries only; F1 25 mod launcher installer, not relevant (see DATA_EXTRACTION.md) |
| F1 Manager 24 save research | ✅ | Verified on a real save (build 1.11.0); see DATA_EXTRACTION.md |
| Claude Code skills (section 4 of the brief) | 🟡 | Installed in the cloud development session (frontend-design, web-design-guidelines, react-best-practices, composition-patterns, react-native-skills, ui-ux-pro-max, bencium UX designers, AccessLint); not part of the repository and not on the author's PC |
| Architecture, CLAUDE.md, docs | ✅ | `docs/` |

## Milestone 2: Design and frontend

| Item | Status |
|---|---|
| Design tokens, typography, layout, top navigation | ✅ |
| Dashboard with onboarding empty state | ✅ |
| Reusable components (panels, stats, tables, badges, charts, skeletons) | ✅ |
| Responsive layout (desktop first, collapsible mobile menu) | ✅ (basic) |
| Rebrand to BELACIK.COM Fusion; neutral redesign (top navigation, sentence-case labels, less filler copy); build numbers `0.1.N` in the footer | ✅ |
| Light redesign in the Oracle Redwood style (palette from Oracle JET 21.1.1), title band with facts row, dark header band | ✅ |
| Paddock section: driver market, finances, car development, facilities, pit stops; extended driver, team and race sections | ✅ |

## Milestone 3: Database

| Item | Status |
|---|---|
| Schema, constraints, indexes, enums | ✅ |
| Drizzle ORM + migrations | ✅ |
| Embedded PGlite for dev/tests; postgres.js for production | ✅ |
| Development fixture (fictional, labelled) | ✅ |
| Hosted PostgreSQL (Neon, Vercel integration) | ✅ |
| Workspaces (private per-visitor data, secret links, retention) | ✅ |
| Extended save data: 16 tables (contracts, staff, ratings, career records, practice, pit stops, finances, facilities, part designs), replace semantics | ✅ |

## Milestone 4: Data management

| Item | Status |
|---|---|
| Upload UI with states, import history, import detail, data sources | ✅ |
| Validation, duplicate detection, transactional persistence, import records | ✅ |
| Adapter architecture | ✅ |
| F1 Manager 24 adapter | ✅ verified on one real save; points cross-checked against the game's standings on every import |
| In-browser save parsing (Web Worker) | ✅ |
| Local import + inspect CLI | ✅ |

## Milestone 5: Analytics

| Item | Status |
|---|---|
| Driver and constructor statistics | ✅ |
| Standings (countback), progression | ✅ |
| Driver comparison (metrics, charts, head-to-head) | ✅ |
| Team comparison | ✅ |
| Season-vs-season comparison | ⏳ |

## Milestone 6: Testing and deployment

| Item | Status |
|---|---|
| Unit + integration tests (35) | ✅ |
| Browser smoke check (manual Playwright run) | ✅ |
| Automated browser tests | ⏳ |
| Production build | ✅ |
| Vercel deployment | ⏳ ready; needs project + DATABASE_URL |

## Next steps

1. Get a real F1 Manager 24 save, run `npm run inspect:save`, fix `mapping.ts`, add a regression test.
2. Provision Neon (or Supabase) and a Vercel project; run migrations; deploy.
3. Write thesis theory chapters 1.1–1.6 with verified academic sources.
4. Add Playwright tests; season-vs-season comparison; authentication before enabling web imports publicly.
