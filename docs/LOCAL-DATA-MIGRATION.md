# Migrazione Dati Locali — PSC Studio (FASE 4A)

Questo documento descrive la strategia di migrazione dei dati esistenti da IndexedDB in chiaro verso il contenitore cifrato locale, prevista per l'introduzione del sistema di cifratura.

## Stato

Documento di analisi e progettazione (FASE 4A). Nessuna migrazione è stata eseguita.

---

## 1. Principi fondamentali

| Principio | Descrizione |
|-----------|-------------|
| **Nessuna perdita di dati** | I dati originali non vengono eliminati finché la migrazione non è verificata con successo. |
| **Interrompibile e riprendibile** | La migrazione può essere sospesa e ripresa senza corruzione. |
| **Verifica integrità** | I dati migrati vengono controllati dopo la cifratura. |
| **Rollback** | Possibilità di tornare allo stato precedente in caso di errore. |
| **Nessuna duplicazione indiscriminata** | Evitare copie non necessarie durante la migrazione. |
| **Struttura logica preservata** | I progetti mantengono la loro struttura logica esistente. |
| **Non cifrare cache e archivi pubblici** | Cache IndexedDB e archivi JSON condivisi pubblici non vengono cifrati. |

---

## 2. Analisi preliminare dei dati esistenti

Prima di implementare la migrazione, è necessario analizzare:

| Elemento | Da verificare |
|----------|---------------|
| Database IndexedDB | Nome, versioni, object store esistenti |
| Object store | `certus-archive`, `certus-archive-files`, `dsf2-draft`, eventuali altri |
| Chiavi di archivio | Identificativi usati per bozze, archivi DSF2, impostazioni |
| Relazioni | Collegamenti tra progetti, cantieri, PSC, POS, fascicoli |
| File e allegati | File personali caricati, documenti allegati |
| Cache | Cache degli archivi condivisi (non da migrare) |
| Dati temporanei | Bozze, stati intermedi |
| Dati pubblici | Archivi JSON condivisi (non da cifrare) |
| Dati personali | Tutto il resto associato ai progetti dell'utente |

---

## 3. Strategia di migrazione

### 3.1 Fasi

```
Fase 1: Analisi
  - Scansione di IndexedDB per identificare object store e chiavi.
  - Classificazione dati pubblici vs personali.
  - Stima volume dati.

Fase 2: Preparazione
  - Utente configura password principale.
  - Sistema inizializza contenitore cifrato e gerarchia chiavi.
  - Viene creato un backup di sicurezza dei dati in chiaro.

Fase 3: Migrazione dati personali
  - Lettura dati da IndexedDB (in chiaro).
  - Cifratura con chiave del vault.
  - Scrittura nel nuovo contenitore cifrato.
  - Verifica integrità dopo ogni blocco migrato.

Fase 4: Verifica
  - Confronto dati originali e migrati.
  - Controllo integrità e leggibilità.
  - Test di decifratura e accesso.

Fase 5: Commit o rollback
  - Se verifica ok: i dati migrati diventano attivi.
  - Se errore: rollback ai dati originali.
  - I dati originali sono eliminati solo dopo verifica esplicita.

Fase 6: Pulizia
  - Rimozione dei dati in chiaro non più necessari (solo dopo verifica).
```

### 3.2 Oggetti da migrare

| Object store | Azione |
|--------------|--------|
| `certus-archive` (imprese, persone, fasi locali) | Migrare se contengono dati personali |
| `certus-archive-files` (archivi DSF2 locali) | Migrare se contengono dati personali |
| `dsf2-draft` (bozze documento aperto) | Migrare se contiene dati personali |
| Nuovi store per progetti/PSC/POS | Creare nel contenitore cifrato |
| Cache archivi condivisi (`psc-archives-*`) | Non migrare (dati pubblici) |

### 3.3 Backup prima della migrazione

Prima di iniziare, il sistema crea un backup dei dati in chiaro in una posizione separata, accessibile solo in caso di rollback. Il backup viene eliminato solo dopo conferma esplicita dell'utente che la migrazione è riuscita.

---

## 4. Requisiti tecnici

### 4.1 Interrompibilità

La migrazione deve supportare:
- Sospensione in qualsiasi momento.
- Ripresa dallo stato raggiunto (non ricominciare da zero).
- Indicatore di avanzamento visibile all'utente.

### 4.2 Verifica integrità

Dopo la cifratura di ogni blocco di dati:
- Decifratura di prova e confronto con i dati originali.
- Controllo checksum o hash crittografico.
- Segnalazione di eventuali discrepanze.

### 4.3 Rollback

In caso di errore durante la migrazione:
- I dati migrati parziali vengono scartati.
- I dati originali in IndexedDB rimangono intatti.
- L'utente può ritentare la migrazione.

### 4.4 Versionamento

Il formato del contenitore cifrato è versionato (es. `v1.0.0`) per consentire future migrazioni senza perdita di dati.

---

## 5. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/LOCAL-ENCRYPTION-ARCHITECTURE.md` | Architettura cifratura, gerarchia chiavi, password |
| `docs/EXPORT-AND-BACKUP-ARCHITECTURE.md` | Esportazioni non cifrate e backup cifrati |
| `docs/DATA-ARCHITECTURE.md` | Modello dati canonico e archivi JSON condivisi |

---

## 6. Conferma perimetro FASE 4A

Questo documento descrive solo la strategia di migrazione progettata. Nessuna modifica a IndexedDB, nessuna cifratura di dati esistenti, nessun backup generato, nessuna password gestita.
