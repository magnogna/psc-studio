# Flusso Dati AI — PSC Studio (FASE 4A)

Questo documento descrive i flussi di dati tra l'applicazione PSC Studio, gli archivi JSON condivisi, l'utente e OpenRouter durante l'integrazione dell'intelligenza artificiale.

## Stato

Documento di analisi e progettazione (FASE 4A). Nessuna implementazione del codice AI è stata effettuata in questa fase.

---

## 1. Principi di flusso dati

| Principio | Descrizione |
|-----------|-------------|
| **Unidirezionalità controllata** | I dati fluiscono dall'applicazione all'AI solo su richiesta esplicita dell'utente, con consenso. |
| **Nessun invio automatico** | Nessun dato del progetto viene trasmesso a OpenRouter senza consenso esplicito e previa anteprima. |
| **Minimizzazione** | Vengono inviati solo i dati strettamente necessari per l'operazione richiesta. |
| **Separazione consenso** | Il consenso alla trasmissione dei dati è separato dall'approvazione dei contenuti generati. |
| **Local-first** | Le proposte AI restano nello stato locale fino a esplicita approvazione dell'utente. |

---

## 2. Attori e confini

```
┌─────────────────────────────────────────────────────────────────────┐
│                         APPLICAZIONE PSC STUDIO                      │
│  (browser, statico, local-first, IndexedDB, archivi JSON condivisi) │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              │  fetch diretto (nessun backend)
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         OPENROUTER API                               │
│  (https://openrouter.ai/api/v1/...)                                  │
└─────────────────────────────────────────────────────────────────────┘
```

Confini di fiducia:
- Tutto ciò che è dentro `PSC STUDIO` è considerato ambiente locale di fiducia (dati utente, IndexedDB, archivi JSON condivisi già validati).
- Tutto ciò che proviene da `OPENROUTER` è considerato dato non attendibile: validazione obbligatoria prima dell'uso.
- La chiave API dell'utente non esce mai dalla memoria volatile del browser.

---

## 3. Flussi dati dettagliati

### 3.1 Flusso A: Caricamento archivi JSON condivisi (preesistente, FASE 3)

Non modifica i dati personali. È prerequisito per l'AI.

```
Utente richiede aggiornamento cataloghi
        │
        ▼
Applicazione recupera manifest.json da Codeberg Pages (URL relativo)
        │
        ▼
Validazione manifest (struttura, ID univoci, percorsi sicuri)
        │
        ▼
Per ogni archivio pubblicato:
  ├─ Scarica file JSON
  ├─ Calcola SHA-256 sul contenuto esatto
  ├─ Confronta con hash del manifest
  ├─ Parsing JSON
  ├─ Validazione contro schema Zod corrispondente
  ├─ Verifica conteggio record
  └─ Se tutto ok: memorizza in cache IndexedDB (psc-archives-*)
        │
        ▼
Archivi disponibili per consultazione da parte dell'AI
```

Dati coinvolti: solo archivi pubblici (dati generali, non personali).

---

### 3.2 Flusso B: Sessione AI e gestione chiave

```
Utente apre pannello configurazione AI
        │
        ▼
Campo mascherato: inserimento chiave API OpenRouter
        │
        ▼
Chiave memorizzata in variabile JavaScript (memoria volatile)
        │
        ▼
(Opzionale) Test di connessione: richiesta modelli OpenRouter
        │
        ▼
Recupero lista modelli disponibili (GET /api/v1/models)
        │
        ▼
Visualizzazione modelli con nome, provider, ID, costi, contesto
        │
        ▼
Utente seleziona modello
        │
        ▼
Sessione AI attiva: chiave in memoria, pronto per richieste
```

**Fine sessione**: ricaricamento pagina o chiusura → chiave cancellata automaticamente.

---

### 3.3 Flusso C: Interpretazione intervento iniziale (brief)

