# Privacy e Sicurezza Integrazione AI — PSC Studio (FASE 4A)

Questo documento descrive la strategia di sicurezza e privacy per l'integrazione dell'intelligenza artificiale tramite OpenRouter nell'editor PSC di PSC Studio.

## Stato

Documento di analisi e progettazione (FASE 4A). Nessuna implementazione del codice AI è stata effettuata in questa fase.

---

## 1. Principi fondamentali

| Principio | Descrizione |
|-----------|-------------|
| **Local-first assoluto** | Tutti i dati personali dei progetti restano nel browser (IndexedDB). Nessun backend, nessun database centrale. |
| **Chiave API in memoria volatile** | La chiave OpenRouter non viene mai salvata su disco, né in alcun storage persistente. |
| **Nessun invio automatico** | Nessun dato del progetto viene trasmesso a OpenRouter senza consenso esplicito e previa anteprima. |
| **Minimizzazione dei dati** | Vengono trasmessi a OpenRouter solo i dati strettamente necessari per l'operazione richiesta. |
| **Risposte AI non attendibili** | Tutto ciò che proviene da OpenRouter è trattato come dato non attendibile e validato prima dell'uso. |
| **Nessuna esecuzione di codice esterno** | I testi restituiti dal modello non possono autorizzare esecuzione di codice, modifiche dirette al database o azioni non richieste. |

---

## 2. Gestione della chiave API OpenRouter

### 2.1 Requisiti obbligatori

La chiave API OpenRouter:

| Requisito | Descrizione |
|-----------|-------------|
| Inserimento utente | Chiave inserita direttamente dall'utente tramite interfaccia. Nessuna chiave predefinita nel codice. |
| Memoria volatile | Mantenuta esclusivamente in una variabile JavaScript durante la sessione. |
| Nessun localStorage | Non salvata in `localStorage`. |
| Nessun sessionStorage | Non salvata in `sessionStorage`. |
| Nessun IndexedDB | Non salvata in IndexedDB. |
| Nessun cookie | Non inserita nei cookie. |
| Nessun backup | Non inclusa nei backup esportabili dell'applicazione. |
| Nessuna variabile VITE_ | Non inserita in variabili d'ambiente `VITE_` o simili. |
| Nessun bundle | Non inclusa nel bundle JavaScript dell'applicazione. |
| Nessun URL | Non inserita negli URL delle richieste. |
| Nessun log | Non stampata nei log o nei sistemi di segnalazione errori. |

### 2.2 Ciclo di vita della chiave

```
1. Utente apre pannello configurazione AI
2. Campo mascherato: inserimento chiave API
3. Chiave memorizzata in variabile JavaScript (memoria volatile)
4. Sessione AI attiva
5. FINE SESSIONE: ricaricamento pagina o chiusura → chiave cancellata automaticamente
```

### 2.3 Interfaccia utente per la chiave

L'interfaccia deve prevedere:

- **Campo mascherato**: tipo `password` o equivalente, per nascondere la chiave durante la digitazione.
- **Test di connessione**: pulsante per verificare che la chiave funzioni (richiesta lista modelli OpenRouter), prima di abilitare l'uso.
- **Possibilità di cancellare la chiave**: pulsante per azzerare la chiave dalla memoria.
- **Cancellazione automatica**: al ricaricamento della pagina o alla chiusura del tab/finestra.

### 2.4 Avviso all'utente

La documentazione e l'interfaccia devono chiarire che, trattandosi di un'applicazione browser-only:

- La chiave può essere visibile negli strumenti di sviluppo del browser (DevTools).
- La chiave può essere visibile nelle richieste di rete effettuate durante l'utilizzo.
- L'utente è responsabile della chiave inserita e del suo utilizzo.

### 2.5 Valutazione OAuth PKCE

Il flusso OAuth PKCE ufficialmente documentato da OpenRouter è stato valutato e **non implementato in questa fase**, per i seguenti motivi:

- Complessità di implementazione in un'applicazione statica senza backend.
- Requisiti di sicurezza aggiuntivi (gestione redirect URI, state parameter, code verifier).
- La soluzione più semplice e sicura per l'architettura attuale è l'inserimento diretto della chiave in memoria volatile.

Se in futuro si desidera valutare OAuth PKCE, sarà necessario verificare tutti i requisiti di sicurezza e non inventare flussi OAuth proprietari.

---

## 3. Consenso alla trasmissione dei dati

### 3.1 Schermata di anteprima obbligatoria

Prima di ogni invio di dati a OpenRouter, deve essere mostrata all'utente una schermata di anteprima che indica:

| Elemento | Descrizione |
|----------|-------------|
| Operazione richiesta | Cosa l'AI deve fare (es. interpretazione intervento, selezione fasi, proposta rischi). |
| Modello selezionato | Nome e ID del modello OpenRouter scelto. |
| Dati del progetto trasmessi | Elenco dei dati che verranno inviati (es. descrizione intervento, fasi selezionate). |
| Sezioni del PSC coinvolte | Parti del documento interessate. |
| Informazioni escluse | Dati che non saranno trasmessi (nomi, CF, indirizzi, ecc.). |
| Dati sensibili rilevati | Eventuali dati personali rilevati automaticamente e che saranno esclusi. |

### 3.2 Consenso esplicito

- L'utente deve fornire un **consenso esplicito** per ogni trasmissione di dati.
- Il consenso all'invio dei dati è **separato** dall'approvazione dei contenuti generati dall'AI.
- Nessuna trasmissione avviene senza consenso.
- Nessuna conferma implicita o timeout che valga come consenso.

### 3.3 Minimizzazione dei dati

Applicare il principio di minimizzazione: inviare solo ciò che è strettamente necessario.

### 3.4 Dati esclusi (salvo necessità esplicita e consenso)

