## What and why

<!-- What changes for the user, and why. Link the issue if there is one. -->

## How it was checked

- [ ] `npm run typecheck`, `npm run lint` and `npm test` pass
- [ ] `npm run build` passes
- [ ] Changed pages checked in the browser (no console errors)
- [ ] With a real save: `F1M24_SAMPLE_SAV=path npm test` (only for import changes)

## Checklist

- [ ] Every new query is scoped to the workspace (`scoped()` in `src/services`)
- [ ] Missing values render as "—", never as 0
- [ ] New metrics are defined in `src/lib/analytics`, documented in `docs/ANALYTICS_METHODOLOGY.md` and on `/docs/methodology`, and tested
- [ ] Every newly read save field is described in the registry and the lineage (`npm run docs:dictionary`)
- [ ] An older save still cannot change or remove newer data
- [ ] Captures come from the demo career (`npm run docs:screens`)
- [ ] Schema changes come with a generated migration in `drizzle/`
- [ ] Docs (`docs/`, `MATURITNA_PRACA.md`) match what is implemented
- [ ] No saves, `.env` files or credentials committed
