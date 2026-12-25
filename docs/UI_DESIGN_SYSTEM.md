# UI design system

Direction since Build 0.1.156: **a reactor in a dark room**. Fusion is taken by its word: the career is plasma held in a ring. Near-black
with a violet cast, one hot colour (plasma pink) for what is chosen, linked or live, mono type for everything the machine says, wide Archivo
for names and titles, square corners. The signature is [the Core](CORE.md), which is also the opening of the public site.

After Build 0.1.338 the light left the Core and went into every page: **each page opens with a picture painted in light from its own data, with the name
of the page set huge into it, and is calm below** (see *Stages*). Boxes, corner ticks and small framed figures are gone; hairlines, room and large type
hold a page together. Tables keep their contrast, alignment and team colours, because they are read for hours.

It was asked for by the author with ten reference pictures (particle fields, plasma, annotated point clouds). What was taken from
other work and what was avoided is under *Interaction patterns*.

Earlier directions and their reviews are in `docs/archive/design/`; the technical choices with sizes and measurements in
[FRONTEND_TECHNOLOGY.md](FRONTEND_TECHNOLOGY.md).

Brand: **BELACIK.COM Fusion**, subtitle "for F1 Manager 24". Fusion is the product; BELACIK.COM is the parent
brand. Since Build 0.1.22 the supplied lockups are used where they read well:

| Asset | Where | Rule |
|---|---|---|
| `public/brand/belacik-com-fusion-light.png` (1466 × 326, white BELACIK.COM, gradient FUSION) | Landing hero headline, max 46 rem wide, `alt="BELACIK.COM Fusion"` | Dark surfaces only; served unoptimised to keep its edges |
| `public/brand/belacik-com-light.png` (1466 × 147, white) | Site footer, 176 px wide, "a BELACIK.COM project" | Dark surfaces only |
| `docs/assets/brand/fusion-for-f1-manager-24-{dark,light}.png` (1875 × 625) | README, switched by the GitHub theme through the `#gh-light-mode-only` / `#gh-dark-mode-only` fragments | Not used on the site |

Inside the application the brand stays the name set in type (`layout/Wordmark`): at the rail's 44 px height
the two-line lockup would be unreadable. The lockups are never recoloured, cropped, stretched or placed on
paper. The favicon (`src/app/icon.svg`) is a plain "F", a typographic placeholder rather than a mark.

## Surfaces

| Surface | Where | Look |
|---|---|---|
| Application, dark (default) | `[data-shell="app"]` | Canvas #07060A with a dotted floor, panes #0D0B12, headers and controls #18131F, sunken #040306 |
| Application, light | `html[data-look="light"]` | The instrument bleached: bone paper #F1EEEA, black ink, black plates. Every colour has its own light value |
| Public site | `app/(site)`, `data-theme="dark"` | The dark tokens, whatever the look of the application |
| Season report, printouts | `app/(report)` | Light tokens |

**The whole save first.** A page about the career shows every season; a season is a filter that is seen in the top bar and let go there. A page about the running of a season (calendar, qualifying,
reliability, pit stops) starts with the newest and offers the others. Where both make sense, the title says which it is.

What lies **before the career** is hatched, carries `.past-only` and disappears with one switch (`fusion:before`, `data-before` on
`<html>`), also from the rail. Its page stays reachable by address.

`lib/appearance.ts` holds look (dark, light, system), accent (six), density of tables and motion. A short script in the
document head applies them before the first paint, so nothing flashes. The dark tokens sit inside `@media screen`, so
printouts use the light values. Variables that are built from other variables (`--section`, `--row-hover`,
`--matrix-base`, `--chevron`) are re-declared per surface, because a `var()` resolves where it is declared.

## Depth while scrolling

The picture of a page stays behind while the words pass over it, the line over each part is run through by a light as the part comes into view, and its title moves into place
(`stage/stage.css`). The scroll position drives this on the compositor (`animation-timeline`), without a script; browsers without it, reduced motion and *Motion: off* show the page at rest. A title is
never below a third of its strength, so nothing has to be waited for.

## Stages

A stage (`components/stage`) is the opening of a page: a canvas from edge to edge under the bar, the name of the page in it at up to 106 px, a line of
scope, at most three figures, and one sentence that says how the picture is read. Below 1024 px the picture stands above the words.

