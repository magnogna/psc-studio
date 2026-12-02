# Architettura Integrazione AI — PSC Studio (FASE 4A)

Questo documento descrive l'architettura di alto livello per l'integrazione dell'intelligenza artificiale tramite OpenRouter nell'editor PSC di PSC Studio.

## Stato

Documento di analisi e progettazione (FASE 4A). Nessuna implementazione del codice AI è stata effettuata in questa fase.

---

## 1. Principi fondamentali

| Principio | Descrizione |
|-----------|-------------|
| **Local-first** | Tutti i dati personali restano nel browser (IndexedDB). Nessun backend, nessun database centrale. |
| **OpenRouter diretto** | Il browser contatta OpenRouter direttamente. Nessun proxy, nessun backend intermedio. |
| **AI come supporto, non come decisore** | L'AI genera proposte. L'utente professionista approva, modifica o rifiuta ogni contenuto. |
| **Checkpoint obbligatorio** | La selezione di fasi e lavorazioni deve essere approvata esplicitamente prima di ogni successiva generazione. |
| **Minimizzazione dati** | Vengono trasmessi a OpenRouter solo i dati strettamente necessari per l'operazione richiesta. |
| **Nessuna credenziale persistente** | La chiave API OpenRouter rimane solo in memoria volatile durante la sessione. |

---

## 2. Architettura esistente analizzata (riutilizzo)

PSC Studio è già strutturato in modo modulare e local-first. I seguenti moduli esistenti sono riutilizzabili senza modifiche:

| Modulo esistente | Responsabilità | Riutilizzo per l'AI |
|------------------|----------------|---------------------|
| `src/lib/archives/` | Caricamento, validazione, cache, SHA-256, importazione archivi JSON condivisi | Fonte di conoscenza per fasi, rischi, misure, macchinari, ecc. |
| `src/lib/dsf2/` | Parser/scrittore DSF2, store, insert, catalogo, report | Modello dati del PSC aperto; lettura/scrittura sezioni XML |
| `src/lib/dsf2/catalog.ts` | Gruppi di sezioni (anagrafica, lavorazioni, rischi, fascicolo, procedure) | Mappatura tra entità DSF2 e categorie AI |
| `src/lib/dsf2/store.ts` | Stato del documento aperto, mutazioni, bozze locali | Accesso ai contenuti del PSC da inviare all'AI (minimizzati) |
| `src/lib/dsf2/gantt.ts` | Cronoprogramma, date, durate | Riutilizzo per la programmazione proposta dall'AI |
| `src/lib/dsf2/risks.ts` | Elenco rischi valutabili (P × E) | Base per proposta rischi AI |
| `src/lib/dsf2/report.ts` | Grafo collegamenti fasi › lavoratori › attrezzi › rischi › misure | Base per analisi interferenze e relazioni |
| `src/lib/dsf2/template.ts` | Creazione documento da modello | Riutilizzo per strutturare nuovo PSC |

Non è necessario modificare il motore DSF2, il Gantt, la persistenza IndexedDB esistente o il formato DSF2.

---

## 3. Struttura modulare proposta (`src/lib/ai/`)

La struttura è indicativa e adattata ai moduli già presenti. Nessun modulo viene duplicato.

```
src/lib/ai/
├── types.ts              # Tipi TypeScript condivisi (proposte, stati, fonti)
├── ai-config.ts          # Configurazione AI (provider, modello, endpoint)
├── ai-session.ts         # Gestione sessione AI (chiave in memoria, consenso)
├── index.ts              # Esportazioni pubbliche del modulo AI
│
├── openrouter/
│   ├── openrouter-client.ts   # Client HTTP verso OpenRouter (fetch diretto)
│   ├── models-service.ts      # Recupero dinamico lista modelli OpenRouter
│   └── types.ts               # Tipi specifici OpenRouter (modello, prezzi, capacità)
│
├── context/
│   ├── context-builder.ts     # Costruzione contesto da inviare all'AI
│   └── context-filter.ts      # Filtro minimizzazione dati personali
│
├── prompts/
│   ├── brief-analysis.ts      # Prompt interpretazione intervento iniziale
│   ├── phase-selection.ts     # Prompt selezione fasi dal catalogo
│   ├── risk-generation.ts     # Prompt proposta rischi e misure
│   ├── measure-generation.ts  # Prompt proposta misure preventive
│   ├── equipment-selection.ts # Prompt selezione macchinari/attrezzature/DPI
│   ├── interference-analysis.ts # Prompt analisi interferenze
│   ├── gantt-generation.ts    # Prompt programmazione temporale
│   ├── section-generation.ts  # Prompt redazione sezioni descrittive PSC
│   └── consistency-check.ts   # Prompt verifica coerenza e completezza
│
├── generators/
│   ├── brief-generator.ts     # Orchestrazione interpretazione intervento
│   ├── phase-generator.ts     # Orchestrazione selezione fasi
│   ├── risk-generator.ts      # Orchestrazione proposta rischi
│   ├── measure-generator.ts   # Orchestrazione proposta misure
│   └── gantt-generator.ts     # Orchestrazione programmazione Gantt
│
├── validators/
│   └── ai-output-validator.ts # Validazione output AI tramite Zod e schemi esistenti
│
├── approval/
│   ├── proposal-manager.ts    # Gestione proposte AI (stati, dipendenze)
│   ├── approval-manager.ts    # Gestione checkpoint obbligatorio e approvazioni
│   └── dependency-tracker.ts  # Tracciamento dipendenze tra fasi e contenuti generati
│
└── errors/
    └── ai-errors.ts           # Errori tipizzati AI (rete, timeout, rate limit, validazione)
```

