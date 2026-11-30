# PSC Studio — audit Fase 0

Valutazione del repository del 29 novembre 2026, secondo le istruzioni master. Nessuna attivazione Cloud, migrazione, implementazione AI o riscrittura del motore DSF2.

## 1. Funzionalità presenti e riutilizzabili

- Parser/writer DSF2, conservazione delle sezioni non modificate, bozze locali IndexedDB.
- Editor di campi e testi, creazione da modello esistente, archivi locali di anagrafiche e file DSF2.
- Inserimento di fasi con figli collegati tra sezioni, Gantt modificabile, matrice rischi.
- Relazione PSC, Fascicolo, Gantt e rischi stampabili attraverso il browser. Non è un generatore PDF autonomo.
- React 19, TanStack Start/Router, Tailwind 4, componenti Radix, pako, Bun e Vitest: da mantenere.
- Il manifesto contiene Vite `8.1.5`, non Vite 7 come nel documento master: nessun downgrade effettuato.

## 2. Problemi realmente riscontrati

| Problema | Evidenza | Intervento Fase 0 |
|---|---|---|
| La seconda modifica in archivio annullava la prima | Nel browser: città Roma → Milano, poi indirizzo; dopo ricarica città tornata Roma | Aggiornamenti atomici IndexedDB e patch del singolo campo |
| Aggiunte concorrenti nell'archivio potevano perdersi | Test con due aggiunte concorrenti fallito prima della correzione | Stesso aggiornamento atomico, senza nuova dipendenza |
| Campione DSF2 versionato contenente anagrafiche | Presenza verificata di nomi e indirizzi compilati, senza riprodurli nel report | Eliminato dal checkout corrente; test convertiti a dati sintetici |
| Test multi-blocco dipendente da un upload esterno | `catch { return; }` produceva un successo anche senza eseguire il controllo | Test multi-blocco sintetico, sempre eseguito |
| Timer bozza non annullato alla chiusura | Percorso `closeFile()` non cancellava il timer | Cancellazione esplicita; test dedicato |

La rimozione del campione **non cancella la cronologia Git già esistente**. Valutare accesso al repository e una bonifica separata della cronologia con il proprietario; non è stata riscritta in questo intervento. Il campione non era in una cartella pubblica dell'app.

Altre criticità da consolidare, non corrette speculativamente:
- Il parser salta sezioni con decompressione non valida se ne trova altre leggibili: manca un resoconto esplicito delle sezioni scartate.
- Decompressione senza budget esplicito: file molto grandi possono bloccare o esaurire la memoria del browser.
- Inserimento ricorsivo senza rilevamento dei cicli e senza transazione di tutte le sezioni: archivi malformati o target mancanti possono causare copie parziali.
- Bozze: errori di IndexedDB non mostrati all'utente; resta da verificare la concorrenza tra salvataggio già avviato e chiusura. La correzione del timer riguarda soltanto il salvataggio ancora pendente.
- Testi RTF modificati convertiti in testo semplice e poi RTF minimale: perdita di formattazione; nessun editor rich text presente.
- `parseIt()` accetta date impossibili normalizzandole; Gantt e rischi non hanno ancora test dedicati completi.
- Stampa: unione per solo titolo può scartare schede omonime con misure differenti; schede specialistiche mancanti, impaginazione/indice non professionali, numeri 115/118 fissi anziché configurabili.
- Molte asserzioni TypeScript non-null preesistenti; da ridurre in interventi mirati, non tramite riscrittura.

## 3. Rischi e limiti DSF2

- Firma osservata `AAMVHFSS`; settori 0x800 a offset 0x138, payload 2016 byte e coda 32 byte.
- Sezioni individuate tramite settori indice; massimo 504 riferimenti per indice, catene ricostruite con euristiche e limite di 64 passi.
- Dati `AACS`, intestazione chunk a 0x80; zlib in blocchi da 1 MiB con lunghezze e campi di controllo.
- XML in cache DOM; solo sezioni dirty serializzate. Test ora controllano anche i settori grezzi delle sezioni intatte e l'identità dell'intero file senza modifiche.
- Checksum/campi di controllo non decifrati: copiati dai chunk originali, oppure zero per nuovi chunk. Nessun algoritmo inventato; compatibilità CerTus **non verificata**.
- Crescita con settori aggiunti consentita soltanto entro gli indici già disponibili; oltre la capacità viene lanciato `CapacityError`. Non esiste un limite universale di 1 MiB compresso: dipende dalla catena indice originale.
- Anomalia concreta: `BITMAP_OFF = 0x938` mentre `BASE = 0x138`; il ramo `byte < BASE` non può essere eseguito per i nuovi settori. Il commento sulla mappa dello spazio libero non descrive un aggiornamento effettivo. Non corretto senza evidenza del formato reale.
- Quando il file cresce, sono copiati metadati/trailer non interpretati; eventuali byte finali fuori dai settori interi non sono conservati dal percorso di crescita. Necessarie verifiche con CerTus prima di modificare questi comportamenti.
- I test sintetici verificano regressioni del parser interno, **non** conformità al formato proprietario. La verifica reale richiede Windows e CerTus, inclusi modifica corta, crescita, aggiunta fase, file multi-blocco e riapertura.

