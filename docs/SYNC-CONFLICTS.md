# Gestione Conflitti e Versionamento — PSC Studio (FASE 4A)

Questo documento descrive il sistema di versionamento, rilevamento dei conflitti e ripristino delle revisioni per la sincronizzazione personale tramite WebDAV.

## Stato

Documento di analisi e progettazione (FASE 4A). Nessuna implementazione di versionamento o gestione conflitti è stata effettuata in questa fase.

---

## 1. Principi fondamentali

| Principio | Descrizione |
|-----------|-------------|
| **Nessuna sincronizzazione diretta del database IndexedDB** | Il database locale non viene copiato tal quale sul server remoto. |
| **Revisioni indipendenti** | Ogni modifica sincronizzata genera una revisione immutabile. |
| **Nessuna sovrascrittura silenziosa** | Una revisione precedente non è cancellata finché la nuova non è verificata. |
| **Conflitti rilevati, non risolti automaticamente** | Nella prima versione nessun merge automatico di modifiche complesse. |
| **Scelta esplicita dell'utente** | L'utente decide quale versione conservare in caso di conflitto. |
| **Ripristino revisioni precedenti** | Sempre possibile recuperare una versione precedente. |

---

## 2. Modello di revisione

Ogni revisione sincronizzata contiene:

| Campo | Descrizione |
|-------|-------------|
| Identificativo univoco | UUID o hash del contenuto |
| Identificativo progetto | Pseudonimizzato o protetto (nessun dato personale in chiaro) |
| Versione precedente | Riferimento alla revisione da cui deriva |
| Data e ora | Timestamp ISO 8601 UTC |
| Identificativo dispositivo | Dispositivo che ha generato la revisione |
| Riferimento dati cifrati | Percorso o ID del file cifrato sul server |
| Verifica integrità | Hash o checksum crittografico |

---

## 3. Rilevamento delle modifiche

### 3.1 Modifiche locali

Confrontato lo stato corrente dell'IndexedDB locale con l'ultima revisione sincronizzata:
- Nuovi progetti, PSC, POS, documenti.
- Modifiche a dati esistenti.
- Eliminazioni.

### 3.2 Modifiche remote

Confrontato il manifest remoto con l'ultimo manifest locale conosciuto:
- Nuove revisioni disponibili su altri dispositivi.
- Modifiche a file già sincronizzati.
- Eliminazioni effettuate da altri dispositivi.

### 3.3 Rilevamento conflitti

Un conflitto si verifica quando:
- Due dispositivi modificano lo stesso progetto partendo da una revisione comune.
- Le modifiche non sono linearmente componibili.
- Esistono eliminazioni concorrenti.

---

## 4. Gestione dei conflitti (prima versione)

Nella prima versione **non sono effettuati merge automatici** di modifiche complesse.

### 4.1 Azioni disponibili all'utente

| Azione | Descrizione |
|--------|-------------|
| Conservare versione locale | Mantieni le modifiche locali, ignora quelle remote. |
| Recuperare versione remota | Sovrascrivi locale con le modifiche remote. |
| Conservare entrambe | Crea due copie separate del progetto. |

### 4.2 Interfaccia di conflitto

Viene presentata all'utente una schermata che mostra:
- Quali elementi sono in conflitto.
- La versione locale e la versione remota.
- Le differenze rilevabili.
- L'azione consigliata o le opzioni disponibili.

---

## 5. Protezione dalle sovrascritture

| Regola | Descrizione |
|--------|-------------|
| Nessuna cancellazione automatica | Una revisione precedente non è eliminata finché la nuova non è caricata e verificata. |
| Upload transazionale | Un caricamento interrotto non è considerato completato. |
| Manifest aggiornato dopo verifica | Il manifest remoto è modificato solo dopo aver verificato integrità e disponibilità dei file. |
| Nessuna overwrite silenziosa | Ogni modifica che sovrascriverebbe dati esistenti è segnalata all'utente. |

---

## 6. Ripristino delle revisioni

### 6.1 Operazioni previste

| Operazione | Descrizione |
|------------|-------------|
| Visualizzare revisioni | Elenco delle revisioni disponibili per un progetto. |
| Identificare versione attuale | Indicare quale revisione è attualmente in uso. |
| Recuperare versione precedente | Ripristina i dati di una revisione passata. |
| Copia di sicurezza prima del ripristino | Crea un backup dello stato corrente prima di sovrascrivere. |
| Annullare ripristino non confermato | Consente di tornare indietro prima di confermare. |

### 6.2 Politica di conservazione

- Le revisioni precedenti non sono cancellate automaticamente.
- Prevedere una politica configurabile di conservazione, con limiti documentati (es. numero massimo di revisioni, età massima).

---

## 7. Interruzioni e affidabilità

| Situazione | Gestione |
|------------|----------|
| Connessione interrotta durante upload | Il caricamento non è considerato completato. Riprendibile. |
| Connessione interrotta durante download | Il download non è considerato completato. Riprendibile. |
| Errore di integrità | Il file corrotto non è accettato. Nessun overwrite dei dati validi. |
| Spazio insufficiente | Errore mostrato. Nessuna cancellazione dati. |
| Server non disponibile | Errore mostrato. Sincronizzazione riprendibile quando il server torna online. |

---

## 8. Versionamento del formato remoto

Il formato dell'archivio remoto è versionato (es. `v1.0.0`) per consentire future migrazioni senza perdita di dati o incompatibilità tra dispositivi con versioni diverse di PSC Studio.

---

## 9. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/SYNC-ARCHITECTURE.md` | Architettura sincronizzazione generale |
| `docs/SYNC-ENCRYPTION.md` | Cifratura dati sincronizzati |
| `docs/SYNC-WEBDAV.md` | Client WebDAV e operazioni |
| `docs/LOCAL-ENCRYPTION-ARCHITECTURE.md` | Cifratura locale e gerarchia chiavi |

---

## 10. Conferma perimetro FASE 4A

Questo documento descrive solo il sistema di versionamento e gestione conflitti progettato. Nessuna implementazione, nessuna revisione creata, nessun conflitto gestito, nessun ripristino effettuato.