| Rule | Reason |
|---|---|
| Every mark is a stored or calculated value of the career in view, for the season in view where one is chosen | A picture without data would be a poster of nothing. Where there is nothing to draw the stage is bare |
| One idea for each page, taken from what the page is about: a race is its final gaps, a season its points as a crown, a comparison two grounds and the border between them, qualifying one wire of pole with every driver as far off it as the median gap | A page is recognised before it is read |
| The picture carries its sentence (`reads`) and a description for those who do not see it (`label`), and everything in it is also text or a table on the page | The canvas is never the only way to something |
| Light is computed: a hot white core, a skirt in the colour, a bloom drawn from a small copy of the picture. `paint` shines, `words` stays sharp above it | Names and figures stay readable |
| Light look: the same drawing in ink, multiplied onto bone paper, without glow | It is a page of its own, not the dark one inverted |
| It opens once (1.5 to 2.6 seconds, one item after the other) and then only lives slowly. Reduced motion and *Motion: Off* show the last frame at once | Motion confirms, then leaves the reader alone |
| It draws only while it is on the screen, at 30 frames a second after the opening | The page below stays quick |
| Pointing at a row lights its thing in the picture, and the other way round, wherever both lead to the same page | Picture and table are two views of one set |

Below the opening most pages have one more lit section, which answers the question the page is opened for: every season of a driver as a skyline, the figures of two sides as beams that push against each
other, money in and out as streams, the fastest pit stop cut into its stages. After that come the tables.

`light.ts` holds the brushes (`tube`, `halo`, `word`, `tint`, `outline`, a small camera), `canvas.tsx` the life of a canvas (size, pointer, opening, bloom, item under
the pointer, link of an item), `stage.tsx` the frame with the title. One file `<name>-light.tsx` for each picture.

**Every picture can be taken in hand** (`canvas.tsx`): drag turns what has depth and moves what is flat, `Shift` or two fingers move, the buttons, a pinch or `Ctrl` with the wheel zoom, a double click
or the reset button brings it back, and one button opens it over the whole window (`Esc` closes). Arrow keys, `+`, `−` and `0` do the same. A page still scrolls when the wheel turns or one finger moves up over a picture. Opened over the window, a picture can come out again from its beginning and be saved as a PNG
(`keep.ts`). In the dark look the picture a page opens with throws its light on what stands below it (`.stage-air`), and it leans with a device held in a hand (`lib/tilt.ts`).
What burns brightest in it draws a thin line of light to both sides, the mouse brightens what is under it, and the ground is taken out before the light is spread (`bloom` in `light.ts`), so that the dark stays black. A picture is drawn in one steady rhythm, at every frame of the screen or at every second or third where it is dear, the same while it comes out and afterwards, and it falls asleep slowly (`canvas.tsx`). All of it is put together at a quarter of the size and laid over the picture in one copy. Below 720 pixels a picture spreads about half as much light, because its marks lie closer together; the Core measures its own mean brightness and lowers its exposure (`uMean` in `core/gl.ts`).
A picture follows a hand at every frame the computer can draw; at rest it is drawn at every second one and its spread light at every fourth.

**Computer first** (asked for by the owner, 2026-12-25). Up to 1920 by 1080 one rem is 16 px. On a larger window the page grows with it, by a sixth at 2560 by 1440 and by half at most: the rule is the font size of `html` in
`globals.css`, and canvases, charts and the names in the Core ask `lib/text-scale.ts` for the same number (`tests/desk.test.ts` compares the two). So sizes are written in rem; only hairlines and light stay in px. Under a page without a picture the mouse
carries a light with fine rulings (`layout/lamp.tsx`): two layers that are moved, nothing is painted. From page to page the old one sinks back and the new one comes forward (`template.tsx`, `page-in` and `page-out`), while menu, bar and console stand still.

`stops.tsx` (where in a race cars stopped), `slopes.tsx` (a table on two dates) and `weekends.tsx` (points of every weekend) are sections made of rows, with their rules in `stage-pieces.css`.

An empty workspace shows the reactor without light (`cold-light`), and so does the page for an unknown address.

## Information architecture

