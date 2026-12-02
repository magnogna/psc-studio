# Architettura Sincronizzazione — PSC Studio (FASE 4A)

Questo documento descrive l'architettura di sincronizzazione personale multi-dispositivo di PSC Studio, con WebDAV come unico provider iniziale.

## Stato

Documento di analisi e progettazione (FASE 4A). Nessuna implementazione di sincronizzazione è stata effettuata in questa fase.

---

## 1. Principi fondamentali

| Principio | Descrizione |
|-----------|-------------|
| **Local-first assoluto** | Ogni dispositivo mantiene una propria copia locale in IndexedDB. L'applicazione funziona offline. |
| **Sincronizzazione personale** | Un singolo utente su più dispositivi appartenenti allo stesso utente. Nessuna collaborazione multiutente. |
| **WebDAV unico provider iniziale** | Primo e unico provider implementato nella prima versione. |
| **Nessun server centrale PSC Studio** | Nessun account, nessun database centrale, nessun servizio di sincronizzazione proprietario. |
| **Dati cifrati prima del trasferimento** | Tutti i dati personali sono cifrati prima di lasciare il dispositivo. |
| **Server WebDAV non legge i contenuti** | Il server conserva solo dati cifrati. |
| **Sincronizzazione bidirezionale** | Modifiche su qualsiasi dispositivo possono essere propagate agli altri. |
| **Sincronizzazione opzionale** | Disattivata per impostazione predefinita. Configurata direttamente dall'utente. |
| **Prima sincronizzazione manuale** | La prima configurazione richiede interazione esplicita dell'utente. |
| **Sincronizzazione automatica facoltativa** | Disattivata di default, attivabile esplicitamente. |

---

## 2. Perimetro della prima versione

### 2.1 Incluso

- Sincronizzazione personale tra più dispositivi dello stesso utente.
- WebDAV come provider di archiviazione remota.
- Sincronizzazione manuale disponibile.
- Sincronizzazione automatica facoltativa (disattivata di default).
- Versionamento e rilevamento dei conflitti.
- Ripristino delle revisioni precedenti.
- Credenziali WebDAV specifiche di ciascun dispositivo.

### 2.2 Escluso

- Collaborazione multiutente.
- Condivisione di progetti tra professionisti differenti.
- Permessi e ruoli.
- Modifiche simultanee da utenti differenti.
- Collaborazione in tempo reale.
- Account PSC centralizzati.
- Provider diversi da WebDAV (Google Drive, Dropbox, ecc.) nella prima versione.
- Sincronizzazione in background continua non garantita dall'architettura statica.

---

## 3. Dati da sincronizzare

### 3.1 Inclusi

| Categoria | Esempi |
|-----------|--------|
| Progetti | Dati del cantiere, committenti, responsabili, imprese |
| PSC / POS | Contenuto completo del documento |
| Documenti e allegati | File personali caricati |
| Modifiche e annotazioni | Bozze, revisioni, note |
| Archivi personalizzati | Copie locali di elementi importati |
| Elementi modificati | Dati necessari al ripristino dello stato |
| Metadati | Versione e sincronizzazione |

Tutti i dati personali sono cifrati prima del caricamento.

### 3.2 Esclusi

| Categoria | Motivo |
|-----------|--------|
| Cataloghi JSON pubblici | Dati generali, scaricabili da Codeberg Pages |
| API key OpenRouter | Esclusa per impostazione predefinita (scelta esplicita separata) |
| Credenziali WebDAV | Specifiche di ciascun dispositivo, non sincronizzate |
| Password principale | Non sincronizzata, specifica del dispositivo |
| Chiavi crittografiche in chiaro | Mai sincronizzate |

---

## 4. Architettura modulare

### 4.1 Separazione responsabilità

Il Sync Manager non accede direttamente e indiscriminatamente a IndexedDB. Utilizza interfacce controllate verso:
- Persistenza locale (IndexedDB tramite moduli esistenti).
- Sistema di cifratura (src/lib/security/).
- Provider remoto (tramite interfaccia comune SyncProvider).

### 4.2 Struttura indicativa

