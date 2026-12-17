# Project overview

**BELACIK.COM Fusion** is a database-driven analytics system for motorsport simulation data. The first
supported source is **F1 Manager 24** (Frontier Developments). It is also the practical part of the
Slovak maturitná práca *"BELACIK.COM Fusion – Database and Analytics System for Motorsport Data
Processing"*.

## Goals (in priority order)

1. Acquire data from racing simulations (F1 Manager 24 first) through a transparent import pipeline.
2. Store it in a normalised relational database with enforced integrity and history.
3. Present drivers, constructors, seasons, races and results in a professional web interface.
4. Calculate documented statistics, standings, comparisons and visualisations.
5. Later: experimental ML, predictive analytics and hypothetical scenarios (thesis chapters 2.6–2.7).

## Mapping to the thesis

| Thesis chapter | Where in the project | Status |
|---|---|---|
| 1.1–1.5 Theory | `MATURITNA_PRACA.md`, `docs/RESEARCH_SOURCES.md` | Written (Slovak); sources must be read by the author before quoting pages |
| 2.1 System architecture | `docs/SYSTEM_ARCHITECTURE.md` | Implemented |
| 2.2 Data extraction | `docs/DATA_EXTRACTION.md`, `src/ingestion` | Implemented: F1M24 mapping verified on a real save; parsing runs in the browser |
| 2.3 Database design | `docs/DATABASE_DESIGN.md`, `src/db/schema.ts`, `drizzle/` | Implemented |
| 2.4 UI and data management | `src/app`, `docs/UI_DESIGN_SYSTEM.md` | Implemented: Redwood-style design system, data grid, global search, results grid |
| 2.5 Data analytics | `src/lib/analytics`, `docs/ANALYTICS_METHODOLOGY.md` | Implemented: standings, comparisons, extended paddock metrics |
| 2.6 AI/ML module | — | Planned |
| 2.7 Predictive analytics | — | Planned |
| 2.8 Testing and evaluation | `tests/`, `docs/TESTING.md` | Implemented: 62 automated tests, scripted browser checks |

See `docs/DEVELOPMENT_PROGRESS.md` for the current state and `docs/KNOWN_LIMITATIONS.md` for what does not work yet.
