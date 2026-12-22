# 01 Art director: visual identity for BELACIK.COM Fusion

## 1. Diagnosis: why it reads as generated

1. **Card kit everywhere.** Every block is the same white 6 px box with a "Bold title / grey subtitle" header strip (`_dashboard`, `_seasons_101`, `_drivers_232`, `_races_277`, `_data_import`). One container shape for a chart, a table, a podium and a help text means no hierarchy.
2. **The KPI strip.** A row of 5–6 equal cells with label, big number and grey caption opens every page (`_dashboard`, `_seasons_101`, `_drivers_232`). Several hold trivial values ("Sprint weekends 4", "DNF rate 0.0%"). This is the default dashboard opener.
3. **Flat warm-grey minimalism, the look the client rejected.** The canvas is #f5f4f2 with white boxes and a muddy brown band (#312d2a). The only dark surface is the analysis console set inside a light page (`_analysis`), so the product has two personalities.
4. **Typography has no voice.** Geist sets everything at nearly one weight. Page titles are 26 px bold with no character. Label-over-value pairs repeat ("Career / Development fixture (fictional data)" on `_seasons_101` and `_paddock_finances`). The driver name is split over two sizes ("Elias / Marrow", `_drivers_232`).
5. **Toy infographics.** The pastel gold, silver and bronze podium blocks take about 300 px to show three names (`_dashboard`, `_races_277`). The form chips are pastel squares (`_drivers_232`).
6. **Default ECharts.** There is a centred legend row on top, a round marker on every point, and dashed lines to tell teammates apart. Top-6 colours collide: two blues, two reds, two cyans (`_dashboard`, `_seasons_101`).
7. **Badge noise.** The amber fixture band, a "Fixture" badge next to every title, boxed "In progress" and "Completed" tags, and a "Measured"/"Calculated" pill on all 13 parameter rows (`_analysis`). When everything carries a badge, nothing stands out.
8. **The landing page is a template.** It has a 45 %-width hero screenshot with unreadable content, a 3-cell fact row ("Account / None needed"), feature rows ending in "→" links, an "01/02/03" how-it-works list, three thumbnails shrunk to illegibility, and a middle-dot footer ("Fusion · Build 0.1.18") (`full_.png`). Empty states are a centred icon, a line and a button inside a huge empty box (`_paddock_finances`).

## 2. Concept: "Timing screen / Classification sheet"

The product takes its two surfaces from the two artefacts every race weekend produces. The first is the pit-wall **timing screen**: dark, dense and monospaced where time is shown, with purple, green and yellow meaning best, improved and caution. The second is the **printed classification sheet** that the FIA timing service publishes after each session: white paper, black tables, nothing decorative. The app is the screen, and the public site and docs are the sheet.

**Decision: hybrid, split by job, never mixed on one page.**
- **Dark, everywhere under `app/(app)`:** dashboard, seasons, races, drivers, teams, analysis, compare, operations, data. Today's `.console` becomes the norm rather than the exception, and team colours already go through `onDark()`.
- **Light ("paper"):** the landing page outside its showcase band, `/docs/*` and `/about`. These pages are for long reading, and the sheet metaphor holds there.
- **Why:** the client asks for an engineering workspace with personality, and reading dense tables for hours suits a dark, low-glare surface (ATLAS, RaceWatch, Grafana). Documentation and the first impression need print-grade legibility. The split follows the existing route groups, so it is cheap and coherent.

## 3. Tokens

### App: timing screen (dark)
| Token | Hex | Role |
|---|---|---|
| `canvas` | **#161A1F** | App background (slate graphite, not #111) |
| `surface-1` | **#1C2127** | Panes, table body, sidebars |
| `surface-2` | **#232931** | Table headers, toolbars, top bar, menus |
| `surface-3` | **#2C333C** | Hover, selected row, pressed |
| `line` | **#333B45** | 1 px dividers and borders; `line-strong` #47515D for inputs |
| `text-1` | **#E6EAEF** | Primary |
| `text-2` | **#A3ADB9** | Secondary, column headers |
| `text-3` | **#808B98** | Muted (about 5:1 on canvas) |
| `accent` | **#45B7D1** | Interaction only: focus ring, active tab marker, links, primary button (text #0E1A1F on it) |