```
src/lib/sync/
├── types.ts              # Tipi condivisi (stati, risultati, revisioni)
├── sync-manager.ts       # Coordinatore principale
├── sync-orchestrator.ts  # Orchestrazione fasi sincronizzazione
├── sync-state.ts         # Stato sincronizzazione (in attesa, in corso, errore, ok)
├── sync-manifest.ts      # Manifest remoto e locale
├── sync-diff.ts          # Calcolo differenze tra versioni
├── sync-integrity.ts     # Verifica integrità file e metadati
├── sync-errors.ts        # Errori tipizzati sincronizzazione
├── sync-queue.ts         # Coda operazioni sincronizzazione
├── version-manager.ts    # Gestione versioni e revisioni
├── conflict-manager.ts   # Gestione conflitti e scelte utente
└── webdav/
    ├── webdav-client.ts  # Client WebDAV (operazioni HTTP)
    ├── webdav-config.ts  # Configurazione connessione WebDAV
    ├── webdav-types.ts   # Tipi specifici WebDAV
    └── webdav-errors.ts  # Errori specifici WebDAV
```

### 4.3 Interfaccia comune SyncProvider

Progettata per supporto futuro multi-provider (Google Drive, Dropbox) senza modificare il motore centrale.

Operazioni previste nell'interfaccia:
- Connessione e verifica credenziali.
- Verifica capacità del provider.
- Lettura file.
- Caricamento file.
- Creazione e gestione cartelle.
- Verifica esistenza risorse.
- Eliminazione controllata risorse.
- Recupero metadati.
- Gestione identificativi remoti.
- Operazioni condizionali (ETag, se supportate).
- Gestione errori.
- Disconnessione.

---

## 5. Archivio remoto

### 5.1 Formato

L'archivio remoto è indipendente dal database IndexedDB. È versionato e contiene dati cifrati.

Struttura indicativa:
- Manifest remoto.
- Chiave del vault protetta.
- File di progetto cifrati.
- Allegati cifrati.
- Revisioni immutabili.
- Metadati di sincronizzazione cifrati.

### 5.2 Requisiti

| Requisito | Descrizione |
|-----------|-------------|
| Non caricare IndexedDB direttamente | Il database locale non viene copiato tal quale. |
| Nomi file non personali | Niente nominativi, indirizzi, nomi committenti nei nomi file. |
| Metadati limitati | Anche i metadati non cifrati sono minimi e documentati. |
| Versionamento | Formato remoto versionato per future migrazioni. |
| Dati cifrati | Tutto ciò che è personale è cifrato prima del trasferimento. |

---

## 6. Client WebDAV

### 6.1 Operazioni da verificare

Prima dell'implementazione (FASE 5B), verificare supporto per:

| Operazione | Scopo |
|------------|-------|
| OPTIONS | Scoperta capacità server |
| PROPFIND | Elenco risorse e metadati |
| GET | Download file |
| PUT | Upload file |
| MKCOL | Creazione cartelle |
| MOVE | Spostamento/rinomina risorse |
| DELETE | Eliminazione controllata |
| ETag | Richieste condizionali e controllo modifiche |

### 6.2 Requisiti

- Utilizzo esclusivo di HTTPS.
- Verifica obbligatoria della compatibilità CORS (applicazione browser-only su hosting statico).
- Nessun proxy server o backend per aggirare CORS.
- Client verifica capacità del server e dichiara limitazioni.
- Gestione credenziali in sicurezza (nessun salvataggio in chiaro, nessuna trasmissione a servizi diversi da quello configurato).
- Procedura di test connessione e verifica permessi lettura/scrittura.

---

## 7. Credenziali WebDAV

| Requisito | Descrizione |
|-----------|-------------|
| Indipendenti dalla password principale | Non correlate al vault di cifratura. |
| Configurabili per dispositivo | Ogni dispositivo ha le proprie credenziali. |
| Conservate esclusivamente localmente | Non sincronizzate, non incluse nei backup del vault. |
| Modificabili senza cambiare password principale | Operazioni separate. |
| Eliminabili in qualsiasi momento | L'utente può disconnettersi. |
| Non usare password principale come WebDAV | Password o token applicativo separati. |
| Preferire token applicativi | Quando supportati dal server. |

---

## 8. Modalità di sincronizzazione

| Modalità | Stato predefinito | Descrizione |
|----------|-------------------|-------------|
| Manuale | Disponibile | L'utente avvia la sincronizzazione esplicitamente. |
| Automatica | Disattivata | Attivabile esplicitamente, configurabile. |
| Background continuo | Non dichiarato | Non garantito da architettura statica. |

Lo stato della sincronizzazione è sempre visibile all'utente.

---

## 9. Versionamento e conflitti