I seguenti dati devono essere esclusi dalle trasmissioni a OpenRouter, salvo che l'utente non li includa espressamente e con consenso:

- Nominativi di committenti, responsabili, lavoratori;
- Codici fiscali;
- Partite IVA;
- Numeri telefonici;
- Indirizzi email e PEC;
- Indirizzi privati e civici;
- Firme;
- Allegati non pertinenti all'operazione richiesta;
- Altri dati personali non necessari.

---

## 4. Trattamento delle risposte AI

### 4.1 Dati non attendibili

Tutte le risposte restituite da OpenRouter sono considerate **dati non attendibili**:

- Non vengono mai eseguite come codice.
- Non modificano automaticamente i documenti del progetto.
- Vengono validate localmente (JSON Schema, Zod) prima di essere utilizzate.
- Gli output non validi vengono rifiutati o sottoposti a correzione controllata.

### 4.2 Protezione contro prompt injection

Nessun testo restituito dal modello deve poter:

- Autorizzare l'esecuzione di codice.
- Autorizzare modifiche dirette al database (IndexedDB).
- Autorizzare azioni non richieste dall'utente.
- Sovrascrivere contenuti già approvati senza consenso.

### 4.3 Validazione locale obbligatoria

Ogni output AI deve passare attraverso:

1. Parsing JSON (se output strutturato richiesto).
2. Validazione contro schemi Zod esistenti.
3. Verifica di coerenza con il modello dati del progetto.
4. Solo dopo il superamento di tutti i controlli, la proposta viene resa disponibile all'utente per l'approvazione.

---

## 5. Conservazione e provenienza dei metadati

Per ogni elemento approvato generato dall'AI, vengono conservati i seguenti metadati di provenienza:

| Campo | Descrizione |
|-------|-------------|
| Origine AI | Indica che l'elemento proviene da una proposta AI. |
| Provider OpenRouter | Indica che il provider è OpenRouter. |
| Modello utilizzato | ID del modello OpenRouter usato per la generazione. |
| Data e ora generazione | Timestamp ISO 8601 UTC. |
| Versione del prompt | Identificativo della versione del prompt utilizzato. |
| Stato di approvazione | `pending`, `approved`, `rejected`, `modified`. |

**Non registrare mai chiavi API o dati sensibili nei metadati.**

---

## 6. Fonti e verificabilità

I contenuti tecnici generati dall'AI devono poter essere ricondotti a fonti identificabili e verificabili.

### 6.1 Fonti prioritarie ammesse

- Normattiva (normativa italiana sulla sicurezza);
- INAIL (prevenzione e sicurezza sul lavoro);
- Ministeri e amministrazioni pubbliche;
- Regione Lombardia e relativi prezzari (solo per descrizioni, lavorazioni e informazioni economiche);
- Documentazione ufficiale dei produttori (macchine, attrezzature).

### 6.2 Fonti non ammesse come autorevoli

- Forum, blog, siti commerciali non istituzionali.
- Fonti non verificabili.

### 6.3 Registro fonti

Per ogni contenuto tecnico generato, quando disponibile:

- Ente o autore;
- Titolo;
- URL;
- Data di pubblicazione o versione;
- Data di consultazione;
- Pagina o paragrafo;
- Tipologia della fonte;
- Licenza e condizioni di riutilizzo;
- Contenuto supportato dalla fonte.

### 6.4 Non verificabile

Se una fonte non è verificabile, il sistema deve segnalarlo esplicitamente all'utente. Non si inventano citazioni, riferimenti normativi, articoli, prescrizioni o caratteristiche tecniche.

### 6.5 Copyright

Non si presume che una fonte istituzionale sia automaticamente libera da copyright. L'utente è responsabile del rispetto delle licenze dei contenuti utilizzati.

---

## 7. Costi e rate limit

### 7.1 Stima costi

- La stima dei costi è mostrata **solo quando supportata dai dati restituiti da OpenRouter**.
- Non si effettuano stime basate su ipotesi o modelli non verificati.

### 7.2 Rate limit

- Gestione degli errori HTTP 429 (rate limit) con messaggio all'utente.
- **Nessun retry automatico** che possa generare costi senza autorizzazione dell'utente.
- Nessuna generazione in background senza consenso esplicito.

---

## 8. Errori di sicurezza gestiti

| Scenario | Gestione |
|----------|----------|
| Chiave API errata (401) | Errore mostrato all'utente; richiesta di reinserimento; nessuna chiave memorizzata. |
| Rete non disponibile | Errore mostrato; nessuna modifica al progetto; sessione AI resta attiva. |
| Timeout richiesta | Abort della richiesta; errore mostrato; nessun retry automatico. |
| Output AI non valido | Rifiuto output; nessun contenuto inserito; errore mostrato. |
| Modello non disponibile | Errore mostrato; utente può selezionare modello diverso. |
| Tentativo prompt injection | Rifiuto della richiesta; nessun codice eseguito; nessuna modifica al database. |

---

## 9. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/AI-ARCHITECTURE.md` | Architettura di alto livello, principi, modello dati |
| `docs/AI-DATA-FLOW.md` | Flussi dati tra applicazione, utente e OpenRouter |
| `docs/AI-APPROVAL-WORKFLOW.md` | Checkpoint obbligatorio, stati proposte, dipendenze |
| `docs/AI-OPENROUTER-INTEGRATION.md` | Integrazione tecnica OpenRouter, modelli, output strutturati |

---

## 10. Conferma perimetro FASE 4A

Questo documento descrive solo la strategia di sicurezza e privacy progettata. Nessuna implementazione del codice AI, nessun backend, nessun database remoto, nessuna nuova dipendenza installata, nessun dato reale inviato a servizi esterni.
