# Testing

| Command | What it runs |
|---|---|
| `npm test` | Vitest: unit and integration tests in `tests/` |
| `F1M24_SAMPLE_SAV=file.sav npm test` | The same plus the test on a real save |
| `npm run typecheck`, `npm run lint` | TypeScript (strict), ESLint |
| `npm run build` | Production build with prerendering |

CI runs all of them except the real-save test on every push to `main` and every pull request. Integration tests use
PGlite in memory, which is PostgreSQL itself, so constraints and migrations are really exercised.

## Suites

| File | Guards |
|---|---|
| `unpack`, `save-header` | Container: zlib headers, several databases in one stream, size limits, truncated files; career id, dates and game build from the header |
| `f1m24-adapter` | Mapping on a **synthetic** save with the traps of the real one (F2 and F3 rows, sprint shootout, history before the career, coded names), check against the championship table, same result in browser and Node, schema mismatch |
| `import-pipeline` | Counts, duplicates, rollback, database constraints, team of the day, separate workspaces, untrusted browser data, limits, retention |
| `untrusted-upload` | Small files that expand to millions of values, lists that are too long, broken metadata, no values in logs, deletion of import records and profiles with a career |
| `career-import` | Identity: same name but different career, two careers from one shared file, renamed career, adoption of older imports, timelines. Choice of replacing, adding or keeping apart. History: last season's detail survives, an older save only fills gaps, snapshots above the limit, two uploads at once |
| `extended` | Present state is replaced and not doubled, contract holder, season records, clean pit stops |
| `registry` | Every field the adapter reads is described, every named column and page exists, the data dictionary is current |
| `raw-explorer` | Profiles hold no text, paging, filters, search by readable name, names checked before SQL, read-only SQL, comparison of two states |
| `analytics`, `metrics`, `parameters`, `best`, `definitions` | Every metric on hand-built results: retirements, non-starts, sprints, ties, missing data, small samples; the documented definitions match the code |
| `car` | Figures of the car page: the design on each car, places with ties, no mixing of scales, unknown stays unknown; every part value has an explanation and a statement of what it cannot tell |
| `core` | The Core: spans, neighbours, chains, reading of console lines, refusal that names the part in the way, narrowing by season, circuit and constructor, zero against missing, exact queries, the ring of the page heads, findings with enough records only, finite positions in every formation, no access to a career of another workspace |
| `core-desk` | The career built in the browser equals the one from the database (also on a real save), the table watch of an import names every table once, commands never hide a question, one year is cut exactly, pins survive a new reading, notes and charts of every single thing without broken figures, the championship on a day equals the standings, scenes of the show, rows of the wall |
| `core-windows` | Every window of the Core in every tab and at three moments, on the demo, a synthetic and a real save: nothing broken, and the line that names it opens it again. Standings equal the analytics. Layouts without gaps or overlaps for one to twelve windows, sets and links from storage or an address are not trusted, terminal lines, axes, the meaning of city, dial, ridge and space, selections, and a place in the Core for every page. Everyday questions open the window meant, light up while typed and never pretend to be a name; two years compare two seasons |
| `patterns` | Rating, duels, streaks, order change, points of other eras, rain, form, ages and the comparison of seasons on hand-built results: ties, retirements, too few races, missing grid places |
| `real-history` | The open reference is whole (letters, wins and races agree) and known totals are right; who and which seasons are matched, namesakes, a season that was played, people listed twice, older names of a constructor; first wins, ages, milestones and runs that begin before the career; nothing in the results changes |
| `career-windows` | Meaning of the five further shapes, names and focus from close up, both rivals of a title in the show, windows over the entire career, titles and champions on an earlier day, sums that are known in part, posters, posts in which no name can break a table or become a link, the records of a career |
| `cinema` | Meaning of the seven shapes from galaxy to fountain, time to read every scene of the show, a duel from first to last race, light and lens read strictly from the browser |
| `logic` | Rules of the eight shapes from pyramid to pulse, points still to win in a title fight, tones of a duel and of results, every style of the shared card in every format |
| `drawn` | Other drawings of a chart: offered only where the numbers allow it, areas that add up, gaps for missing values, shared ranks |
| `poster` | What each design is made of: the order at the flag, points that end where the table does, rivals; every design drawn in every size and on every ground on a canvas that reports any number that is none; the lines that open a poster |
| `through` | One line of races through several seasons, and charts that follow it |
| `core-versus` | Two saves: a career against itself is the same in every race, against another one only what both have raced is compared, things that one side lacks stay there, changing sides turns every difference around. Sprint qualifying in the windows and the console: place of the last stage, never mixed with qualifying. What stands beside a point at each distance, and what a line being typed means |
| `look` | Contrast of every text token and accent on every surface of both looks; colours of charts and of the Core equal the tokens |
| `preferences` | Anything in browser storage is tolerated, colours only as HEX, sizes inside limits, chart options follow the settings |
| `before` | History of a save: contradictions are left empty and counted, stored once, not lost by a later save, never joined to the career, read only by its owner |
| `import-stages` | The stages shown are those the adapter reports, in order and with its counts; a run that failed claims nothing after it |
| `changelog` | Releases read from the changelog: every entry with its kind and full text, as many as the build number says |
| `alive`, `core-layout-worker` | Seal, order of the pulse, order of the findings in idle mode, every race as marks; places calculated in the worker equal those of the page |
| `build-number` | The build number equals the number of changes in the changelog |
| `analysis-workspace`, `context`, `search`, `color` | Analysis data equal the standings, season carried between pages, search and page links limited to the workspace, distinguishable team colours |

