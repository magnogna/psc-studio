# Documentazione Architettura — PSC Studio

PSC Studio è un'applicazione web statica, local-first, per la gestione della documentazione di sicurezza nei cantieri.

## 1. Panoramica

- **Nome:** PSC Studio
- **Tipo:** applicazione web statica (SPA con routing lato client)
- **Hosting:** Codeberg Pages (statico)
- **Repository:** Codeberg (Git)
- **Backend:** nessuno (nessun VPS, nessun database centralizzato, nessuna API proprietaria)
- **Persistenza dati personali:** IndexedDB nel browser dell'utente (tramite `idb-keyval`)
- **Lingua dell'interfaccia:** italiano

## 2. Stack tecnologico

| Tecnologia | Ruolo |
|------------|-------|
| React 19 | Interfaccia utente |
| TypeScript | Tipizzazione |
| TanStack Start / TanStack Router | Routing e rendering |
| Vite 8.1.5 | Build tool e server di sviluppo |
| Tailwind CSS 4 | Styling |
| Radix UI | Componenti accessibili (primitivi) |
| idb-keyval | Accesso a IndexedDB |
| pako | Compressione/decompressione zlib (DSF2) |
| Vitest | Test unitari |

Nessuna dipendenza obbligatoria da servizi a pagamento. Nessun riferimento a piattaforme di sviluppo visuale proprietarie.

## 3. Architettura local-first

Tutti i dati personali dell'utente rimangono nel browser:
- Progetti, cantieri, PSC, POS
- Fascicoli, cronoprogrammi, modifiche alle fasi
- Documenti importati e generati
- Preferenze personali e configurazioni non segrete

Gli archivi JSON condivisi (catalogo conoscenze) sono ospitati su Codeberg Pages e caricati dinamicamente dall'applicazione. Non sono incorporati nel bundle JavaScript.

## 4. Struttura directory

```
psc-studio/
├── data/                      # Archivi JSON condivisi (pubblicati su Codeberg Pages)
│   ├── manifest.json          # Manifest centrale dei cataloghi
│   ├── schemas/               # JSON Schema per ogni tipologia di entità
│   ├── fasi-lavorative/
│   ├── lavorazioni/
│   ├── rischi/
│   ├── misure-preventive/
│   ├── macchinari/
│   ├── attrezzature/
│   ├── dpi/
│   ├── materiali/
│   ├── procedure/
│   └── normativa/
├── dist/                      # Output della build (incluso dist/data/ copiato automaticamente)
│   ├── client/                # Asset frontend
│   ├── server/                # Asset server SSR
│   └── data/                  # Copia di data/ per la pubblicazione statica
├── scripts/
│   └── copy-data.mjs          # Script di copia data/ → dist/data/ durante la build
├── docs/                      # Documentazione tecnica
├── public/                    # Asset statici (favicon, robots.txt)
├── src/
│   ├── components/            # Componenti UI (dsf2, ui)
│   ├── hooks/
│   ├── lib/                   # Librerie (dsf2, archive, error-reporting, utils)
│   ├── routes/                # Route TanStack Router
│   ├── test/                  # Test Vitest
│   ├── router.tsx
│   ├── routeTree.gen.ts
│   ├── start.ts
│   ├── server.ts
│   └── styles.css
├── package.json
├── vite.config.ts
├── tsconfig.json
├── vitest.config.ts
└── README.md
```

## 5. Motore DSF2

Il parser/scrittore DSF2 si trova in `src/lib/dsf2/`. È interamente lato client. Non è stato modificato nella FASE 3. Vedi `docs/DSF2.md` per i dettagli.

## 6. Archivi JSON condivisi (FASE 3)

Gli archivi delle conoscenze (fasi, rischi, macchinari, ecc.) sono pubblicati su Codeberg Pages. Il manifest centrale si trova in `data/manifest.json`. Vedi `docs/DATA-ARCHITECTURE.md` per il modello dati completo, gli schemi e le regole di separazione tra cataloghi e progetti.

## 7. Intelligenza artificiale OpenRouter (FASE 4 — da implementare)

L'integrazione con OpenRouter sarà modulare in `src/lib/ai/`. La chiave API dell'utente sarà mantenuta solo in memoria durante la sessione, mai salvata. Vedi `docs/AI-ARCHITECTURE.md` (da redigere).

## 8. Codeberg Pages (FASE 5 — da implementare)

Build statica, base path, URL relativi, pubblicazione file JSON e asset. Vedi `docs/CODEBERG-DEPLOYMENT.md` (da redigere).

## 9. Privacy e sicurezza

- Nessuna credenziale nel repository.
- Nessun dato personale nei test.
- Gli archivi pubblici contengono solo dati generali e non personali.
- La chiave API OpenRouter non viene mai persistita.

Vedi `docs/PRIVACY.md` (da redigere).

## 10. Backup e ripristino

Backup esportabile e ripristino dei dati locali tramite JSON. Vedi `docs/BACKUP.md` (da redigere).

## 11. Test

I test si trovano in `src/test/` e `src/lib/dsf2/*.test.ts`. Si eseguono con `bun run test` (o `bunx vitest run`).

## 12. Sviluppo

```bash
bun install       # installa le dipendenze
bun run dev       # server di sviluppo
bun run build     # build statica (cartella dist/)
bun run preview   # anteprima della build
bun run test      # esegue i test
bun run lint      # esegue il linter
```