## 4. Funzionalità mancanti rispetto all'obiettivo

Utenti/ruoli/organizzazioni, progetti e cantieri centralizzati, archivio strutturato condiviso, autorizzazioni, storage privato, versioni/backup/audit, import/export JSON, POS, DOCX, modelli documentali e PDF professionali; provider AI selezionabili, Ollama, RAG e verifica assistita. Non sono funzionalità già implementate.

Non riscontrata una seconda implementazione del motore DSF2. `archive.ts` gestisce schede salvate, `insert.ts` contenitori DSF2: sono responsabilità differenti, non duplicati da eliminare.

La maggior parte delle dipendenze UI è utilizzata dai componenti del template, anche se non dalle pagine PSC. `@tanstack/router-plugin` e `vite-tsconfig-paths` non hanno import diretti in `src`, ma la configurazione gestita include queste funzioni. Non rimosse dipendenze senza una verifica dell'intero grafo e dell'hosting.

## 5. Modifiche minime e piano tecnico per le fasi successive

1. **Stabilizzazione:** resoconto sezioni DSF2 illeggibili e budget decompressione; inserimento prevalidato con rilevamento cicli e rollback; errori bozze espliciti; test Gantt/date, RTF e rischi. Motore binario invariato finché non ci sono nuove evidenze. Chiudere i test reali CerTus con l'utente.
2. **Backend, solo dopo stabilizzazione:** definire contratti validati e schema PostgreSQL con organizzazioni, membership/ruoli, progetti/cantieri, documenti/revisioni, fasi e relazioni con rischi/misure/risorse. Migrazioni additive; isolamento per organizzazione e storage privato con accessi autorizzati e URL temporanei.
3. **Decisione hosting prima della Fase 2:** FastAPI/Python non può essere ospitato dentro questa applicazione pubblicata. Per mantenerlo serve un servizio esterno gestito dal proprietario, con hosting, endpoint HTTPS, autenticazione, backup e costi da definire; qui è possibile predisporre il contratto e collegarlo, non fingere di averlo distribuito. Alternativa supportata direttamente: Lovable Cloud per PostgreSQL, autenticazione, storage e funzioni applicative TanStack. Non sostituire silenziosamente la richiesta FastAPI e non avviare ora nessuna delle due opzioni.
4. **Cloud:** interfaccia progetti innestata nell'app esistente; sincronizzazione esplicita, nessun upload automatico dei file oggi locali. Documenti originali conservati come versioni private; gestione conflitti/revisioni e politica backup/restore verificata prima della collaborazione.
5. **Documenti:** modello dati strutturato condiviso PSC/POS e generatori separati; modelli versionati, indice/numero pagina, DOCX e PDF ripetibili; confronto testo e pagine con riferimenti privati. Non ricavare obblighi normativi da generazione AI.
6. **AI, per ultima:** adapter comune con provider/modello, consenso esplicito prima di inviare dati, segreti lato server, output con fonte/stato/verifica umana. Accesso RAG solo ai dati autorizzati; pgvector soltanto se necessario. Ollama su macchina dell'utente richiede una connessione raggiungibile e sicura: un servizio cloud non può chiamare il localhost dell'utente.

Prima di implementare autenticazione, raccogliere i dati profilo necessari; non creare tabelle o ruoli anticipatamente.

## Verifiche

- Baseline: 12 test esistenti passati in questa sessione, incluso l'archivio multi-blocco disponibile nell'upload.
- Nuovi test archivio: tre fallimenti osservati prima della correzione.
- Verifica finale: **20 test passati in 8 file**, con massimo 2 worker; nessun test dipendente dagli upload.
- Browser: entrambe le modifiche dell'archivio persistono dopo ricarica; controllo a 548×631 senza scorrimento orizzontale e senza errori runtime. Ultimo controllo automatico dell'app: `build OK`.
- Nessuna verifica reale CerTus e nessuna certificazione di completezza normativa dei documenti.

## Sviluppo

`bun install`, `bun run dev`, `bunx vitest run`. Conservare la configurazione hosting esistente; non introdurre un secondo frontend.
