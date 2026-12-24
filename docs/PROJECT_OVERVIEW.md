# Project overview

**BELACIK.COM Fusion** reads the save files of racing simulations, stores a career in a relational database and
analyses it. The first supported game is F1 Manager 24 (Frontier Developments). It is the practical part of the Slovak
maturitná práca *Databázový a analytický systém pre spracovanie dát z motoršportu* by Randy Belacik.

## Goals

1. Get the data out of the game's save through a transparent, checked import.
2. Store it in a normalised database that keeps the history the game deletes.
3. Show drivers, constructors, cars, seasons and races in a professional interface, with charts that can be changed and exported.
4. Show the whole career as one graph that can be explored and asked, with every table and chart as a window over it ([CORE.md](CORE.md)).
5. Calculate documented statistics and comparisons, each traceable to its source: drivers, constructors, seasons, saves, patterns such as duels, streaks and ratings, and records.
   The whole save is the usual view, one season a filter; firsts and lifetime figures of real drivers know their real results before the career.
6. Later: machine learning, predictions and what-if scenarios (thesis chapters 2.6 and 2.7).

## Thesis chapters and their state

| Chapter | In the project | State |
|---|---|---|
| 1.1 to 1.6 Theory | [MATURITNA_PRACA.md](../MATURITNA_PRACA.md), [RESEARCH_SOURCES.md](RESEARCH_SOURCES.md) | Written; the author must read the sources before quoting pages |
| 2.1 Architecture | [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) | Implemented |
| 2.2 Data extraction | [SAVE_FORMAT.md](SAVE_FORMAT.md), [DATA_DICTIONARY.md](DATA_DICTIONARY.md) | Implemented; checked on saves of two careers, one game build |
| 2.3 Database | [DATABASE_DESIGN.md](DATABASE_DESIGN.md), [SNAPSHOTS.md](SNAPSHOTS.md) | Implemented |
| 2.4 Interface and data management | [UI_DESIGN_SYSTEM.md](UI_DESIGN_SYSTEM.md), [CORE.md](CORE.md), [FRONTEND_TECHNOLOGY.md](FRONTEND_TECHNOLOGY.md), [DATA_EXPLORER.md](DATA_EXPLORER.md) | Implemented |
| 2.5 Analytics | [ANALYTICS_METHODOLOGY.md](ANALYTICS_METHODOLOGY.md) | Implemented |
| 2.6 AI and ML module | Design in the thesis. The console of the Core is rule-based and not part of it | **Planned, not implemented** |
| 2.7 Predictive analytics | Design in the thesis | **Planned, not implemented** |
| 2.8 Testing and evaluation | [TESTING.md](TESTING.md), [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) | Implemented; no browser tests in CI yet |

## Next steps

1. Browser tests in CI: import, navigation, explorer.
2. Read more of the confirmed fields; the coverage page lists the candidates in order.
3. Lines of two careers on one axis in the analysis workspace; *Compare saves* already puts their tables and results side by side.
4. A save made during a race weekend, to find out whether the lap and sector tables are filled then.
5. A language model behind the console of the Core: needs an API key, running costs and a decision of the author.
6. Chapters 2.6 and 2.7, separate from measured data and labelled as estimates.