Route groups keep every URL: `src/app/(site)` is the public site (landing `/`, documentation `/docs/*`, project page
`/about`) with its own header and footer, `src/app/(app)` is the application, and `src/app/(report)` holds the
printable season report on white paper. Navigation is defined once in `layout/nav.ts` (`APP_NAV`, `DATA_NAV`,
`SITE_NAV`) and drives the left rail, the mobile sheet, the breadcrumbs and the command menu.

The application uses a **left rail** (`layout/app-shell.tsx`) that lists every page, one level under its group, like
Grafana or DataGrip. Below 1024 px it becomes a sheet opened from the top bar. The **top bar** holds the breadcrumbs
(group, page, then the driver, constructor or race), the career and season in view, and search. Beside the search stands the mute button of the site. The rail shows the sign of every page at all times, in groups parted by a line; the page in view is a plate in the accent that travels to the next one. Pointed at, or reached by the keyboard, a sign says its name and what is on the page beside it. The button at its top, Ctrl and B, or *Menu* in the settings switches between signs alone and signs with names; the choice is kept, is the same beside the Core, and the page makes room. It never opens by itself and never lies over the page: until Build 0.1.743 it opened under the pointer, which the owner found to behave strangely. The chosen season is
carried from page to page in the address (`lib/context.ts`), so a drill-down from a season stays in it.

| Group | Pages |
|---|---|
| Core | The Core `/core`: the start after an import |
| Championship | Overview `/dashboard`, Seasons `/seasons`, Season log `/log`, Calendar and results `/races`, Drivers `/drivers`, Constructors `/teams`, Posters `/poster`, Before the career `/before` |
| Analysis | Analysis workspace `/analysis`, Patterns and records `/patterns`, Qualifying `/qualifying`, Reliability `/reliability`, Compare drivers and constructors `/compare/*`, Compare seasons `/compare/seasons`, Compare saves `/compare/saves`, Career states `/career` |
| Operations | Car engineering `/car`, Contracts and market, Finances, Car development, Facilities, Pit crews (`/paddock/*`) |
| Data | Import a save, Data explorer, Field coverage, Import history, Workspace and careers (`/data/*`), Appearance and charts `/settings` |

Detail pages (season, race, driver, constructor) open on a summary and keep the rest in tabs whose names are the
question they answer. The tab is part of the address.

Active item: its sign with a ring of light in the accent, which travels to the next page. Driver, constructor, race and season pages have a button that opens the same thing in the Core. Icons:
lucide-react, 16 px, stroke 1.75, one distinct icon per page (they identify pages in the rail), never
decorative.

## One look for pages and Core

Pages and windows are the same instrument, so they share their parts:

| Part | Same on both |
|---|---|
| Ground | The stage of the page. Pages without one have the Core behind their title, dimmed and without names. The Core itself fills its page from edge to edge; bars, side panels and console lie on it without boxes |
| Line at the lower edge | The console, with the button for the windows and the terminal. Windows open over a page as they do over the Core |
| Panes | Pages: no frame, a hairline above, the title in wide Archivo at 20 px and more, tools at the right. Windows: dark glass with one line on top, title at 16 px |
| Tabs | Mono, underlined in the accent; plates are left to choices |
| Tables | Head on the ground of the pane with one line under it, mono column names, numbers aligned; while a page moves the column names stay under the bar (and under the tabs), as long as the table fits its width (`ui/fit-box`, `lib/use-fits`) |
| Sheets | *Patterns* and *Compare seasons* are windows laid out as pages (`core/sheet`), so both can never differ |
| Colour | The accent for the first side, its counter-colour for the second (`second` in `lib/appearance.ts`), in seasons, saves and the picture |

From a page into the Core the picture of the page grows into it. Reduced motion and *Motion: Off* leave out this step and the turning.

## Tokens (`src/app/globals.css`, Tailwind 4 `@theme static`)