### 9.1 Revisioni

Il sistema non sincronizza direttamente il database locale. Utilizza revisioni indipendenti.

Ogni revisione ha:
- Identificativo univoco.
- Identificativo del progetto (pseudonimizzato o protetto).
- Versione precedente.
- Data e ora.
- Identificativo del dispositivo.
- Riferimento ai dati cifrati.
- Verifica di integrità.

### 9.2 Rilevamento modifiche

- Modifiche locali (rispetto all'ultima revisione sincronizzata).
- Modifiche remote (rispetto all'ultima revisione locale).
- Eliminazioni.
- Confronto revisioni.

### 9.3 Gestione conflitti

Se due dispositivi modificano lo stesso progetto partendo da una revisione comune, il conflitto viene rilevato.

Nella prima versione **non sono effettuati merge automatici** di modifiche complesse.

L'utente può:
- Conservare la versione locale.
- Recuperare la versione remota.
- Conservare entrambe le versioni come copie separate.

### 9.4 Protezione dalle sovrascritture

Non cancellare una revisione precedente finché la nuova revisione non è stata caricata e verificata.

---

## 10. Ripristino delle revisioni

Prevedere sistema per recuperare revisioni precedenti:

- Visualizzare revisioni disponibili.
- Identificare versione attualmente utilizzata.
- Recuperare versione precedente.
- Creare copia di sicurezza prima del ripristino.
- Annullare ripristino non ancora confermato.

Non cancellare automaticamente le revisioni precedenti. Prevedere politica configurabile di conservazione con limiti documentati.

---

## 11. Affidabilità e interruzioni

| Situazione | Gestione |
|------------|----------|
| Connessione interrotta | Sincronizzazione interrompibile e riprendibile. |
| Spazio insufficiente | Errore mostrato, nessuna cancellazione dati. |
| Credenziali non valide | Errore mostrato, richiesta di reinserimento. |
| Conflitti | Rilevati e presentati all'utente. |
| Server non disponibile | Errore mostrato, riprova manuale. |
| Errori integrità | File non considerato valido, nessun overwrite. |
| File remoti incompleti | Non considerati completi finché verificati. |

Un caricamento interrotto non è considerato completato. Il manifest remoto è aggiornato solo dopo verifica disponibilità e integrità dei file.

Non cancellare automaticamente dati locali o remoti in caso di errore.

---

## 12. Interfaccia utente

Sezione dedicata nelle impostazioni. L'utente deve poter configurare:

- URL WebDAV.
- Nome utente.
- Password o token applicativo.
- Cartella remota.
- Test di connessione.
- Test di lettura e scrittura.
- Stato sincronizzazione.
- Sincronizzazione manuale.
- Sincronizzazione automatica facoltativa.
- Disconnessione dal server.
- Recupero dell'archivio.
- Consultazione delle revisioni.

L'interfaccia distingue chiaramente tra dati locali e dati sincronizzati.

---

## 13. Compatibilità con cifratura ed esportazioni

| Componente | Cifratura | Note |
|------------|-----------|------|
| Database locale | Sì | Contenitore cifrato. |
| Archivio remoto | Sì | Dati cifrati prima del trasferimento. |
| Backup PSC Studio | Sì | File cifrato. |
| PDF esportato | No | Standard, condivisibile. |
| DOCX esportato | No | Standard, modificabile. |
| DSF2 esportato | No | Interoperabilità CerTus. |
| Cataloghi pubblici | No | Dati generali, non personali. |

La sincronizzazione non modifica contenuto o formato dei file esportati.

---

## 14. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/SYNC-ARCHITECTURE.md` | Questo documento |
| `docs/SYNC-ENCRYPTION.md` | Cifratura dati sincronizzati |
| `docs/SYNC-WEBDAV.md` | Dettagli tecnici WebDAV |
| `docs/SYNC-CONFLICTS.md` | Gestione conflitti e ripristino |
| `docs/LOCAL-ENCRYPTION-ARCHITECTURE.md` | Cifratura locale e gerarchia chiavi |
| `docs/EXPORT-AND-BACKUP-ARCHITECTURE.md` | Esportazioni e backup |

---

## 15. Conferma perimetro FASE 4A

Questo documento descrive solo l'architettura di sincronizzazione progettata. Nessuna implementazione del client WebDAV, nessuna sincronizzazione, nessun archivio remoto creato, nessuna credenziale gestita.