**Timing semantics** (reserved; never used as series or decoration):
- Purple **#A970FF** marks the best value in the set (one cell per column).
- Green **#36C26E** marks an improvement or positive change.
- Yellow **#F2C94C** marks a warning or caution, and also the demo-data flag.
- Red **#F0564B** marks danger, a DNF or an error.

**Brand red** on dark is #E0513D and is used only for the wordmark dot and the active nav marker.

**Data series:** team colours come first, via `onDark()`. For non-team categorical series, use this order: #4EA1F3, #F29D38, #3FC1B0, #EC6A86, #C7CF55, #A9B4C2. Series never use purple, green or red. Teammates share the team hue: driver 2 gets a 2 px dashed line at 70 % opacity. Points have no markers except at hover and at the line end, where the end label replaces the legend. Gain and loss use the green/red diverging pair.

### Public site: classification sheet (light)
- Paper #FFFFFF, `paper-2` #F2F4F6 (cool, not cream).
- Ink #14181D, `ink-2` #4A5360, `ink-3` #6B7480.
- Rule #D6DBE1. Accent on light is #0F7A93 (AA on white). Brand dot #C74634.

### Type
- **Archivo** (Google Fonts, variable, `wght` 100–900 plus `wdth` 62–125, loaded with `axes: ['wdth']`) is the only text family. Width is the hierarchy:
  - condensed (`wdth` 75) for page titles, KPI values, positions and the landing headline;
  - normal (100) for UI and body.
  - Why: it has a grotesque, signage-like build that suits timing boards, it is not one of the usual defaults (Inter or Geist), and it removes the need for a second display family.
- **JetBrains Mono** (Google Fonts) is for timing and identifier values only: lap times, gaps, driver codes, build hash and routes. It is never used for labels. Why: timing screens are monospaced, and the client cites JetBrains tools.
- Archivo figures use `tnum` in all data (`.num`).

| Role | px / line-height | Weight | Width | Tracking |
|---|---|---|---|---|
| Landing display | 72 / 72 | 700 | 75 | -0.02em |
| Landing h2 | 32 / 36 | 600 | 75 | -0.01em |
| App page title | 24 / 28 | 600 | 75 | -0.005em |
| Pane title | 14 / 20 | 600 | 100 | 0 |
| Body (site) | 17 / 28 | 400 | 100 | 0 |
| Body / UI (app) | 13 / 20 | 400 | 100 | 0 |
| Table cell | 13 / 16 (row 28 compact, 32 default) | 400; values 500 | 100 | 0 |
| Column header / caption | 12 / 16 | 500, text-2 | 100 | 0.01em, sentence case |
| KPI value | 28 / 32 | 600 | 75 | 0 |
| Mono value | 12.5 / 16 | 450 | n/a | 0 |

**Radius:** 0 for table cells and full-bleed panes; 2 px for inputs, buttons, tags and tabs; 4 px for menus, dialogs, popovers and landing screenshots. Pills are not used.

**Spacing:** 4 px base. App rhythm is 4/8/12/16/24. Site rhythm is 8/16/24/48/96. Pane padding is 12 px, and the section gap on the site is 96 px.

**Shadows:** none on panes; only floating layers get one (`0 8px 24px rgb(0 0 0 / .45)`). Gradients and glows are not used.

## 4. The one memorable element per surface

- **App: the purple best.** In every comparable column (standings, classification, qualifying, compare, season grid, head-to-head) the single best value is set in purple #A970FF at weight 600. Improvements vs the previous round are green. Anyone who has watched F1 timing reads this instantly. It replaces the podium blocks, form chips and most badges.
  - The rule is defined once in `lib/analytics`: best = min or max by metric direction, ties all purple, missing values are never best. It is documented on `/docs/methodology`.
  - Everything else in the app stays monochrome slate plus team colours.
- **Landing: the annotated drawing.** One real, full-bleed screenshot of the analysis workspace sits at 1:1 scale on a dark band. It carries 5 numbered callouts with 1 px leader lines, in the style of an engineering drawing:
  1. parameter list with provenance;
  2. shared cursor;
  3. driver chips;
  4. range statistics;
  5. export and link.
  - A key below lists what each callout does. The numbers are reference keys, not a fake sequence.

## 5. Landing art direction