| Token | Dark | Light | Use |
|---|---|---|---|
| `bg` / `bg-2` | #07060A / #040306 | #F1EEEA / #F8F6F3 | Canvas / sunken |
| `panel` / `elevated` / `selected` | #0D0B12 / #18131F / #32101F | #FBFAF8 / #E9E5E0 / #F9DFE8 | Panes / headers, controls, hover / selected rows |
| `line` / `line-strong` / `control` | #251E2E / #453A53 / #7F718F | #DCD6D0 / #BDB4AE / #83797C | Hairlines / outlines / borders of inputs |
| `fg` / `fg-2` / `fg-3` | #F5EFF6 / #C6BBCB / #9D91A4 | #120E14 / #4A414B / #665C66 | Text levels |
| `plate` / `plate-ink` | accent / #0A0508 | #120E14 / #FBFAF8 | What is chosen: tab, segment, part, primary button, page in the rail. One per group |
| `accent` | #FF4A8D (Plasma) | #BF1650 | Links, focus, sliders, plates. The visitor may choose Cyan, Blue, Green, Amber or Coral |
| `best` | #B9A3FF | #6A3FC8 | The single best value in a comparable set (`.best`) |
| `brand` | #F04CC0 | #B5179E | "Fusion" in the wordmark, nothing else |
| `pos` / `warn` / `neg` | #7CC47F / #FFB454 / #FF7350 | #27692F / #845200 / #B52F1B | Status only. Loss is orange-red, so that it is not taken for the accent |
| `heat-1` … `heat-5`, `div-*` | #1D0E18 … #A9265D | #FBE9EF … #DB5F8A | Shade of a value within its column; stronger = higher |
| `gold` / `silver` / `bronze` | #E3B341 / #C8D4E4 / #D6925F | darker equivalents | Medals as text and marks. Chips use `medal-1` to `medal-3`, the same metals in both looks under dark figures |

`tests/look.test.ts` computes the contrast of every text token on every surface of both looks (4.5:1 or more) and of every accent.
Corners are square. Only menus and dialogs cast a shadow. **Light belongs to data.** It exists where the Core is drawn, on stages, in posters, and in the dark look around the lines that were chosen in a
chart; panes, buttons and tables have none. A gradient is ground only: it leads a picture into the page or keeps words readable over it. A line falls off into a faint area of its own colour, a bar ends in a slanted edge like a beam. In the Core the side panels are dark glass, so that the picture goes on
behind them.

## Typography

**Archivo** (Google Fonts, variable, width axis 62–125, self-hosted by `next/font`) carries names, titles and text. Titles and
headline names (`.display`) are wide and heavy, set upright; running text and table names use the normal width.
**JetBrains Mono** is the voice of the machine: figures (`.num`, tabular), column headers, panel titles, tabs, segments, breadcrumbs,
the console, identifiers. The heavy italic of the supplied lockup (`.brand-cut`) is kept for the wordmark alone. Sizes: 11 px
(captions, column headers) · 12 · 13 (UI and table body) · 15 · 20–32 (titles of sections, figures) · 40–106 (name of a page, headlines of the landing page). Labels are
sentence case; nothing is set in uppercase except data such as driver codes.

## Data presentation rules

- **Best value in purple** (timing-screen convention): `src/lib/analytics/best.ts` defines it once. In a
  comparable set the best present value by the metric's direction is `.best`; ties are all best; missing
  values are never best; nothing is highlighted when fewer than two values exist, when all are equal, or when more
  than three entrants making up a third of the set share the value. Used in
  comparison matrices (ties judged at the shown precision), head-to-head counts, the qualifying best lap and
  the fastest-lap marker. Finishing positions use the podium tones instead (P1 gold, P2 silver, P3 bronze),
  the same rule in tables, podium lists and form rows.
- **Team colours, checked**: `resolveSeriesColors()` (`src/lib/color.ts`) keeps a team colour as long as it is ΔE 15 (OKLab) from
  every line chosen before it, and 8 under simulated protanopia and deuteranopia. A teammate, or a team that looks like an
  earlier one, takes the palette colour farthest from all lines of the chart, so adding a line never recolours the
  others. `teamColor()` returns a value for each look: at least 3:1 on white and on the dark panes. Comparison pages resolve the colours once on
  the server, so the picker chips, the metric matrix key and every chart agree. No dashed lines (a dash
  reads as a forecast).
- **Categorical palette** (`charts/palette.ts`): `#338ced #e76624 #00a888 #e8d36a #7dcff2 #806870
  #f8a8b8 #70c828`. Every pair, not only neighbours, is at least ΔE 16.2 apart and 7.7 under simulated
  protanopia and deuteranopia (the first five, the most an analysis shows: 19.3 and 12.7); all reach 3:1 on the
  pane colour and none is close to the brand magenta. `tests/color.test.ts` checks this.