---

## 4. Modello dati proposto (contratti TypeScript)

I contratti TypeScript sono definiti in `src/lib/ai/types.ts`. Non inventano contenuti tecnici di sicurezza.

### 4.1 Stati di proposta

```typescript
type ProposalStatus =
  | "pending"     // In attesa di revisione utente
  | "approved"    // Approvato dall'utente
  | "rejected"    // Rifiutato dall'utente
  | "modified"    // Modificato dall'utente prima dell'approvazione
  | "superseded"  // Sostituito da una versione successiva
```

### 4.2 Proposta generica

```typescript
interface AIProposal<T = unknown> {
  id: string;                     // UUID locale
  type: "phase" | "work-operation" | "risk" | "measure" | "equipment" | "ppe" | "material" | "procedure" | "gantt" | "section";
  status: ProposalStatus;
  source: "catalog" | "user" | "ai";  // provenienza
  catalogId?: string;             // ID elemento nel catalogo condiviso, se presente
  catalogVersion?: string;        // versione catalogo al momento della selezione
  data: T;                        // contenuto della proposta
  justification?: string;         // motivazione AI (se source === "ai")
  sources?: SourceReference[];    // riferimenti fonti (se applicabile)
  createdAt: string;              // ISO 8601 UTC
  reviewedAt?: string;            // data revisione utente
  reviewedBy?: string;            // ruolo utente (opzionale, non salvato)
}
```

### 4.3 Checkpoint fasi e lavorazioni

```typescript
interface PhaseSelectionCheckpoint {
  id: string;
  interventionDescription: string; // testo fornito dall'utente
  phases: PhaseProposal[];         // fasi selezionate/proposte
  status: "open" | "approved" | "rejected"; // stato checkpoint
  approvedAt?: string;             // data conferma esplicita utente
  userModifications: boolean;      // true se utente ha modificato la selezione AI
}
```

### 4.4 Riferimento fonte

```typescript
interface SourceReference {
  authority: string;        // es. "INAIL", "Normattiva", "Produttore X"
  title: string;
  url?: string;
  version?: string;
  accessedAt: string;       // data consultazione
  pageOrSection?: string;
  contentSupported: string; // descrizione contenuto supportato
  license?: string;
  verified: boolean;        // true se fonte verificabile
}
```

---

## 5. Pipeline di generazione del PSC (flusso completo)

La pipeline è organizzata in passaggi distinti e verificabili. Ogni passaggio produce proposte che l'utente deve approvare prima di procedere.

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Interpretazione intervento (brief)                       │
│    Input: descrizione utente → Output: dati strutturati     │
│    Checkpoint: utente verifica e completa dati mancanti     │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. Selezione fasi lavorative (catalogo condiviso)           │
│    Input: dati brief → Output: proposta fasi + lavorazioni  │
│    CHECKPOINT OBBLIGATORIO: approvazione esplicita fasi     │
└─────────────────────────────────────────────────────────────┘
                              ↓ (solo dopo checkpoint)
