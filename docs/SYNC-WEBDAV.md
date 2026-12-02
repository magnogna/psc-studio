# Client WebDAV — PSC Studio (FASE 4A)

Questo documento descrive i dettagli tecnici previsti per il client WebDAV di PSC Studio, in preparazione dell'implementazione nella FASE 5B.

## Stato

Documento di analisi e progettazione (FASE 4A). Nessuna implementazione del client WebDAV è stata effettuata in questa fase.

---

## 1. Principi fondamentali

| Principio | Descrizione |
|-----------|-------------|
| **WebDAV unico provider iniziale** | Primo e unico provider implementato nella prima versione. |
| **Nessun server centrale PSC Studio** | L'utente configura il proprio server WebDAV. |
| **HTTPS obbligatorio** | Tutte le comunicazioni in cifratura di trasporto. |
| **Compatibilità CORS verificata** | Richieste dirette dal browser; nessun proxy per aggirare CORS. |
| **Credenziali specifiche del dispositivo** | Non sincronizzate, non incluse nei backup del vault. |
| **Nessun dato in chiaro sul server** | Tutti i dati personali sono cifrati prima del trasferimento. |

---

## 2. Operazioni WebDAV previste

Il client deve supportare, nei limiti delle capacità del server:

| Operazione | Scopo | Note |
|------------|-------|------|
| OPTIONS | Scoperta capacità server | Verifica supporto operazioni |
| PROPFIND | Elenco risorse e metadati | Navigazione cartella remota |
| GET | Download file cifrato | Recupero progetti e backup |
| PUT | Upload file cifrato | Caricamento progetti e revisioni |
| MKCOL | Creazione cartelle | Organizzazione archivio remoto |
| MOVE | Spostamento/rinomina | Gestione risorse |
| DELETE | Eliminazione controllata | Rimozione risorse non più necessarie |
| ETag | Richieste condizionali | Controllo modifiche e conflitti |

Non si presume che tutti i server WebDAV supportino le stesse funzionalità. Il client verifica le capacità e dichiara limitazioni.

---

## 3. Configurazione connessione

L'utente deve poter configurare:

| Parametro | Descrizione |
|-----------|-------------|
| URL WebDAV | Endpoint del server personale/NAS |
| Nome utente | Credenziale di accesso |
| Password o token applicativo | Credenziale o token (preferire token quando supportato) |
| Cartella remota | Percorso nella gerarchia WebDAV per i dati PSC Studio |

### 3.1 Test di connessione

Prima di abilitare la sincronizzazione, l'applicazione deve:
1. Tentare connessione al server configurato.
2. Verificare permessi di lettura e scrittura sulla cartella remota.
3. Verificare compatibilità CORS.
4. Mostrare esito all'utente.

---

## 4. Gestione credenziali

| Requisito | Implementazione |
|-----------|-----------------|
| Indipendenti da password principale | Non correlate al vault di cifratura. |
| Specifiche del dispositivo | Ogni dispositivo ha le proprie. |
| Non sincronizzate | Non incluse nell'archivio remoto. |
| Non incluse nei backup del vault | Salvo funzione separata e autorizzata. |
| Modificabili senza cambiare password principale | Operazione separata. |
| Eliminabili in qualsiasi momento | Disconnessione dal server. |
| Non usare password principale come WebDAV | Password o token separati. |

---

## 5. Operazioni di sincronizzazione

### 5.1 Download (da remoto a locale)

```
1. Verifica connessione e credenziali.
2. Lettura manifest remoto.
3. Confronto con manifest locale.
4. Identificazione file da scaricare (revisioni più recenti).
5. Download file cifrati.
6. Verifica integrità crittografica.
7. Decifratura con chiave del vault.
8. Scrittura in IndexedDB locale cifrato.
9. Aggiornamento manifest locale.
```

### 5.2 Upload (da locale a remoto)

```
1. Verifica connessione e credenziali.
2. Identificazione file modificati localmente.
3. Cifratura dati con chiave del vault.
4. Upload file cifrati sul server WebDAV.
5. Aggiornamento manifest remoto (solo dopo verifica integrità).
6. Aggiornamento manifest locale.
```

### 5.3 Eliminazione

L'eliminazione di risorse remote è controllata e richiede conferma esplicita dell'utente. Non avviene automaticamente in caso di conflitto o errore.

---

## 6. Gestione errori

| Errore | Gestione |
|--------|----------|
| 401 Unauthorized | Credenziali non valide. Richiesta di reinserimento. |
| 403 Forbidden | Permessi insufficienti sulla cartella remota. |
| 404 Not Found | Risorsa non esistente. Errore mostrato. |
| 409 Conflict | Conflitto di versione. Presentato all'utente. |
| 423 Locked | Risorsa bloccata dal server. Errore mostrato. |
| 500+ Server error | Errore server. Riprova manuale. |
| CORS error | Server non consente richieste dall'origine. Limite documentato. |
| Rete non disponibile | Errore mostrato. Sincronizzazione riprendibile. |

Nessun retry automatico che possa generare trasferimenti non autorizzati.

---

## 7. Limitazioni note

| Limitazione | Descrizione |
|-------------|-------------|
| CORS | Alcuni server WebDAV potrebbero non consentire richieste dirette dal browser. Se non compatibile, documentare il limite. |
| Credenziali in memoria | Le credenziali WebDAV esistono in memoria durante la sessione. Documentare il limite browser-only. |
| Server variabili | Ogni server WebDAV può avere comportamenti diversi. Il client deve adattarsi o segnalare limitazioni. |
| Nessun background garantito | L'applicazione statica non può garantire sincronizzazione in background continua. |

---

## 8. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/SYNC-ARCHITECTURE.md` | Architettura sincronizzazione generale |
| `docs/SYNC-ENCRYPTION.md` | Cifratura dati sincronizzati |
| `docs/SYNC-CONFLICTS.md` | Gestione conflitti e ripristino revisioni |
| `docs/LOCAL-ENCRYPTION-ARCHITECTURE.md` | Architettura cifratura locale |

---

## 9. Conferma perimetro FASE 4A

Questo documento descrive solo i dettagli tecnici previsti per il client WebDAV. Nessuna implementazione, nessuna credenziale gestita, nessuna connessione effettuata.
