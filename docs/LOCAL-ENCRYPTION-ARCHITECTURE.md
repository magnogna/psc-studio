# Architettura Cifratura Locale — PSC Studio (FASE 4A)

Questo documento descrive l'architettura di cifratura locale per la protezione dei dati personali e professionali di PSC Studio.

## Stato

Documento di analisi e progettazione (FASE 4A). Nessuna implementazione del sistema di cifratura è stata effettuata in questa fase.

---

## 1. Principi fondamentali

| Principio | Descrizione |
|-----------|-------------|
| **Local-first assoluto** | I dati personali restano nel dispositivo dell'utente (IndexedDB cifrato). Nessun server centrale. |
| **Applicazione apribile senza password** | PSC Studio può essere aperto e i cataloghi pubblici consultati senza autenticazione. |
| **Sblocco richiesto per dati personali** | Per accedere a progetti, PSC, POS, documenti e allegati l'utente deve sbloccare l'archivio locale tramite password principale. |
| **Password non memorizzata** | La password principale non è mai salvata in chiaro né in forma recuperabile. |
| **Chiavi in memoria volatile** | Le chiavi crittografiche esistono solo in memoria durante la sessione attiva. |
| **Backup cifrati** | I backup completi contengono dati cifrati, mai la password in chiaro. |
| **Esportazioni non cifrate** | PDF, DOCX e DSF2 esportati sono standard e non cifrati automaticamente. |

---

## 2. Dati da cifrare

Devono essere cifrati prima della persistenza locale in IndexedDB:

| Categoria | Esempi |
|-----------|--------|
| Progetti | Dati del cantiere, committenti, responsabili, imprese |
| PSC / POS | Contenuto completo del documento di sicurezza |
| Documenti e allegati | File personali caricati nel progetto |
| Modifiche e annotazioni | Bozze, revisioni, note dell'utente |
| Archivi personalizzati | Copie locali di elementi importati dai cataloghi condivisi |
| API key OpenRouter | Chiave personale dell'utente (cifrata con il sistema di protezione) |
| Dati personali e professionali | Tutti i dati associati ai progetti |

Non devono essere cifrati:
- Cataloghi JSON pubblici condivisi (dati generali, non personali);
- File statici dell'applicazione (JS, CSS, immagini);
- Manifest e schemi degli archivi condivisi.

---

## 3. Tecnologia crittografica

### 3.1 API utilizzata

Web Crypto API nativa del browser (`crypto.subtle`). Nessuna libreria crittografica aggiuntiva. Nessun algoritmo proprietario.

### 3.2 Algoritmo e parametri (da verificare prima dell'implementazione)

| Parametro | Valore proposto | Note |
|-----------|-----------------|------|
| Algoritmo simmetrico | AES-GCM | Autenticato, fornisce integrità e riservatezza |
| Lunghezza chiave | 256 bit | Standard di sicurezza elevata |
| Derivazione chiave | PBKDF2 o scrypt/argon2id | Da verificare supporto Web Crypto e adeguatezza |
| Salt | Casuale, ≥ 128 bit | Univoco per ogni derivazione |
| IV | Casuale, 96 bit | Univoco per ogni operazione di cifratura |
| Iterazioni PBKDF2 | ≥ 100.000 | Da adeguare in base a benchmark browser |
| Versionamento formato | 1.0.0 | Per future migrazioni |

**Nota**: la scelta finale dei parametri deve essere documentata e verificata tecnicamente prima dell'implementazione (FASE 4D).

### 3.3 Operazioni supportate

- Cifratura di un oggetto JSON (dati del progetto).
- Decifratura con verifica di integrità (AES-GCM fornisce autenticazione).
- Generazione chiave casuale del vault.
- Derivazione chiave di protezione dalla password.
- Cifratura/decifratura della chiave del vault.
- Verifica integrità dei backup cifrati.

---

## 4. Gerarchia delle chiavi del vault

Per consentire il cambio password senza ricifrare tutti i documenti e supportare la sincronizzazione multi-dispositivo, si adotta una gerarchia a due livelli:

```
Livello 1: Chiave del vault (casuale, generata una volta)
   └─ Cifra i dati effettivi (progetti, PSC, POS, allegati)
   
Livello 2: Chiave di protezione (derivata dalla password principale)
   └─ Cifra la chiave del vault
      └─ La versione protetta viene conservata localmente e (opzionalmente) nell'archivio remoto
```

### 4.1 Vantaggi

| Vantaggio | Descrizione |
|-----------|-------------|
| Cambio password rapido | Si riprotegge solo la chiave del vault, non tutti i documenti. |
| Sincronizzazione multi-dispositivo | La chiave del vault protetta può essere trasferita tra dispositivi. |
| Separazione password/dati | La password non cifra mai direttamente i documenti. |

### 4.2 Conservazione

- La versione cifrata della chiave del vault è conservata nel contenitore locale (IndexedDB cifrato) e, se configurata, nell'archivio remoto sincronizzato.
- La password principale non è mai conservata.
- La chiave del vault in chiaro esiste solo in memoria durante la sessione sbloccata.

---

## 5. Primo accesso e ciclo di vita

### 5.1 Primo utilizzo

```
1. Utente apre PSC Studio senza autenticazione.
2. Può consultare i cataloghi pubblici JSON.
3. Quando crea o accede ai propri progetti, configura la password principale.
4. Il sistema inizializza il contenitore locale cifrato.
5. L'utente configura la propria API key OpenRouter.
6. La chiave API viene cifrata e conservata nel contenitore locale.
```

### 5.2 Sblocco e blocco