┌─────────────────────────────────────────────────────────────┐
│ 3. Proposta rischi e misure preventive                      │
│    Input: fasi approvate → Output: rischi + misure          │
│    Checkpoint: approvazione rischi/misure                   │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ 4. Selezione macchinari, attrezzature, DPI, materiali       │
│    Input: lavorazioni approvate → Output: elementi pertinenti│
│    Checkpoint: approvazione elementi                        │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ 5. Analisi interferenze                                     │
│    Input: fasi, lavorazioni, attrezzature → Output: interferenze│
│    Checkpoint: conferma interferenze                        │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ 6. Programmazione temporale (Gantt)                         │
│    Input: fasi, durate, dipendenze → Output: cronoprogramma │
│    Checkpoint: approvazione Gantt                           │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ 7. Redazione sezioni descrittive PSC                        │
│    Input: tutti i dati approvati → Output: bozze sezioni    │
│    Checkpoint: revisione e approvazione sezioni             │
└─────────────────────────────────────────────────────────────┘
```

---

## 6. Checkpoint obbligatorio: fasi e lavorazioni

Questo passaggio è un requisito architetturale vincolante e non può essere aggirato.

### 6.1 Comportamento

1. L'AI analizza il brief e consulta gli archivi JSON condivisi.
2. Propone una selezione di fasi lavorative e relative lavorazioni.
3. La pipeline si **ferma**. Non prosegue automaticamente.
4. Viene presentata all'utente una schermata di verifica e approvazione interattiva.
5. L'utente può:
   - confermare o deselezionare fasi e lavorazioni;
   - aggiungere fasi/lavorazioni mancanti;
   - rimuovere elementi non pertinenti;
   - modificare descrizioni;
   - riordinare;
   - consultare provenienza (catalogo vs utente vs AI).
6. Solo dopo azione esplicita "Conferma fasi e lavorazioni e procedi" la pipeline continua.

### 6.2 Distinzione provenienza nella schermata

| Badge | Significato |
|-------|-------------|
| Catalogo | Elemento presente negli archivi JSON condivisi |
| Utente | Elemento aggiunto manualmente dall'utente |
| AI | Elemento proposto dall'AI non presente nel catalogo |

Gli elementi proposti dall'AI devono essere accompagnati da motivazione e fonti, quando applicabile.

---

## 7. Strategia di sicurezza e privacy

### 7.1 Chiave API OpenRouter

- Inserita direttamente dall'utente tramite campo mascherato.
- Mantenuta esclusivamente in memoria volatile (variabile JavaScript).
- Non salvata in localStorage, sessionStorage, IndexedDB, cookie.
- Non inclusa in backup, bundle, variabili VITE_, URL, log.
- Cancellata al ricaricamento della pagina o chiusura.
- Test di connessione disponibile prima dell'uso.

### 7.2 Consenso alla trasmissione

Prima di ogni invio a OpenRouter, schermata di anteprima che indica:
- Operazione richiesta;
- Modello selezionato;
- Dati del progetto che saranno trasmessi;
- Sezioni del PSC coinvolte;
- Informazioni escluse;
- Dati sensibili rilevati (nomi, CF, indirizzi, telefoni, firme).

L'utente fornisce consenso esplicito per ogni trasmissione. Il consenso all'invio è separato dall'approvazione dei contenuti generati.

### 7.3 Dati esclusi (salvo consenso esplicito)

- Nominativi di committenti e responsabili;
- Codici fiscali, Partite IVA;
- Numeri telefonici, email, PEC;
- Indirizzi privati;
- Firme;
- Allegati non pertinenti;
- Altri dati personali non necessari.

### 7.4 Trattamento delle risposte AI

Tutte le risposte di OpenRouter sono trattate come dati non attendibili:
- Validazione JSON Schema/Zod prima dell'uso;
- Nessun esecuzione di codice contenuto nelle risposte;
- Nessuna modifica automatica ai documenti;
- Protezione contro prompt injection.

---

## 8. Integrazione OpenRouter prevista

| Componente | Responsabilità |
|------------|----------------|
| `openrouter-client.ts` | Chiamate HTTP fetch diretto a `https://openrouter.ai/api/v1/chat/completions` |
| `models-service.ts` | Recupero dinamico modelli da `https://openrouter.ai/api/v1/models` |
| `ai-session.ts` | Gestione chiave in memoria, consenso, timeout, rate limit |

### 8.1 Selezione modelli

- Recupero dinamico della lista modelli OpenRouter.
- Nessun modello hardcoded.
- Visualizzazione nome, provider, ID, costi input/output, contesto massimo, capacità.
- Selezione manuale modificabile senza cambiare codice.
- Gestione modelli non più disponibili.

### 8.2 Output strutturati

- Preferenza per output JSON validabile.
- Verifica capacità modello prima di richiedere output strutturato.
- Fallback compatibili se output non strutturato.
- Validazione locale obbligatoria prima dell'uso.

---

## 9. Fonti e provenienza dei contenuti