- **Charts, as they come** (`charts/style.ts`): solid 1 px gridlines, no markers at rest (a value with gaps on both
  sides keeps a dot so it cannot disappear), lines labelled at their end instead of a legend, axis names
  that state the unit, animation off under reduced motion; the right margin is sized to the longest end
  label and labels are spread to a 13 px gap inside the plot. Points-per-round bars are thin, carry their
  value and distinguish a zero-point finish (stub) from a round without a result (hollow circle). Events
  in the analysis lane differ by shape and slot (win gold dot, podium ring, pole diamond, fastest lap purple
  triangle, sprint win ring diamond), so several events in one round sit side by side.
- **Missing is never zero**: missing values render "—" in tables and gaps in charts.
- **Provenance**: measured vs calculated is shown by wording and by fill (filled vs outlined tag), so it
  does not depend on colour.
- **Demo labelling**: a persistent notice at the lower edge of every application page while the fictional demo career is in view, and a
  "Demo" badge in lists that mix it with real careers.
- **Sample and source on the panel**: a panel names how many races its figure rests on and whether it is stored by the
  game or calculated. Below the smallest sample the panel says why it is empty.

## Charts belong to the reader

Every chart that the interface draws can be changed and taken away. The tools are icons in the head of the chart: values as a table,
look, export, full screen, and *whole range* once zoomed. The settings of a drawn chart stand in the top layer at the right edge (on a
phone over the lower half, with the chart scrolled above them), so opening them moves nothing on the page. The pointer moves a
cursor and does not light up lines that were not chosen.

| | Drawn charts (`ChartFrame`, ECharts) | Charts made of rows (`Panel chart="…"`, HTML) |
|---|---|---|
| Colours | Per driver and constructor, for every chart at once: picker, HEX, presets, back to the original | One colour of the marks, where they share one |
| Marks | Line width and style, line, step or bars, points and their size, area, opacity | Size of the marks |
| Frame | Background, grid and its colour and style, both axes, axis labels, legend place, value labels, tooltip, text size, height | Row height, text size |
| Kept | Own settings per chart on top of the settings for all charts; saved looks by name | Per chart |
| PNG | 1, 2 or 4 times the size; dark, light, transparent for dark or light pages; title and legend optional | The same |

**Reading a chart**: the run button uncovers it from the first point to the last with the values beside the lines. Two presses in the chart, or `Enter` twice, mark two places; the changes of every line between
them stand below, and `Esc` or a third press lets go.

A setting that would do nothing for a chart is not offered (no bars for positions, no area for gaps). A colour with too little
contrast is used but the panel says so. Settings are read strictly: unknown keys, sizes outside their limits and anything
that is not a HEX colour are dropped. The picture is not a screenshot: the chart is drawn again as SVG with the fonts inside,
so it is sharp at every size and nothing is cut off. Its subtitle and file name add the driver, constructor and season of the page when
the title lacks them, and its legend explains the shapes of events.

## The car

`components/car/car-solid.ts` builds one solid car in the browser after the main dimensions of the 2022 to 2025 rules, `car-gl.ts` draws it with plain WebGL 2 (no library), and `stage/car-light.tsx` lights it: a dark
studio with a reflecting floor, or an engraving on paper in the light look. Bodywork, cutaway and exploded view move into one another, the camera turns to the chosen part, and the colours of a value lie on the car itself. No model, texture or
livery of the game or of a team is used, and the page says that the shape is the same for everyone. Nine areas are parts of the game; tyres and cockpit can be selected and say that nothing is stored. The row of buttons under the
picture holds every part, so the canvas is never the only way to one. Without WebGL 2 the page says so in one line and works without the picture. The landing page takes the same car apart while it is scrolled.
`car-drawing.tsx` keeps the plan from above for the own team on the overview.

Every statement carries its origin in a tag: *Game value*, *Calculated value*, *Real-world explanation*, *Not directly
measurable*, *Conversion unavailable*. There is no *Estimated value*, because nothing is estimated.

## Motion

