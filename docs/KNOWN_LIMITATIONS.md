# Known limitations

| Area | Limitation | Status |
|---|---|---|
| F1M24 extraction | Table/column mapping is unverified; no real save tested | **Blocked** on a real F1 Manager 24 save file |
| F1M24 extraction | Race dates, fastest laps and dates of birth (unless `DOB_ISO` exists) are not imported | Planned after verification |
| F1M24 extraction | Names stored as localisation keys are shortened heuristically (last key segment) | Needs the game's string tables or a verified mapping |
| F1M24 extraction | DatabaseEditor's exact save layout could not be read (source blocked for automated access) | Read it via a local clone or GitHub UI |
| Security | No authentication; web imports are therefore disabled in production unless `ALLOW_WEB_IMPORTS=1` | Planned |
| Upload size | Web uploads limited to 19 MB (Vercel request limit 20 MiB) | Use `npm run import:save` for larger files |
| Performance | Statistics are computed per request from facts; fine for tens of seasons, may need SQL aggregation or materialised views at larger scale | Monitor |
| Standings | Tie-break uses countback only; the game's own rules may differ | Verify against the game |
| Data | Only F1 (no F2/F3), main race, sprint and qualifying; no lap or telemetry data | By design for milestone 1 |
| Tests | No automated browser test suite yet | Planned |
| Deployment | No Vercel project or hosted database provisioned yet | Needs owner's accounts |
| AI/ML | Not started (thesis 2.6–2.7) | Planned, intentionally deferred |
| Theory | Thesis chapters 1.1–1.6 not yet written | Planned |
