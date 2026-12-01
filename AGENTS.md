## Project rules
- All .dsf2 reading/writing lives in `src/lib/dsf2/container.ts` (reverse-engineered format: 0x800 sectors at 0x138, 2016-byte payload, index-sector chains, 1 MB zlib chunks); everything runs client-side so files never leave the user's browser.
- Edits mutate per-section XML DOMs via `store.ts` `mutate()`; only dirty sections are re-serialized so untouched sections stay byte-identical.
- Archive insertion (`insert.ts`) copies items plus linked children across sections via (TpPrnt, IdPrnt) and assigns new IdND values.
- Local archive updates use atomic IndexedDB updates and field patches, not stale full-entry replacements, to preserve consecutive and concurrent edits.
- DSF2 regression fixtures are generated from synthetic data in test helpers; never commit real user documents as fixtures.
- Architecture changes remain staged and documented before implementation; a separately hosted Python API cannot run inside the deployed TanStack app.
- PSC Studio è un'applicazione statica local-first: nessun backend, nessun database centralizzato, nessun riferimento a piattaforme di sviluppo visuale proprietarie.
