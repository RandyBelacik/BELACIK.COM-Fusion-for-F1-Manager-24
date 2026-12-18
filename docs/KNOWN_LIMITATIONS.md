# Known limitations

| Area | Limitation | Status |
|---|---|---|
| F1M24 extraction | Mapping verified on one save (build 1.11.0, first career season). Later seasons of a long career and other game builds are untested | Each import cross-checks points against the game's standings and reports the result |
| F1M24 extraction | Seasons before the career start are skipped (the game only stores partial history for them) | By design |
| F1M24 extraction | Names stored as localisation keys are shortened heuristically (last key segment, e.g. "Ed"); multi-part keys may lose words | Needs the game's string tables |
| Security | No accounts: a workspace is protected only by its secret link (128 random bits). Anyone who has the link can view and delete that workspace | Accounts can claim workspaces later |
| Security | Abuse limits are per workspace; a client can create many workspaces. No IP rate limiting | Add rate limiting (e.g. Vercel Firewall) if abused |
| Storage | Neon free plan: 1 GB per project. Workspaces unused for 90 days are deleted | Monitor usage |
| Upload size | Saves up to 100 MB are parsed in the browser; very large saves may be slow on weak devices | — |
| Performance | Statistics are computed per request from facts; fine for tens of seasons, may need SQL aggregation or materialised views at larger scale | Monitor |
| Standings | Tie-break uses countback only; the game's own rules may differ | Verify against the game |
| Data | Only F1 sessions (no F2/F3 results); no lap or telemetry data | By design |
| Analysis | The workspace's x axis is the championship round: strategy, tyre, braking or lap-pace analyses of professional tools need lap and telemetry data the save does not contain. Championship position per round shares ties instead of applying countback | By design; see docs/research/motorsport-software-analysis.md |
| Analysis | "Recently viewed" is stored per browser (localStorage) and filtered to records of the current workspace | By design (no accounts) |
| Data | The game's own per-season record (driver page) can differ from the totals derived from imported results; both appear on the driver page and are not reconciled | Investigate which sessions the game counts |
| UI | Grid preferences (columns, row density) are stored per browser, not per workspace | By design (no accounts) |
| Tests | Browser parsing is tested in Node (same code path) and manually in Chromium; no Playwright suite in CI | Planned |
| AI/ML, predictions | Not implemented; theory (1.6) and design (2.6–2.7) written | Planned; outputs will be separate from measured data and labelled |
| Data | The F1M24 adapter never produces the statuses DSQ or DNS (the save's result tables do not mark them), so those counts are always 0 for real saves; values the save holds but are not stored (each driver's race fastest-lap time, qualifying stage and Q1/Q2 laps, career start date) are listed in docs/DATA_INVENTORY.md | Extend the adapter |
| UI | No global season switcher: Overview, Calendar, Analysis and Operations each keep their own `?season=` | Planned |
| Design | Independent review ended at 7.95/10 (target 9): uniform panel structure, no row actions in tables, overview standings not linked to its chart, breadcrumb depth follows the navigation | See docs/design/CRITIC_REVIEW.md |
| Design | Not adopted from the design team: a global season control, collapsible rail, j/k and [ ] keys, gap-to-leader toggle, strip plots | Considered, see docs/design/VISUAL_AUDIT.md |
| Site | Landing page screenshots show the fictional demo career; screenshots from a real save are not used because saves are personal data | By design |
| Theory | Sources in MATURITNA_PRACA.md are checked bibliographically; the author must read them before quoting pages | Author |
- Extended data: the meaning of contract positions 6 and 7 and the units of part stat values (`UnitValue`)
  are not verified; they are shown as stored and marked. Careers imported before the extended data was
  added must be imported again to show it.