### Hero (paper, left-aligned, 12-column grid, max 1200 px)
- The wordmark is the headline: "BELACIK**.**COM Fusion" at 72 px Archivo condensed 700, with the red dot only. The brand is the name in type, so the name gets the scale.
- Below it, one sentence at 20 px in ink-2: "Career analytics for F1 Manager 24. Import a save and read standings, race classifications, comparisons and team operations; the file is parsed in your browser."
- Actions:
  - "Open the app": primary, accent fill, 2 px radius, 40 px tall;
  - "Read the documentation": 1 px ink border;
  - "Source on GitHub": text link.
- No arrows and no fact row.
- The hero ends with a hard horizontal cut into the dark band. That paper-to-screen edge is the page's single dramatic moment.

### Section sequence
1. **Workspace band** (dark #161A1F, full-bleed): the annotated drawing, with the caption "Analysis workspace, demo career (fictional data)".
2. **What it reads from the save**, set as a real classification-style table rather than cards:
   - columns: Area | Contents | Provenance (Measured / Calculated / Not in the save) | Open (route in mono);
   - the "Not in the save" rows (lap times, telemetry, tyre stints) are shown honestly.
3. **Three working views:** season grid, race classification and driver compare. Each screenshot is **cropped to the meaningful region at 1:1** (for example, only the classification table), not a shrunk whole page. The layout is one large view on the left and two stacked on the right, with left-aligned captions and the route in mono.
4. **How a save is handled:** 3 real steps, so numbering is legitimate.
   - Laid out as a horizontal process with the data path: `.sav` on device → canonical dataset → validated import.
   - Set next to "Method and limits" (keep the current content).
5. **About the project:** thesis context, author, rights. Two short paragraphs and links.
6. **Footer** (dark slate, ties back to the app):
   - wordmark;
   - three columns (Product, Documentation, Project): GitHub, Instagram, Maturitná práca, Changelog;
   - a bottom row with "© 2026 BELACIK.COM, all rights reserved", "Not affiliated with Frontier Developments, Formula 1 or the FIA", and the build number in mono, as separate cells with no middle dots.

### Screenshot framing
- 1 px border #2C333C and 4 px radius. No browser chrome, device mockups, tilt, shadow or glow.
- Captured at 2× DPR from the **new dark UI** and the demo fixture, then regenerated in `public/screens`. Every caption states that the data is fictional.

## 6. Self-review against the AI-tell list

| Tell | Status / change made |
|---|---|
| Cream + terracotta | Paper is cool #FFFFFF / #F2F4F6. The brand red is confined to the wordmark dot. |
| Near-black + acid accent | My first draft was #0E0E0E + papaya orange + Barlow Condensed, which is the default "motorsport dark", so I **rejected** it. The canvas is now slate #161A1F and the accent is a desaturated cyan used on under 2 % of pixels. Colour comes from team colours and the reserved timing semantics instead. |
| Broadsheet zero-radius | The radius follows a hierarchy (0/2/4). The classification table appears once, on the landing page, because the subject justifies it; it is not the layout system. |
| SaaS card kit | Panes, split views and full-bleed regions are divided by 1 px lines. The title/subtitle header strip and the KPI strip are removed; at most 3–4 KPIs sit inline in the page header row. The podium becomes a 3-row table. |
| Big-number hero | My first idea was "13 parameters / 0 uploads" as the hero, so I **replaced** it with the wordmark plus the annotated drawing. |
| ALL-CAPS eyebrows / labels above everything | Labels are sentence case. Label-over-value blocks become one 32 px context bar (career, season select, demo flag). Uppercase appears only in data such as driver codes. |
| Middle-dot meta, "→" links | Both are removed from the footer, links and captions. |
| Mono for small labels | Mono is used only for timing and identifier values. |
| Fade-up section motion | None. Motion is limited to menus, dialogs, bar growth and cursor sync, and is off under reduced motion. |
| Badges | The fixture badge appears only once, on the context bar: a yellow flag stripe (3 px #F2C94C top edge plus the text "Demo career, fictional data"). Provenance moves from pills to one 6 px glyph column: filled for measured, ring for calculated, with a legend. |
| Generic empty states | An empty state is an inline row in the pane where data would be. It names the missing tables and the action ("Import a save with operations data"), with no big icon or empty box. |

**Implications for the lead:**
- CLAUDE.md, `docs/UI_DESIGN_SYSTEM.md` and `globals.css` currently say "light theme, Oracle Redwood". This direction supersedes that and must be written back.
- `SERIES_COLORS` in `charts/palette.ts` gets the list above.
- The Geist imports are replaced by Archivo and JetBrains Mono in the root layout.
