# Known limitations

| Area | Limitation | Status |
|---|---|---|
| F1M24 extraction | Mapping verified on one save (build 1.11.0, first career season). Later seasons of a long career and other game builds are untested | Each import cross-checks points against the game's standings and reports the result |
| F1M24 extraction | Seasons before the career start are skipped (the game only stores partial history for them) | By design |
| F1M24 extraction | Names stored as localisation keys are shortened heuristically (last key segment, e.g. "Ed"); multi-part keys may lose words | Needs the game's string tables |
| F1M24 extraction | DatabaseEditor's exact save layout could not be read (source blocked for automated access) | Read it via a local clone or GitHub UI |
| Security | No accounts: a workspace is protected only by its secret link (128 random bits). Anyone who has the link can view and delete that workspace | Accounts can claim workspaces later |
| Security | Abuse limits are per workspace; a client can create many workspaces. No IP rate limiting | Add rate limiting (e.g. Vercel Firewall) if abused |
| Storage | Neon free plan: 1 GB per project. Workspaces unused for 90 days are deleted | Monitor usage |
| Upload size | Saves up to 100 MB are parsed in the browser; very large saves may be slow on weak devices | — |
| Performance | Statistics are computed per request from facts; fine for tens of seasons, may need SQL aggregation or materialised views at larger scale | Monitor |
| Standings | Tie-break uses countback only; the game's own rules may differ | Verify against the game |
| Data | Only F1 (no F2/F3), main race, sprint and qualifying; no lap or telemetry data | By design for milestone 1 |
| Tests | No automated browser test suite yet | Planned |
| Tests | Browser parsing is tested in Node (same code path) and manually in Chromium; no Playwright suite in CI | Planned |
| AI/ML | Not started (thesis 2.6–2.7) | Planned, intentionally deferred |
| Theory | Thesis chapters 1.1–1.6 not yet written | Planned |
- Extended data: the meaning of contract positions 6 and 7 and the units of part stat values (`UnitValue`)
  are not verified; they are shown as stored and marked. Careers imported before the extended data was
  added must be imported again to show it.
