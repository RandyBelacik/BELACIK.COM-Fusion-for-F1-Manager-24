# Frontend technology

Audit for Build 0.1.131 (23 December 2026): what the interface is built with, what was evaluated instead, and what it
costs the visitor. Sizes are gzip, measured by bundling the smallest useful import; versions are those current on that day.

## State before the change (Build 0.1.99)

| Area | Finding |
|---|---|
| Identity | Correct and quiet. Every page had the same grammar: title, table, note. Nothing showed that the subject is a car |
| Overview | Seven panels of equal weight; the state of the title fight had to be read out of a table |
| Car | Part values were spread over a constructor tab and a development table, without meaning and without a picture |
| Charts | Good interaction, no settings, no picture export, three different sets of tools |
| Import | One line of text on the button. A failure did not say at which stage it happened; no way to cancel; a lost connection ended on the general error page |
| Landing | Alternating picture and text; captures of Build 0.1.29 |
| Weight | 445 KB of scripts on most application pages, because ECharts was in the shared bundle and the rail fetched every page ahead |

## Decisions

| Technology | Verdict | Reason |
|---|---|---|
| Next.js 16.5 | **Keep** | Static shells, streaming and server-only data access are used on every page. Vite 8 would mean writing routing, streaming and the server layer again without a gain a visitor could notice |
| React 19.3 `ViewTransition` | **Add, sparingly** | Part of React already; used for tabs only |
| CSS and Web Animations | **Keep** | Covers every motion used. Motion 15 costs 38 to 59 KB, GSAP 3.15 28 KB and has its own licence |
| Apache ECharts 6.1 | **Keep, load on demand** | Linked panels, zoom and SVG output are needed. 199 KB, now fetched only when a chart is on the page |
| D3 7, Plotly 4, SciChart 6, Highcharts 13 | Reject | D3 would mean writing the interaction by hand; Plotly basic is 407 KB; SciChart and Highcharts restrict free use |
| Canvas, Three.js 0.188, React Three Fiber 9 | Reject | 135 to 253 KB and a 3D model with rights to be cleared, for a drawing that has to be readable, printable and selectable part by part |
| Hand-written SVG car | **Add** | About 12 KB, recoloured with CSS, every part is an element, no asset of the game or of a team |
| Tailwind CSS 4 | **Keep** | Tokens and layout; one stylesheet |
| Radix 1.9, shadcn/ui | Reject | Native `dialog`, links as tabs and one small popover cover the need; Radix adds 31 KB and a second style |
| WebGL 2 without a library, for the Core | **Add** (after Build 0.1.131) | 17,000 to 26,000 points cannot be SVG elements. cosmos.gl and three.js were considered: the first computes a force layout, whose positions mean nothing, the second is far more than two shaders and a blur need |
| lucide-react | **Keep** | One icon per page; the icons of car parts are drawn for Fusion on the same grid |
| html-to-image and similar | Reject | 98 KB. Pictures are drawn again as SVG by our own code, which also places title and legend |

No dependency was added to the application. `sharp`, which the capture script already used, is now declared as a
development dependency.

Sources: react.dev/blog (React 19.3), motion.dev/docs/react-reduce-bundle-size, gsap.com/community/standard-license,
scichart.com/community-licensing, highcharts.com/education, ECharts handbook (Canvas vs. SVG), ui.shadcn.com changelog.

## Measurements

Production builds on the same machine, cold cache, 1440 × 900, processor slowed down four times, network not slowed
down, median of three runs, waiting 2.5 s after the network is quiet so that charts and prefetching are counted.

| Page | Scripts (KB) | Fonts (KB) | Requests | LCP (ms) | Blocking time (ms) |
|---|---|---|---|---|---|
| Landing page | 392 → 258 | 420 → 273 | 38 → 44 | 300 → 228 | 152 → 87 |
| Overview | 445 → 438 | 420 → 273 | 97 → 53 | 1108 → 828 | 568 → 533 |
| Analysis workspace | 445 → 407 | 420 → 313 | 85 → 26 | 700 → 752 | 861 → 510 |
| Car development | 445 → 225 | 420 → 273 | 88 → 36 | 616 → 724 | 148 → 55 |
| Import | 445 → 199 | 420 → 273 | 84 → 21 | 324 → 276 | 121 → 3 |

Layout shift was 0 to 0.016 and is 0. Read the times with care: three runs scatter by up to 400 ms, and with an unlimited network
they mostly show the work of the processor. What is certain is the amount sent.

- The chart engine and the export code are loaded when needed; the settings of a chart when they are opened.
- The rail fetches a page ahead when the pointer or the focus reaches its link, not all twenty at once.
- Italic and monospaced fonts are no longer preloaded (the monospaced one is again since Build 0.1.583, every page uses it at once).
- **Not everything got faster to its first picture.** The largest text of the analysis workspace and of car development appeared 50 to
  110 ms later in this test, in an earlier run up to 400 ms. Style sheets grew from 14 to 19 KB. The overview stays the heaviest page.

## Reading less often (Build 0.1.583)

Measured on one machine with a career of 53 races, a database that answers 20 ms late and five connections; the time until the whole
page has arrived. The delay is an assumption that makes waiting visible, not a measurement of the hosted database.

| Page | Database questions | Time (ms) |
|---|---|---|
| Dashboard | 44 → 25 | 477 → 345 |
| Seasons | 28 → 12 | 275 → 203 |
| Drivers | 24 → 17 | 369 → 242 |
| Constructors | 23 → 16 | 325 → 195 |
| Data of the Core | in one go | 716 → 551, kept: 121 |

- The loaders in `services/data.ts` and `services/extended.ts` are wrapped in React's `cache`: one request asks a question once. Their
  result is shared within the request and must not be changed by its reader. `cache` does nothing in a route handler.
- `careerText` (`services/core.ts`) keeps the text of the last three careers in the memory of the server. The key holds the newest import,
  the row of the career and the named circuits; whose career it is, is asked every time. A new server instance starts without it.
- The name in the top bar is set in a subset of Archivo Italic that holds only its letters (`src/app/fonts`, 9 KB, SIL Open Font License).