Motion confirms a change and is never needed to understand it: the plate slides to the chosen tab, parts leave along the axis they
are mounted on (320 ms), the dots of a table light up when it has been read, menus fade in
(100 ms). A stage opens once and its title rises into it (900 ms; the text is there from the start). The film of the landing page is moved by scrolling and by nothing else. In the Core a line runs from a name, or from the word being typed, to its point, an answer lights up in the order of its dates, and a window that comes to the front sends one wave. After an import the Core grows by date for 14 seconds;
the figure beside it is the number of records drawn at that moment. A name that is pressed in a list moves into the title of the page it opens. Nothing loops except the mark of a running stage, the light that passes over a loading page, the slow turn
of the Core, which stops while something is in view, and its pulse every 7 seconds. What the application does by itself stays rare and small: it begins only when nobody is reading or pressing, and ends with the first movement. `prefers-reduced-motion` or *Motion: Off* removes it.

## Earlier directions

Build 0.1.16–0.1.19 used a light theme with values from Oracle JET 21.1.1 Redwood (warm greys, teal,
Geist). Build 0.1.20 replaced it after the audit in `docs/archive/design/VISUAL_AUDIT.md`; the brand red
was kept until Build 0.1.28 and then gave way to the magenta of the supplied lockup. Builds 0.1.20 to 0.1.99 used
graphite panes with outlined controls, Build 0.1.131 petrol black with white plates and a teal accent.

## Versioning

`Build 0.1.N`, where N is the number of changes listed in `CHANGELOG.md` (`scripts/build-number.mjs`, exposed by
`next.config.ts` as `NEXT_PUBLIC_BUILD_VERSION`/`NEXT_PUBLIC_BUILD_SHA`). Without a changelog it is `0.1.dev`.
Shown at the bottom of the application rail and in the site footer.

## Components (`src/components`)