## Latest results

24 December 2026, Build 0.1.413, on a production build. Rows marked with a build were last run for that one:

| Check | Result |
|---|---|
| Tests with a real save | 483 of 483 passed in 39 files; the files that read a save also with two further saves, 54 of 54 each |
| Every page looked at | About 100 pictures: a real career of three seasons at 1440 and 390 px and in the light look, the demo career, and a career of one season. Six faults, among them a figure under its own light and an empty page for a career of one season; corrected |
| Saved pictures | Every chart made of rows beside its picture: the columns of the driver attributes were missing, because gradients were not drawn. Corrected, with a test. A video of the arena, a picture of it, the poster studio (picture, print size, video) and two printed pages: as described |
| Typecheck, ESLint, production build | No errors |
| Independent review (0.1.338) | The changed logic and pages read by a second reviewer (not the style sheets), windows worked out on three real saves and on four dates: 20 findings, among them qualifying of seasons in which two were not teammates, Toro Rosso missing under AlphaTauri, and titles on an earlier day. All corrected, each wrong figure with a test |
| Real history (0.1.338) | Totals of the leading drivers and constructors compared with F1DB and with the totals the game keeps; *save data only* on 14 pages: nothing real shown |
| Season in the bar (0.1.338) | An address with an unknown season, a remembered season, a season chosen inside a window laid out as a page, back to the entire career, reload: the bar, the address and the page agree |
| Sideways scrolling (0.1.338) | 38 pages at 390 px: none |
| Console and Core on the pages (0.1.338) | On a real career: everyday questions, two years, a line that nothing knows, a shape typed on a page and carried out in the Core, putting windows away, the menu kept open, the Core behind the page switched off, reduced motion: as described after two corrections (a crash on everyday words, and a picture that stayed invisible under reduced motion) |
| axe-core on what was new in 0.1.286 | `/patterns`, `/compare/seasons`, the Collider, overview and settings at 1440 px in both looks and at 390 px: a switch lower than 24 px, corrected with more room around it; nothing else except links that lie half under the bottom line until the page is scrolled |
| Import in the browser (0.1.131) | A file that is no save, cancelling, a lost connection, success and a duplicate each end as described |
| Chart export (0.1.131) | 17 charts on 16 pages saved as PNG and looked at, on dark, light and transparent ground |
| Interaction script (0.1.131) | Look, accent, chart settings after a reload, full screen, table view, reset, car address, search, print: 16 of 16 |
| Two saves (0.1.254) | A stored career against a file of the same base, against a file of another career and against itself, on the page and as a window, in both looks and at 390 px: as described. While a file was read and compared the browser sent no request but `GET` |
| The Core from nearby (0.1.254) | Distances ×1 to ×9 on a real career, moving and at rest, both looks; closing the last window brings the Core to the middle; search and console light up the career while typing. Speed on a graphics card not measured |
| axe-core on what was new in 0.1.254 | `/compare/saves`, sprint qualifying, calendar and the Core at 1440 px in both looks and at 390 px: a list of tabs that held another button. Corrected, no finding afterwards |
| Windows of the Core (0.1.226) | On a real career: moving an edge between three windows, crosshair, linked rows, CSV, picture, replay with three windows open, links that open several, going back to the page before: as described, no errors. About 20 frames a second with three windows during a replay, drawn by software; not measured on a graphics card |
| Selecting and the rest of the site (0.1.226) | Frame, narrowing, menu of the right button on a point, a name and nothing, double click, a part of the career by dragging and by a line, season keys, *In the Core*, dropping a save and another file: as described, no errors |
| axe-core on the Core (0.1.226) | Nine sets of windows and two new shapes at 1440 px in both looks and at 390 px: arrows and cells below 24 px, column heads whose name left out the visible number, and a chart that could not be scrolled by keyboard. Corrected; no finding afterwards on the pages that had one |
| Before the career (0.1.190) | Two real saves imported over the careers stored before: history added, no result touched. Switch checked on five pages and in the Core: 12 of 12 |
| axe-core on the ten pages changed in 0.1.190 | 1440 px dark and 390 px light: no sideways scrolling and no finding, except two checkboxes of a table that lie half under the edge of the window until the page is scrolled |
| axe-core, WCAG 2.0 to 2.2 A and AA (0.1.183) | 46 pages at 1440 and 390 px in both looks and at 820 px in light, and globe, wall, board, table and show of the Core at 1440 and 390 px: no finding, except a few controls that lie half under the edge of the window until the page is scrolled |
| Sideways scrolling | None on these pages at the three widths |
| Core: steps in the history | Opening, asking, a record, another season, a page and back, a link from a page, a reload, back and forward: 11 of 11 |
| Core: letting go, table, picture, year | 12 of 12, on a real career |
| Growing from a save | Two real saves: every table counted once and never backwards, nothing goes on after a failed store, a second import starts empty |
| Independent review of the changes since Build 0.1.156 | 15 findings, among them shared records given to one holder and a season still running that was not named; all corrected and checked again |
| Independent review (0.1.131) | 8.6 of 10, target of 9 not met ([scores](archive/design/CRITIC_REVIEW_0.1.131.md)) |

Upgrade from an older database, agreement of points with the game and the printed season report were last checked for Build 0.1.30;
the calculations of results have not changed since, and the database only gained tables.

## Not covered

- Browser tests in CI. The browser checks above are scripted and started by hand.
- Saves of other game builds, and saves made during a session.
- Behaviour under many simultaneous visitors.