| Operazione | Descrizione |
|------------|-------------|
| Sblocco | Utente inserisce password principale. Sistema deriva chiave di protezione, recupera e decifra la chiave del vault. |
| Blocco manuale | Utente blocca l'accesso ai dati personali. |
| Blocco automatico | Dopo inattività configurabile, l'archivio viene bloccato. |
| Memoria | Le chiavi crittografiche in memoria sono rimosse quando possibile al blocco. |

**Nota**: non si dichiara che la cancellazione della memoria JavaScript garantisca l'eliminazione fisica di ogni copia dalla RAM.

### 5.3 Accesso bloccato

Dopo il blocco, i dati personali non sono accessibili tramite le normali funzionalità dell'applicazione. I cataloghi pubblici restano consultabili.

---

## 6. Cambio password

La procedura di cambio password deve:

1. Verificare la password corrente (decifrare la chiave del vault con la chiave derivata dalla password corrente).
2. Generare una nuova chiave di protezione dalla nuova password.
3. Riproteggere la chiave del vault con la nuova chiave di protezione.
4. Conservare la nuova versione protetta.
5. Gestire interruzioni con rollback o recupero per evitare corruzioni.
6. Non ricifrare necessariamente tutti i documenti (solo la chiave del vault cambia protezione).

---

## 7. Chiave di recupero (opzionale)

È previsto un meccanismo opzionale di chiave di recupero generata localmente:

- La chiave di recupero è mostrata all'utente una sola volta e deve essere conservata dall'utente.
- Non è mai trasmessa a PSC Studio o a servizi esterni.
- Consente il recupero dell'accesso in caso di perdita della password principale.
- La perdita della password senza chiave di recupero o backup utilizzabile può comportare la perdita definitiva dei dati.
- Non sono introdotti meccanismi che fingano di recuperare una password non disponibile.

---

## 8. Backup cifrati

### 8.1 Contenuto

I backup completi contengono:
- Tutti i dati personali e professionali cifrati (progetti, PSC, POS, documenti, allegati, annotazioni).
- La versione protetta della chiave del vault.
- Metadati di versione e integrità.

Non contengono:
- La password principale in chiaro.
- La chiave del vault in chiaro.
- Cataloghi pubblici JSON (non necessari, scaricabili da Codeberg Pages).
- API key OpenRouter in chiaro (cifrata se presente).

### 8.2 Proprietà

| Proprietà | Descrizione |
|-----------|-------------|
| Cifratura | Tutti i dati personali sono cifrati prima del salvataggio del backup. |
| Versionamento | Formato versionato per future migrazioni. |
| Integrità | Verifica crittografica di integrità e autenticità. |
| Ripristino | Possibile con la password corretta o con chiave di recupero. |
| Portabilità | Conservabile dall'utente e trasferibile su altro dispositivo. |

### 8.3 Distinzione

I backup PSC Studio sono distinti da PDF, DOCX e DSF2 esportati (vedi documento EXPORT-AND-BACKUP-ARCHITECTURE.md).

---

## 9. Migrazione dei dati esistenti

Prima di abilitare la cifratura, i dati già presenti in IndexedDB (in chiaro) devono essere migrati verso il contenitore cifrato.

### 9.1 Analisi preliminare

Individuare:
- Database IndexedDB e object store esistenti.
- Chiavi di archivio (es. `certus-archive`, `certus-archive-files`, `dsf2-draft`).
- Relazioni tra dati.
- File, allegati, cache, dati temporanei.
- Dati pubblici vs dati personali.

### 9.2 Requisiti di migrazione

| Requisito | Descrizione |
|-----------|-------------|
| Nessuna perdita | I dati originali non sono eliminati finché la migrazione non è verificata. |
| Interrompibile | La migrazione può essere sospesa e ripresa. |
| Verifica integrità | I dati migrati sono controllati dopo la cifratura. |
| Rollback | Possibilità di tornare allo stato precedente in caso di errore. |
| Nessuna duplicazione | Evitare copie non necessarie durante la migrazione. |
| Struttura logica preservata | I progetti mantengono la loro struttura logica. |

### 9.3 Non cifrare indiscriminatamente

Non cifrare:
- Cache degli archivi condivisi (già pubblici);
- Archivi pubblici JSON;
- File statici dell'applicazione.

---

## 10. Sicurezza e limiti

| Rischio | Mitigazione |
|---------|-------------|
| Password debole | Consigliare password robuste; non applicare forzature tecniche oltre la derivazione della chiave. |
| Memoria volatile | Le chiavi in memoria possono essere intercettate da codice malevolo o DevTools durante l'uso. Documentare il limite. |
| Perdita password | Chiave di recupero opzionale; backup cifrati. Nessun meccanismo di recupero magico. |
| Attacchi side-channel | Non mitigabili in ambiente browser-only. Documentare. |
| Web Crypto API non disponibile | L'applicazione segnala l'impossibilità di abilitare la cifratura locale. |

---

## 11. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/LOCAL-ENCRYPTION-ARCHITECTURE.md` | Questo documento |
| `docs/LOCAL-DATA-MIGRATION.md` | Migrazione dati IndexedDB verso contenitore cifrato |
| `docs/EXPORT-AND-BACKUP-ARCHITECTURE.md` | Esportazioni non cifrate e backup cifrati |
| `docs/AI-PRIVACY-SECURITY.md` | Sicurezza chiave API OpenRouter |
| `docs/AI-ARCHITECTURE.md` | Architettura AI e integrazione OpenRouter |

---

## 12. Conferma perimetro FASE 4A

Questo documento descrive solo l'architettura di cifratura progettata. Nessuna implementazione del sistema di cifratura, nessuna modifica a IndexedDB, nessun backup cifrato generato, nessuna password gestita.