| Component | Notes |
|---|---|
| `layout/app-shell` | Left rail (all pages, Data group, documentation, build number, shortcuts), top bar with breadcrumbs and search, mobile sheet. Only real routes (`layout/nav.ts`) |
| `site/SiteTopBar`, `site/SitePublicFooter`, `site/DocsNav`, `site/prose` | Public site: paper header with "Open the app", dark three-column footer (product, documentation, project incl. GitHub and Instagram), documentation sidebar and text blocks |
| `core/core-view`, `core/parts`, `core/console`, `core/gl`, `core/marks` | The Core: desk and keys, files and index, console, WebGL drawing, labels. See [CORE.md](CORE.md) |
| `core/windows`, `core/plot`, `core/screen-menu` | Windows over the Core: frame, tabs, choices, bar, menu and ready sets; their tables, lines, bars, marks, radar, matrix and spread, drawn as SVG and HTML with one linked highlight |
| `core/terminal`, `core/use-shell` | Terminal and the state behind it: windows, sets, kept lines |
| `core/pick-view`, `core/menu` | Selection with its counts; menu of the right button |
| `core/profile-view`, `core/board-view`, `core/live`, `core/show`, `core/capture` | Charts and notes of a file, pinboard, championship on a day, guided show as a film (`film.css`), picture and video |
| `layout/drop-save` | A save dropped on any page opens the import with the file chosen; nothing is imported by itself |
| `core/side-picker`, `core/mini-core`, `core/beside` | Two saves: choice of a career or a file, a small still Core of each side, reading a file without storing it |
| `core/deck`, `core/deck-live`, `core/backdrop` | The line at the lower edge of a page with windows over it, and the Core behind the page. Loaded after the page; under a picture the Core is built only when something is typed or pressed or the mouse comes to a way to it |
| `core/shape-gallery`, `core/poster`, `core/life-view`, `core/wait` | All formations as small pictures; the posters: `poster-designs` and `poster-wheel` draw, `poster-kit` holds grounds, colours and words, `poster-draw` puts them together for a format, `poster` is the page around it; the entire career on driver and constructor pages; what is shown while the career is read |
| `before/*`, `ui/span-links`, `data/save-tip` | How far back a table counts, the switch for the real history, *Career / Since / All time*, the advice to keep one save per season |
| `core/sheet` | A window as part of a page: tabs, choices, CSV, copy, *In the Core* |
| `core/seek` | What a line in the console or the search means, told to the picture while it is typed |
| `core/core-notes` | Up to four findings on driver, constructor, race, season pages and the overview; each opens the Core |
| `data/import/import-core` | A save while it is read (one dot per number of rows), then its Core growing |
| `layout/CoreLink`, `layout/Welcome` | Way into the Core from a page; what an empty workspace shows |
| `site/reel` | The film of the landing page: one canvas of the Core that stays in place while its scenes are scrolled through (reactor, the career growing, title fight, globe, questions, shapes), from the graph of the demo career. Scenes overlap by one window, their words take turns on one spot |
| `site/choose-save`, `site/tour` | Choosing or dropping a save on the home page (handed to the import page in memory), and the captures as one large picture with a strip of all of them |
| `stage/*` | Opening of a page: frame with the title, canvas, brushes of light and one picture for each page. See *Stages* |
| `core/reel` | A duel on the Core: two heads of light with their trail, points and position beside them, and the camera that follows |
| `layout/figures` | Headline figures under a title, facts in one line |
| `layout/FormChips` | Form as a row of positions (win in purple, retirement in red, no fills) |
| `analysis/LinkedStandings` | Season page: drivers' standings table linked to the points chart (tick a row to draw it, hover a row to emphasise its line) |
| `race/race-summary` | Top three as a short classification list (no podium steps), race facts (pole, fastest lap, most places gained) and headline numbers, shared by the overview and the race page |
| `layout/FixtureBanner` | "Demo career" notice, shown whenever the fictional career is in view |
| `ui/Panel` | Pane with four levels: primary (the answer of the page), secondary, bare, well. The footer names source and sample |
| `ui/Badge`, `FixtureBadge`, `StatusBadge` | Status semantics |
| `ui/misc` | TeamSwatch, PositionCell, EmptyState, ButtonLink, Skeleton and PageSkeleton (shaped like a page), Explain |
| `.field`, `.field-sm` | One style for inputs and selects: elevated fill, `control` border, chevron per surface, 1 px accent focus ring; 32 px and 28 px |
| `layout/context-bar`, `ui/EntityPicker`, `analysis/state-picker` | Career and season in view, drivers or constructors to compare, two dates to compare. All write to the address |
| `tables/stat-table`, `tables/metric-matrix`, `tables/sortable` | Data tables with sticky headers, sortable columns (`aria-sort`), notes under a column header |
| `tables/DataGrid` | Long browsable lists (drivers, constructors, driver market): toolbar with search, select filters, toggles, result count, column chooser, compact/comfortable rows and CSV export of the rows and columns on screen; the body scrolls inside the panel so the header stays visible; column and density choices persist in localStorage per grid |
| Beams of `tables/DataGrid` and `StatTable` | The column a table is sorted by is drawn as light behind its rows: from the left edge as far as the share of the largest amount, in the colour of the row, loss orange for amounts below zero. Only for amounts where more is more (`BEAMS`), never for places, dates or names |
| `tables/ResultsMatrix` | Season results grid, drivers × rounds: outcome tints (winner, second, third, points, classified, retired), bold = pole, italic = fastest lap, superscript = sprint finish in the points; sticky driver column; every cell has a text description for screen readers |
| `layout/CommandMenu` | Global search (Ctrl/⌘+K or `/`) over pages, seasons, races, drivers and constructors of the workspace (`/api/search`), ARIA combobox with arrow-key navigation; keyboard shortcuts dialog (`?`, `g` + letter) |
| `charts/ChartFrame`, `charts/round-chart` | Frame with the tools, keyboard cursor and zoom; lines and bars over rounds with end labels and gaps for missing rounds |
| `charts/panel-tools`, `charts/export-menu`, `charts/look-panel` | Look and export, loaded when opened |
| `car/car-solid`, `car/car-gl`, `car/PartIcon` | The solid car and its drawing, icons of the parts. See *The car* |
| `dashboard/*` | Seasons in large outlined years, the title fight as one bar for each round, leaders of the career, own car with its points by round |
| `race/season-rows`, `race/round-list` | Seasons and rounds as large lines with winner, grid place and margin |
| `ui/popover` | Small panel under a button, and `Segmented` for one choice out of a few |
| `app/analysis/workspace` | Analysis workspace: parameter browser (search, groups, provenance badge, definition on demand, max 4), driver bar (chips, add, presets: top 3, top 5, teammates; max 5), one ECharts instance holding a grid per parameter plus an event lane (linked axis pointer, one tooltip readout for every driver and parameter, inside + slider zoom on all panels, ←/→/Home/End move the cursor), readout table (at cursor / range summary), parameter definitions. Selection lives in the URL (`?d=`, `?p=`) |
| `analysis/SeasonInsights` | Findings of a season with their sample, each opening the page that proves it |
| `layout/RecordVisit` | Remembers record pages in localStorage for "Recently viewed" in search; only entries that exist in the current workspace's search index are shown |
| `ui/tabs` | Tabs as links: the panel is part of the address, works without script and with the back button |
| `charts/rows` | Row charts in HTML instead of a canvas: bars, dumbbells (two values), strips (distribution), grid to finish. Text stays selectable, and rows stack in narrow containers |
| `explorer/*` | Data explorer: table tree, records, inspector, changes, SQL |
| `data/import-report` | Report of an import: states found, checks, tables not known |
| `report/*` | Print button and layout of the season report; `.report-table` holds the print rules |
| `driver/*`, `team/*`, `race/*` | One view per tab of the detail pages |

