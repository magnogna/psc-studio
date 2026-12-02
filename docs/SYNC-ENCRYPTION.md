# Sincronizzazione e Cifratura — PSC Studio (FASE 4A)

Questo documento descrive come i dati personali vengono cifrati prima della sincronizzazione remota tramite WebDAV, garantendo che il server WebDAV non possa mai leggere i contenuti dei progetti.

## Stato

Documento di analisi e progettazione (FASE 4A). Nessuna implementazione di cifratura o sincronizzazione è stata effettuata in questa fase.

---

## 1. Principio fondamentale

Tutti i dati personali devono essere **cifrati prima di lasciare il dispositivo**. Il server WebDAV conserva esclusivamente dati cifrati e non deve mai poter leggere i contenuti dei progetti.

---

## 2. Modello di cifratura per la sincronizzazione

La sincronizzazione utilizza lo stesso modello di cifratura locale descritto in `docs/LOCAL-ENCRYPTION-ARCHITECTURE.md`, con gerarchia a due livelli:

```
Livello 1: Chiave del vault (casuale)
   └─ Cifra i dati effettivi (progetti, PSC, POS, allegati)
   
Livello 2: Chiave di protezione (derivata dalla password principale)
   └─ Cifra la chiave del vault
      └─ La versione protetta viene conservata localmente e, se configurata, nell'archivio remoto
```

### 2.1 Flusso di cifratura prima del caricamento

```
1. Dati personali pronti per la sincronizzazione (in memoria, decifrati).
2. Cifratura con chiave del vault (AES-GCM, 256 bit).
3. Il file cifrato è pronto per il trasferimento.
4. Caricamento sul server WebDAV tramite HTTPS.
5. Il server riceve solo dati cifrati.
```

### 2.2 Flusso di decifratura dopo il download

```
1. Download file cifrato dal server WebDAV.
2. Verifica integrità crittografica.
3. Decifratura con chiave del vault (recuperata tramite password principale).
4. I dati sono disponibili localmente in IndexedDB cifrato.
```

---

## 3. Chiavi e credenziali

### 3.1 Chiave del vault

- Generata casualmente una volta.
- Cifra i dati effettivi.
- La sua versione protetta (cifrata con chiave derivata dalla password principale) è conservata localmente e, se l'utente configura la sincronizzazione, anche nell'archivio remoto.
- Consente il recupero su altro dispositivo inserendo la password principale.

### 3.2 Password principale

- Non è mai sincronizzata.
- Non è mai conservata in chiaro.
- È specifica di ciascun dispositivo (l'utente la inserisce su ogni dispositivo).

### 3.3 Credenziali WebDAV

- Indipendenti dalla password principale.
- Specifiche di ciascun dispositivo.
- Non incluse nell'archivio sincronizzato.
- Non incluse nei backup del vault (salvo funzione separata e chiaramente autorizzata).
- Gestite localmente su ciascun dispositivo.

---

## 4. Archivio remoto: contenuto cifrato

| Elemento | Cifrato | Note |
|----------|---------|------|
| File di progetto | Sì | Dati personali cifrati |
| Allegati | Sì | File personali cifrati |
| Chiave del vault protetta | Sì | Protetta con chiave derivata da password |
| Manifest remoto | Parzialmente | Metadati tecnici minimi, nessun dato personale |
| Metadati di sincronizzazione | Sì | Se contengono riferimenti personali |
| Credenziali WebDAV | No | Non sincronizzate |
| Password principale | No | Non sincronizzata |

---

## 4. HTTPS obbligatorio

Tutte le comunicazioni con il server WebDAV avvengono esclusivamente tramite HTTPS. Non è supportato HTTP in chiaro.

---

## 5. Compatibilità CORS

PSC Studio è un'applicazione browser-only distribuita tramite hosting statico (Codeberg Pages). Il client WebDAV deve effettuare richieste dirette al server WebDAV configurato dall'utente.

- La compatibilità CORS deve essere verificata obbligatoriamente.
- Se il server WebDAV non supporta CORS per l'origine dell'applicazione, la sincronizzazione non può funzionare direttamente dal browser.
- Non sono introdotti proxy server o backend per aggirare le limitazioni CORS.
- Il limite deve essere documentato all'utente se si verifica.

---

## 6. Integrità e autenticità

Ogni file caricato sul server WebDAV deve includere:
- Verifica di integrità crittografica (hash o MAC).
- Controllo al download prima della decifratura.
- Rifiuto di file corrotti o manomessi.

Il manifest remoto è aggiornato solo dopo aver verificato disponibilità e integrità dei file necessari.

---

## 7. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/SYNC-ARCHITECTURE.md` | Architettura sincronizzazione generale |
| `docs/SYNC-WEBDAV.md` | Dettagli tecnici client WebDAV |
| `docs/SYNC-CONFLICTS.md` | Gestione conflitti e ripristino revisioni |
| `docs/LOCAL-ENCRYPTION-ARCHITECTURE.md` | Architettura cifratura locale e gerarchia chiavi |
| `docs/LOCAL-DATA-MIGRATION.md` | Migrazione dati verso contenitore cifrato |

---

## 8. Conferma perimetro FASE 4A

Questo documento descrive solo la strategia di cifratura per la sincronizzazione progettata. Nessuna implementazione del client WebDAV, nessuna chiave gestita, nessun trasferimento di dati effettuato.
