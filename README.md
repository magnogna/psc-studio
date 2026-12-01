# PSC Studio

Applicazione open-source, statica e local-first per la gestione, consultazione, modifica e generazione della documentazione di sicurezza nei cantieri (PSC, POS, fascicolo dell'opera, cronoprogramma).

## Caratteristiche principali

- **Applicazione web statica** — nessun backend, nessun VPS, nessun database centralizzato.
- **Local-first** — progetti, cantieri, PSC, POS, fascicoli e preferenze restano nel browser (IndexedDB).
- **Hosting su Codeberg Pages** — repository Git su Codeberg, pubblicazione statica.
- **Archivi JSON condivisi** — cataloghi pubblici di fasi lavorative, rischi, macchinari, attrezzature, DPI, materiali, procedure e normativa, aggiornabili senza ricompilare l'app.
- **Importazione ed esportazione DSF2** — lettura e scrittura di file .dsf2 direttamente nel browser.
- **Importazione ed esportazione JSON** — backup e ripristino dei dati personali.
- **Intelligenza artificiale tramite OpenRouter** — chiave API inserita dall'utente e mantenuta solo in memoria durante la sessione.
- **Nessuna dipendenza obbligatoria da servizi a pagamento.**

## Stack tecnologico

- React 19, TypeScript
- TanStack Start / TanStack Router
- Vite, Tailwind CSS 4
- Radix UI (componenti accessibili)
- idb-keyval (IndexedDB)
- pako (compressione zlib)
- Vitest (test)

## Funzionalità

- Parser e writer DSF2 (file .dsf2 di CerTus)
- Editor di sezioni PSC, anagrafica, lavorazioni, rischi, prevenzioni
- Diagramma di Gantt per il cronoprogramma
- Stampa e anteprima PDF del PSC, fascicolo, Gantt e analisi rischi
- Archivio locale di imprese, persone e fasi di lavoro
- Importazione archivi .dsf2 e inserimento elementi nel PSC aperto
- Salvataggio automatico delle bozze nel browser

## Sviluppo

```bash
bun install       # installa le dipendenze
bun run dev       # server di sviluppo
bun run build     # build statica per la produzione
bun run preview   # anteprima della build
bun run test      # esegue i test
bun run lint      # esegue il linter
```

## Privacy e sicurezza

I dati personali restano esclusivamente nel browser dell'utente. Gli archivi JSON pubblici contengono solo dati generali e non personali. La chiave API OpenRouter non viene mai salvata né trasmessa a terzi: viene richiesta all'utente ad ogni sessione e mantenuta in memoria.

## Licenza

Open-source. Vedi il repository per i dettagli.
