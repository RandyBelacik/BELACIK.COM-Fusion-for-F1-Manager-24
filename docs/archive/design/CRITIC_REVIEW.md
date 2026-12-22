# Independent design review (Build 0.1.20)

An independent critic (a separate reviewer that did not build the interface) scored each design round
from screenshots of every route (1440 × 900 viewport, full pages, iPhone 13) and from the code. The
the full reports were removed in Build 0.1.22. Scores were not adjusted after the fact.

## Scorecard

| Category | Weight | Round 1 | Round 2 | Round 3 |
|---|---|---|---|---|
| Visual identity | 15 | 6.5 | 7.5 | 8.0 |
| Typography | 10 | 7.0 | 8.0 | 8.0 |
| Layout and composition | 15 | 6.0 | 7.0 | 8.0 |
| Navigation and IA | 10 | 7.0 | 8.0 | 8.0 |
| Data presentation | 15 | 6.0 | 7.5 | 8.5 |
| Component consistency | 10 | 6.5 | 7.5 | 8.0 |
| Interaction design | 10 | 6.5 | 7.0 | 7.5 |
| Originality | 10 | 5.5 | 6.5 | 7.0 |
| Landing page | 5 | 6.5 | 7.5 | 8.5 |
| **Weighted overall** | 100 | **6.35** | **7.38** | **7.95** |

Target: 9.0 overall with no category below 8. **Not met.** After round 3 two categories remain below
8 (Interaction 7.5, Originality 7.0). The review loop was stopped there at the author's request.

## What each round fixed

- **Round 1 → 2:** comparison charts drew both teammates in the same blue (now one colour per driver
  for the whole page, teammates always distinct); end labels clipped and overlapping (margin sized to
  the longest label, labels kept inside the plot); half-empty panels (content-sized rows); P1 gold in
  tables but purple in the podium; two danger-button styles; per-row Fixture badges; nav labels that
  did not match page titles; dashed "Calculated" tag; callout discs covering the landing screenshot;
  doubled event glyphs; mobile navigation cut off.
- **Round 2 → 3:** the analysis box plot and readout used team colours while the lines used the
  palette (now shared); irregular position ticks (now P1, P5, P10 …); P2 silver indistinguishable from
  plain text (now filled medal chips); empty columns on driver, team, season, comparison and race pages;
  "Completed"/"Finished" on every row; the fixture named three or four times per header; empty hero half
  and unreadable thumbnails on the landing page.
- **After round 3 (not re-reviewed):** spacing in the "Last 5" cells, one colour mark per plotted
  standings row, "lap-by-lap times" wording on the landing page.

## Remaining weaknesses (from round 3)

Fixable design work:
- Every block is still the same bordered panel with title and subtitle; overview and detail pages
  open with a strip of figures. A less uniform page structure is the main gap to 9.
- Tables have no row actions or inspection beyond links; on the overview, hovering a standings row does
  not pick out its chart line (it does on the season page).
- Breadcrumbs follow the navigation, so Drivers and Constructors (top-level items) have one level less
  than Championship pages.
- The driver results table has a Status column that is empty when every race was finished.
- The two methodology panels start their first rows about 13 px apart.

Inherent limits:
- The save has no lap or telemetry data, so no lap-level views exist.
- The demo career is results only: the five Operations pages show the same explanation for it (they
  are muted in the navigation).
- Fixture data must stay labelled (banner and badges), which the critic counts as repetition.
- Samples are small (8 completed rounds in the demo).