## Interaction patterns and where they come from

The analysis workspace (research in `docs/archive/research/motorsport-software-analysis.md`) takes principles,
not looks, from engineering tools: ATLAS (parameter browser, calculated parameters, synchronised
cursor across displays, summary over a range, event markers), Grafana (shared crosshair and zoom,
dashboard state in the URL, panel → detail links) and RaceWatch (one environment where standings,
qualifying, race results and events sit on one time axis). The Data explorer adds the record inspector of
database tools (DBeaver, Datasette): a record opens beside the table, and its references are links.

The grid and search follow patterns of Oracle's data-heavy products rather than copying any of them:
the APEX Interactive Grid (search field, column chooser, row count and download in one toolbar above
the grid) and the Redwood table pattern (toolbar above the table, filters as controls rather than
hidden menus, sticky header). Features that need write access (inline editing, saved reports, bulk
actions) were evaluated and left out, because the app only reads a save: offering them would be
controls without a function. The season results grid follows the convention of encyclopaedia season
tables, which the F1 Manager community tool DatabaseEditor also uses for its season review (used as
inspiration only; no code taken).

The Core takes from the OSINT Framework that a large field is opened branch by branch, and from link-analysis tools such as Maltego
that a thing is a node whose links are the evidence. Interfaces of films are mostly texture: numbers that mean nothing and motion
that never stops. The rule against that is simple: **every point, line, label and number in Fusion is a stored record or is calculated
from them**, except the land and the circuit outlines of the globe, which are open data and labelled so; decoration is limited to frame, ticks and the dotted floor. The price is accepted by the author: the Core has to be learned.
The manual (`help` in the console), a line under each formation and the ordinary pages keep the way in open.

Keyboard: Ctrl/⌘+K or `/` search, `?` shortcuts list, `g` then f/o/s/r/d/t/a/p/c/i/h jumps to a section (f = Core, h = documentation).
On the pages `[` and `]` change the season and the full stop opens the page as windows in the Core.
Shortcuts are ignored while typing in a field. Outside the Core they never use single letters without the `g` prefix, so
they do not collide with screen-reader quick keys in browse mode.

Letting go: whatever can be chosen can be let go in the same place, by a second press, and by a cross or *Clear* where the choice is shown.

## States

Every data view has a skeleton (Suspense fallback), an empty state with a next action (the driver
comparison suggests starting pairs from the standings), and error handling (`app/error.tsx`,
`not-found.tsx`, plain pages with links back into the app). Import lists its stages with their real state and time, can be cancelled
until the data are sent, and ends as imported, duplicate, cancelled or failed at a named stage.

## Accessibility

Skip link, visible focus ring, `aria-current` on navigation, labelled controls, `aria-live` result
counts, `role="img"` + labels on charts, reduced-motion support. Dialogs use the native `<dialog>`
element (focus trapping and Escape handled by the browser). Matrix tints on the dark panes were computed with the WCAG
formula: body text 7.1:1 or more, the small sprint numbers 4.5:1 or more.

## Shine

Light belongs to data, and too much of it hides the data. The calm look is the standard: the glow of a stage (`bloom`, `halo`, `tube` in `stage/light.ts`), of the Core (`uCalm` in `core/gl.ts`) and of drawn bars (`--tame`, `--shed` in `globals.css`) is held back, and what is bright keeps its colour. *Settings, Shine, Full* sets `data-shine` on `<html>` and gives the full strength back. Things that stand behind one another cover one another instead of adding up to white.