```
Utente descrive intervento in linguaggio naturale
        │
        ▼
Applicazione costruisce contesto minimizzato:
  - descrizione intervento (fornita da utente)
  - dati progetto già presenti (sempre se pertinenti)
  - nessun dato personale (nomi, CF, indirizzi) se non necessario
        │
        ▼
Schermata anteprima trasmissione:
  - operazione: interpretazione intervento
  - modello selezionato
  - dati che verranno inviati
  - consenso esplicito richiesto
        │
        ▼ (se utente conferma)
fetch POST https://openrouter.ai/api/v1/chat/completions
  - header: Authorization: Bearer <chiave in memoria>
  - body: { model, messages: [brief], ... }
        │
        ▼
Risposta OpenRouter (dato non attendibile)
        │
        ▼
Validazione locale JSON/Zod
        │
        ▼
Se valido: proposta dati strutturati (dati estratti, informazioni mancanti)
Se non valido: errore, nessuna modifica al progetto
        │
        ▼
Presentazione all'utente per verifica e completamento dati mancanti
```

---

### 3.4 Flusso D: Selezione fasi e lavorazioni (CHECKPOINT OBBLIGATORIO)

```
Input: dati brief confermati
        │
        ▼
Applicazione consulta archivi JSON condivisi già in cache
        │
        ▼
Costruzione prompt: cercare fasi lavorative pertinenti nel catalogo
        │
        ▼
Schermata anteprima trasmissione (consenso esplicito)
        │
        ▼ (se utente conferma)
fetch POST OpenRouter
        │
        ▼
Validazione output AI
        │
        ▼
Costruzione proposta fasi e lavorazioni:
  - elementi dal catalogo (con ID catalogo)
  - elementi proposti dall'AI (non nel catalogo, chiaramente identificati)
  - elementi inseriti manualmente dall'utente
        │
        ▼
SCHERMATA CHECKPOINT OBBLIGATORIO
  - checklist interattiva fasi › lavorazioni
  - distinzione provenienza: catalogo / utente / AI
  - utente può confermare, deselezionare, aggiungere, rimuovere, modificare, riordinare
        │
        ▼ (solo dopo azione esplicita "Conferma")
Checkpoint segnato come approvato
        │
        ▼
Selezione confermata diventa base per fasi successive
```

**Regola vincolante**: la pipeline NON prosegue alla generazione rischi, misure, Gantt o sezioni senza questo checkpoint.

---

### 3.5 Flusso E: Generazione rischi e misure preventive

```
Input: fasi e lavorazioni approvate al checkpoint
        │
        ▼
Consulta archivi condivisi per rischi/misure già presenti
        │
        ▼
Prompt AI: proporre rischi e misure per ogni fase/lavorazione
        │
        ▼
Schermata anteprima trasmissione (consenso esplicito)
        │
        ▼ (se utente conferma)
fetch POST OpenRouter
        │
        ▼
Validazione locale output
        │
        ▼
Proposte rischi/misure con stato "pending"
        │
        ▼
Utente approva, rifiuta o modifica singolarmente o in gruppo
        │
        ▼
Elementi approvati memorizzati localmente con metadati provenienza
```

---

### 3.6 Flusso F: Selezione macchinari, attrezzature, DPI, materiali

Stesso schema del flusso E. Input: lavorazioni approvate. Output: elementi pertinenti con distinzione catalogo / utente / AI.

---

### 3.7 Flusso G: Analisi interferenze

```
Input: fasi, lavorazioni, attrezzature, imprese, aree cantiere
        │
        ▼
Prompt AI: individuare interferenze tra elementi
        │
        ▼
Validazione e presentazione proposte interferenze
        │
        ▼
Utente conferma, rifiuta o modifica
```

---

### 3.8 Flusso H: Programmazione temporale (Gantt)

```
Input: fasi, durate (utente o stimate), dipendenze, interferenze
        │
        ▼
Prompt AI: proporre cronoprogramma coerente
        │
        ▼
Validazione e presentazione bozza Gantt
        │
        ▼
Utente approva, modifica date/durate, riordina
        │
        ▼
Integrazione con sistema Gantt esistente (src/lib/dsf2/gantt.ts)
```

---

### 3.9 Flusso I: Redazione sezioni descrittive PSC

```
Input: tutti i dati approvati nelle fasi precedenti
        │
        ▼
Prompt AI: proporre bozze sezioni descrittive
        │
        ▼
Validazione e presentazione bozze
        │
        ▼
Utente modifica, approva o rifiuta sezione per sezione
```

---

## 4. Stati delle proposte e transizioni

```
pending ──► approved
   │          │
   │          ▼ (utente modifica prima di approvare)
   │        modified ──► approved
   │
   ▼ (utente rifiuta)
rejected

approved ──► superseded (se fase/modifica successiva invalida)
```

