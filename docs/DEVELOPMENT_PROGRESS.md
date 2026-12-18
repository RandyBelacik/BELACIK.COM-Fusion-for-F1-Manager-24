# Development progress

Legend: ✅ implemented · 🟡 partial · ⏳ planned · ⛔ blocked

_Last updated: 2026-12-18_

## Milestone 1: Research and foundation

| Item | Status | Notes |
|---|---|---|
| Environment reconnaissance | ✅ | Repository was empty (no commits). Node 22, npm 10 available. |
| DatabaseEditor research | ✅ | README, licence and feature list read (inspiration only, GPL-3.0, no code used); save layout verified independently |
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
| Data grid (search, filters, column chooser, density, CSV export), global search (Ctrl+K), keyboard shortcuts, season results grid | ✅ |
| Repository documents: README with screenshots, CHANGELOG, SECURITY, LICENSE, issue and PR templates | ✅ |
| Presentation overhaul (0.1.22): theme-aware README lockup, product README, documentation index and development guide, brand lockups on the landing page and footer | ✅ |
| Product design overhaul (0.1.19): logo removed (name in type), public landing page, documentation and project page separate from the app (route groups), navigation regrouped into Championship / Drivers / Constructors / Analysis / Operations with menus and tabs, flat quieter visual language, seasons and insights as tables, linked standings and points chart | ✅ |
| Design revision (0.1.20): visual audit, five design-team reports, dark engineering workspace with left rail and breadcrumbs, Archivo + JetBrains Mono, best-value rule, medal chips, colour checks for charts (ΔE incl. colour-vision deficiency), rebuilt landing page; independent review 6.35 → 7.95 of 10, target 9 not reached (docs/design/CRITIC_REVIEW.md) | ⚠️ partial |
| Data inventory of every table and field (`docs/DATA_INVENTORY.md`); new parameters (qualifying to finish, race distance completed); pit stop spread and incident rate | ✅ |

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
| Analysis workspace: 11 per-round parameters (measured / calculated, documented formulas), synchronised panels, event lane, readout and range summary, distribution, URL state, CSV | ✅ |
| Season insights with minimum samples, data coverage panel, recently viewed records in search | ✅ |
| Research of professional motorsport and analytics software, feature opportunity matrix (`docs/research/`) | ✅ |
| Range statistics in the analysis readout (std dev, change, trend), standings movement, teammate finish margin; ATLAS and BTG evaluation (`docs/research/atlas-and-btg-evaluation.md`) | ✅ |

## Milestone 6: Testing and deployment

| Item | Status |
|---|---|
| Unit + integration tests (99, plus the real-save test when a save is provided) | ✅ |
| Browser smoke check (manual Playwright run) | ✅ |
| Automated browser tests | ⏳ |
| Production build | ✅ |
| Vercel deployment (Neon PostgreSQL) | ✅ |

## Next steps

1. Playwright test suite in CI (navigation, grid, search, import).
2. Priority 2 items from the research matrix: team parameters and season overlays in the workspace, pit stop distributions, finance annotations.
3. Season-vs-season comparison; reconcile the game's own season records with derived totals.
4. From the data inventory shortlist: data-quality panel per import, teammate battle over the season,
   development timeline, monthly cash flow and cost-cap spend, contract expiry timeline; a global season
   switcher; pinned cursor slices with a delta readout in the workspace.
5. Optional accounts that can claim a workspace; IP rate limiting.
6. Thesis chapters 2.6–2.7 (AI/ML, predictive analytics): in scope per the approved outline; design in
   `MATURITNA_PRACA.md` (clustering of ratings, Bradley–Terry strength, what-if standings, Monte Carlo odds
   evaluated with the Brier score), to be built in a separate, labelled section as data allows.
