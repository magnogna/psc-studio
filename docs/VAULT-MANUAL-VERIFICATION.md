# Manuale di Verifica del Vault - OpenPSC Studio

Questo documento descrive la procedura di verifica manuale degli stati del Vault cifrato
all'interno dell'interfaccia utente di OpenPSC Studio.

## Modello a Cinque Stati del Vault

Il Vault può trovarsi in uno dei seguenti stati:

| Stato | Descrizione |
|-------|-------------|
| **Non creato** | Nessun metadato del vault esiste in IndexedDB |
| **Bloccato** | Metadati del vault esistenti, ma chiave non in memoria |
| **Sbloccato** | Metadati esistenti e chiave in memoria (accesso completo) |
| **Non valido** | Metadati esistenti ma corrotti o versione non supportata |
| **Errore storage** | Errore di accesso a IndexedDB |

## Procedura di Verifica Manuale

### 1. Stato: Non Creato

**Precondizioni:** Nessuna chiave del vault memorizzata in IndexedDB.

**Come testare:** Apri la pagina di sicurezza (`/impostazioni/vault`) su un'applicazione appena installata o dopo aver cancellato i metadati del vault.

**Risultato atteso:**
- Dashboard mostra: Stato = "Non creato"
- Badge: "Errore storage" o "Non creato" (in base allo stato)
- Versione formato: "—"
- Elementi protetti: "—"
- Creato il: "—"
- Navigazione disponibile: Nessuna (o solo pulsante per creare)

**Azioni disponibili:** Nessuna azione privata; la pagina reindirizza automaticamente alla creazione del vault.

---

### 2. Stato: Bloccato

**Precondizioni:** Metadati del vault esistono in IndexedDB, ma la chiave non è in memoria (dopo chiusura e riapertura della scheda, o dopo blocco manuale).

**Come testare:** 
1. Crea un vault (vedi sotto).
2. Chiudi la scheda del browser e riapri OpenPSC Studio.
3. Vai alla pagina di sicurezza.

**Risultato atteso:**
- Dashboard mostra: Stato = "Bloccato", Badge = "Bloccato"
- Versione formato: Numero della versione (es. "1")
- Elementi protetti: "—" (non disponibile quando bloccato)
- Creato il: Timestamp di creazione del vault

**Azioni disponibili:** 
- "Sblocca Vault" (reindirizza alla pagina di sblocco)
- Non sono disponibili azioni di recupero o cambio password dallo stato bloccato

---

### 3. Stato: Sbloccato

**Precondizioni:** Metadati del vault esistenti e chiave in memoria (dopo sblocco riuscito).

**Come testare:**
1. Crea un vault o sblocca un vault esistente.
2. Vai alla pagina di sicurezza.

**Risultato atteso:**
- Dashboard mostra: Stato = "Sbloccato", Badge = "Sbloccato"
- Versione formato: Numero della versione (es. "1")
- Elementi protetti: Numero di elementi cifrati (es. "3")
- Creato il: Timestamp di creazione

**Azioni disponibili:**
- "Chiave di recupero" (genera o gestisce chiave di recupero)
- "Cambia password" (cambia password principale)
- "Blocca Vault" (blocca il vault e torna allo stato bloccato)

---

### 4. Stato: Non Valido

**Precondizioni:** Metadati del vault esistenti ma corrotti o con versione di formato non supportata.

**Come testare:** Questo stato non può essere raggiunto attraverso operazioni normali dell'utente. Si verifica solo in caso di corruzione dei metadati in IndexedDB o dopo un aggiornamento che cambia il formato del vault.

**Risultato atteso:**
- Dashboard mostra: Stato = "Non valido", Badge = "Non valido"
- Messaggio di errore: Descrizione del problema (es. "Versione del formato del vault non supportata")
- Navigazione: Nessun reindirizzamento automatico

**Azioni disponibili:** Nessuna azione di ripristino automatico disponibile dall'interfaccia.

**Nota:** Questo stato non deve mai essere raggiunto in condizioni normali di utilizzo. Se si verifica, contattare l'assistenza.

---

### 5. Stato: Errore Storage

**Precondizioni:** Errore di accesso a IndexedDB (es. browser in modalità privata restrittiva, quota superata, browser non supporta IndexedDB).

**Come testare:** Questo stato non può essere raggiunto attraverso operazioni normali dell'utente senza modificare le impostazioni del browser.

**Risultato atteso:**
- Dashboard mostra: Stato = "Errore storage"
- Messaggio di errore: Descrizione dell'errore di accesso allo storage

**Azioni disponibili:** Nessuna azione di ripristino automatico disponibile dall'interfaccia.

**Nota:** Ricaricare la pagina o provare un browser diverso potrebbe risolvere il problema.

---

## Regole di Classificazione degli Elementi

Il conteggio degli "Elementi protetti" mostra solo record di dati utente, escludendo record tecnici interni:

### Elementi Protetti (contati)
- Documenti cifrati (tipo: `documento`)
- Archivi personali (tipo: `archive`)
- File archivio (tipo: `archive-files`)
- Bozze documento (tipo: `draft`)
- Altri elementi generici (tipo: `generic`)

### Record Interni (esclusi dal conteggio)
- Snapshot di migrazione (tipo: `migration-snapshot`)
- Chiave del vault protetta (chiave `psc-vault:vault-key`, non sotto prefisso `item:`)
- Diario di ripristino (chiave `psc-vault:restore-journal`, non sotto prefisso `item:`)
- Staging e spazi precedenti (`psc-vault:staging:*`, `psc-vault:previous:*`, non sotto prefisso `item:`)

## Avvertenze Importanti

1. **Non creare un vault solo per testare:** La creazione di un vault genera chiavi crittografiche e modifica IndexedDB. Usa solo ambienti di test dedicati.

2. **Non corrompere i metadati:** Non modificare manualmente i metadati del vault in IndexedDB. Questo renderebbe i dati illeggibili.

3. **Non cancellare IndexedDB:** Cancellare IndexedDB elimina permanentemente tutti i dati del vault, inclusi documenti e chiavi.

4. **La verifica manuale non prova la correttezza crittografica:** La verifica dell'interfaccia utente conferma che lo stato è visualizzato correttamente, ma non verifica l'integrità crittografica dei dati.

5. **Stati non raggiungibili manualmente:** Gli stati "Non valido" e "Errore storage" non possono essere raggiunti attraverso operazioni normali dell'utente. Si verificano solo in caso di corruzione dei dati o problemi di browser.

## Limitazioni Note

- Il conteggio degli elementi protetti esclude gli snapshot di migrazione (tipo `migration-snapshot`), che sono record tecnici e non dati utente.
- Il conteggio viene eseguito solo quando il vault è sbloccato; quando bloccato, il conteggio mostra "—".
- La versione del formato e la data di creazione vengono lette dai metadati persistenti in IndexedDB.