Ogni proposta ha:
- `id`: UUID locale;
- `status`: uno degli stati sopra;
- `source`: `catalog` \| `user` \| `ai`;
- `catalogId`, `catalogVersion`: se proveniente da catalogo condiviso;
- `createdAt`, `reviewedAt`: timestamp ISO 8601 UTC;
- `data`: contenuto tipizzato;
- `justification`: motivazione AI (se `source === "ai"`);
- `sources[]`: riferimenti fonti verificabili.

---

## 5. Esempio di payload inviato a OpenRouter (illustrativo)

```json
{
  "model": "openrouter/auto",
  "messages": [
    {
      "role": "system",
      "content": "Sei un assistente per la redazione di Piani di Sicurezza e Coordinamento (PSC). Rispondi in italiano con output JSON strutturato. Non inventare riferimenti normativi."
    },
    {
      "role": "user",
      "content": "Intervento: sostituzione manto di copertura villino monofamiliare. Durata 6 mesi. Due imprese. Importo 50.000 euro. Estrai dati strutturati e indica informazioni mancanti."
    }
  ],
  "response_format": { "type": "json_object" },
  "temperature": 0.2
}
```

**Nota**: il payload effettivo dipende dalle capacità del modello selezionato. Se il modello non supporta `response_format`, si usa fallback con prompt che richiede JSON e validazione locale.

---

## 6. Esempio di proposta archiviata localmente

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "type": "phase",
  "status": "pending",
  "source": "ai",
  "catalogId": null,
  "catalogVersion": null,
  "data": {
    "name": "Rimozione manto di copertura esistente",
    "phaseType": "edilizia",
    "description": "Smantellamento del manto di copertura esistente e carico su mezzi di trasporto.",
    "durationDays": 5
  },
  "justification": "Fase pertinente per intervento di sostituzione copertura, desunta da prassi comune. Non presente nel catalogo condiviso.",
  "sources": [
    {
      "authority": "INAIL",
      "title": "Lavori in quota - coperture",
      "url": "https://www.inail.it/",
      "accessedAt": "2026-12-01T10:00:00Z",
      "contentSupported": "Procedure per lavori su coperture",
      "verified": true
    }
  ],
  "createdAt": "2026-12-01T10:00:00Z"
}
```

---

## 7. Protezione dati personali nel flusso

Prima di ogni invio a OpenRouter, il `context-filter.ts` (da implementare in FASE 4C) applica:

| Dato | Azione |
|------|--------|
| Descrizione intervento | Inviato (necessario per contesto) |
| Dati anagrafici committente | Escluso, salvo consenso esplicito |
| Codici fiscali / Partite IVA | Esclusi |
| Indirizzi privati | Esclusi |
| Numeri telefonici | Esclusi |
| Firme | Esclusi |
| Allegati non pertinenti | Esclusi |

L'utente visualizza in anteprima cosa verrà inviato e può modificare il contesto prima di confermare.

---

## 8. Gestione errori nel flusso dati

| Errore | Gestione |
|--------|----------|
| Rete non disponibile | Errore mostrato all'utente; nessuna modifica al progetto; sessione AI resta attiva |
| Timeout | Abort richiesta; errore mostrato; nessun retry automatico a pagamento |
| Rate limit (429) | Errore mostrato; nessun retry automatico; utente può riprovare manualmente |
| Output JSON non valido | Rifiuto output; nessun contenuto inserito nel progetto; errore mostrato |
| Modello non disponibile | Errore mostrato; utente può selezionare modello diverso |
| Chiave API non valida (401) | Errore mostrato; richiesta di reinserimento chiave |

---

## 9. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/AI-ARCHITECTURE.md` | Architettura di alto livello, moduli, principi, modello dati |
| `docs/AI-PRIVACY-SECURITY.md` | Sicurezza, chiave API, consenso, privacy |
| `docs/AI-APPROVAL-WORKFLOW.md` | Checkpoint obbligatorio, stati proposte, dipendenze |
| `docs/AI-OPENROUTER-INTEGRATION.md` | Integrazione tecnica OpenRouter, modelli, output strutturati |

---

## 10. Conferma perimetro FASE 4A

Questo documento descrive solo flussi dati progettati. Nessuna implementazione del codice AI, nessun backend, nessun database remoto, nessuna nuova dipendenza installata, nessun dato reale inviato a servizi esterni.