Fonti prioritarie ammesse:
- Normattiva (normativa);
- INAIL (prevenzione e sicurezza);
- Ministeri e amministrazioni pubbliche;
- Regione Lombardia e relativi prezzari (solo per descrizioni, lavorazioni, informazioni economiche);
- Documentazione ufficiale dei produttori (macchine, attrezzature).

Non ammesse come fonti normative/tecniche autorevoli: forum, blog, siti commerciali.

Ogni contenuto tecnico generato dall'AI deve poter essere ricondotto a un registro fonti con:
- Ente/autore, titolo, URL, data pubblicazione/versione, data consultazione, pagina/paragrafo, tipologia, licenza, contenuto supportato.

Se una fonte non è verificabile, il sistema lo segnala esplicitamente.

---

## 10. Dipendenze e criticità

| Criticità | Descrizione | Mitigazione |
|-----------|-------------|-------------|
| CORS OpenRouter | Richieste browser dirette potrebbero essere bloccate | Verificare documentazione OpenRouter; se incompatibile, documentare limite senza proxy insicuro |
| Chiave in memoria | Chiave visibile in DevTools e richieste di rete | Documentare il limite; non implementare soluzioni insicure |
| Costi AI | Nessuna stima dei costi se non supportata da OpenRouter | Mostrare consumi solo quando restituiti dal provider; nessun retry automatico a pagamento |
| Output incompleti | Modello potrebbe restituire JSON non valido | Validazione locale Zod; rifiuto output non validi; correzione controllata |
| Dipendenze contenuti | Modifica fase può invalidare rischi/Gantt già generati | Dependency tracker; segnalazione incoerenze; nessuna sovrascrittura automatica |

---

## 11. File da creare (FASE 4B+)

I seguenti file sono stati implementati nella FASE 4B:

```
src/lib/ai/types.ts
src/lib/ai/ai-config.ts
src/lib/ai/index.ts
src/lib/ai/errors/ai-errors.ts
src/lib/ai/errors/error-normalizer.ts
src/lib/ai/openrouter/openrouter-types.ts
src/lib/ai/openrouter/openrouter-errors.ts
src/lib/ai/openrouter/openrouter-client.ts
src/lib/ai/openrouter/openrouter-models.ts
src/lib/ai/openrouter/openrouter-response.ts
src/lib/ai/credentials/credential-provider.ts
src/lib/ai/credentials/memory-credential-provider.ts
src/lib/ai/services/connection-service.ts
src/lib/ai/services/models-service.ts
src/lib/ai/services/completion-service.ts
src/lib/ai/validators/model-validator.ts
```

I seguenti file sono previsti per le fasi successive (4C, 4D), non per questa fase:

```
src/lib/ai/ai-session.ts
src/lib/ai/context/context-builder.ts
src/lib/ai/context/context-filter.ts
src/lib/ai/prompts/*.ts
src/lib/ai/generators/*.ts
src/lib/ai/validators/ai-output-validator.ts
src/lib/ai/approval/*.ts
```

Documentazione correlata:
- `docs/AI-DATA-FLOW.md`
- `docs/AI-PRIVACY-SECURITY.md`
- `docs/AI-APPROVAL-WORKFLOW.md`
- `docs/AI-OPENROUTER-INTEGRATION.md`
- `docs/OPENROUTER-IMPLEMENTATION.md`
- `docs/OPENROUTER-MODELS.md`
- `docs/OPENROUTER-SECURITY.md`
- `docs/OPENROUTER-TROUBLESHOOTING.md`

---

## 12. Decisioni che richiedono approvazione

1. **Modello OpenRouter predefinito**: nessun modello viene fissato come dipendenza permanente; l'utente sceglie. Non serve approvazione.
2. **Flusso OAuth PKCE**: valutato e rimandato; non implementato in questa fase per complessità e requisiti di sicurezza statica. Conferma richiesta se si desidera valutare in futuro.
3. **CORS OpenRouter**: se le richieste dirette dal browser non sono compatibili, documentare il limite invece di implementare proxy. Conferma richiesta per procedere con documentazione del limite.

---

## 13. Conferma perimetro FASE 4A

- Nessuna implementazione del codice AI è stata effettuata.
- Nessuna modifica al motore DSF2.
- Nessun backend introdotto.
- Nessun database remoto.
- Nessuna nuova dipendenza installata.
- Nessuna alterazione al sistema di persistenza IndexedDB esistente.
- Nessuna modifica alla logica del Gantt.
- Nessun contenuto tecnico di sicurezza inventato.
- Nessun dato reale del PSC inviato a servizi esterni.
- Nessun deploy, push, commit o modifica DNS.

La FASE 4A si limita ad analisi, progettazione e documentazione architetturale.
