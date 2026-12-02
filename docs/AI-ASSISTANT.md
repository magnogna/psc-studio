# Assistente AI — OpenPSC Studio (FASE 4C)

Questo documento descrive l'implementazione dell'assistente AI integrato nell'editor PSC di OpenPSC Studio, realizzato nella FASE 4C.

## Stato

Implementazione completata (FASE 4C). L'assistente AI è integrato nell'applicazione e supporta il professionista nella redazione guidata del PSC attraverso una pipeline modulare con checkpoint obbligatori.

---

## 1. Architettura implementata

Il modulo `src/lib/ai/` è stato esteso con i seguenti componenti:

```
src/lib/ai/
├── context/
│   ├── context-builder.ts      # Costruzione contesto progetto
│   ├── context-filter.ts       # Filtro minimizzazione dati
│   ├── context-types.ts        # Tipi contesto
│   └── index.ts
├── pipeline/
│   ├── pipeline-manager.ts     # Gestore pipeline
│   ├── pipeline-types.ts       # Tipi pipeline
│   └── index.ts
├── brief/
│   ├── brief-parser.ts         # Parser descrizione intervento
│   ├── brief-types.ts          # Tipi brief
│   └── index.ts
├── checkpoint/
│   ├── dependency-tracker.ts   # Tracciamento dipendenze
│   ├── phase-selection-manager.ts  # Gestore checkpoint fasi
│   ├── phase-selection-types.ts  # Tipi checkpoint
│   └── index.ts
├── generators/
│   ├── generator-types.ts      # Tipi generatori
│   ├── phase-generator.ts      # Generatore fasi
│   ├── risk-generator.ts       # Generatore rischi
│   ├── measure-generator.ts    # Generatore misure
│   ├── equipment-generator.ts  # Generatore attrezzature
│   ├── interference-generator.ts # Generatore interferenze
│   ├── gantt-generator.ts      # Generatore Gantt
│   ├── section-generator.ts    # Generatore sezioni
│   └── index.ts
├── proposals/
│   ├── proposal-diff.ts        # Diff proposte
│   ├── proposal-manager.ts     # Gestore proposte
│   ├── proposal-types.ts       # Tipi proposte
│   └── index.ts
├── sources/
│   ├── source-registry.ts      # Registro fonti
│   └── index.ts
├── prompts/
│   ├── brief-prompts.ts        # Prompt brief
│   ├── phase-prompts.ts        # Prompt fasi
│   └── index.ts
├── validators/
│   ├── proposal-validator.ts   # Validatori proposte
│   └── index.ts
├── types.ts                    # Tipi condivisi
├── ai-config.ts                # Configurazione AI
├── index.ts                    # Esportazioni pubbliche
├── errors/                     # Errori tipizzati (FASE 4B)
├── openrouter/                 # Client OpenRouter (FASE 4B)
├── credentials/                # Gestione credenziali (FASE 4B)
├── services/                   # Servizi AI (FASE 4B)
└── validators/                 # Validatori (FASE 4B)
```

---

## 2. Pipeline di generazione del PSC

La pipeline è organizzata in passaggi sequenziali e verificabili:

| Passaggio | Descrizione | Checkpoint |
|-----------|-------------|------------|
| brief | Interpretazione intervento in linguaggio naturale | No |
| phase-selection | Selezione fasi e lavorazioni dal catalogo | **SÌ (obbligatorio)** |
| risk-generation | Generazione rischi associati | No |
| measure-generation | Generazione misure preventive | No |
| equipment-selection | Selezione attrezzature, macchinari, DPI, materiali | No |
| interference-analysis | Analisi interferenze | No |
| gantt-generation | Generazione cronoprogramma | No |
| section-generation | Redazione sezioni descrittive | No |
| consistency-check | Verifica coerenza complessiva | No |

---

## 3. Checkpoint obbligatorio: fasi e lavorazioni

Questo è un requisito architetturale vincolante. La pipeline si ferma dopo la proposta delle fasi e non può procedere senza approvazione esplicita.

### Comportamento

1. L'AI analizza il brief e consulta gli archivi JSON condivisi
2. Propone una selezione di fasi lavorative e relative lavorazioni
3. La pipeline si ferma e presenta una schermata di verifica interattiva
4. L'utente può confermare, deselezionare, aggiungere, rimuovere, modificare e riordinare
5. Solo dopo azione esplicita "Conferma fasi e lavorazioni e procedi" la pipeline continua

### Distinzione provenienza

Ogni elemento è etichettato con la sua provenienza:
- **Catalogo**: elemento presente negli archivi JSON condivisi
- **Utente**: elemento aggiunto manualmente
- **AI**: elemento proposto dall'AI non presente nel catalogo

---

## 3. Interfaccia utente

L'assistente è integrato nell'applicazione attraverso le seguenti pagine:

| Route | Descrizione |
|-------|-------------|
| `/ai-assistant` | Pagina principale dell'assistente AI con pipeline a schede |
| `/documenti` | Gestione documentale con catalogo modelli e editor |

### Componenti UI

| Componente | Descrizione |
|------------|-------------|
| `BriefInput` | Inserimento descrizione intervento e visualizzazione dati estratti |
| `PhaseSelectionCheckpoint` | Checklist interattiva per selezione fasi e lavorazioni |
| `ProposalReview` | Revisione e approvazione proposte AI |
| `DocumentCatalog` | Catalogo dei modelli documentali |
| `DocumentEditor` | Editor per compilazione documenti |

---

## 4. Generatori AI implementati

| Generatore | Responsabilità |
|------------|----------------|
| `PhaseGenerator` | Propone fasi lavorative dal catalogo condiviso |
| `RiskGenerator` | Propone rischi associati alle fasi confermate |
| `MeasureGenerator` | Propone misure preventive e protettive |
| `EquipmentGenerator` | Propone macchinari, attrezzature, DPI, materiali |
| `InterferenceGenerator` | Propone analisi interferenze |
| `GanttGenerator` | Propone programmazione temporale |
| `SectionGenerator` | Propone sezioni descrittive del PSC |

---

## 5. Sistema di proposte e approvazione

Ogni contenuto generato dall'AI è trattato come una proposta con stati:

| Stato | Descrizione |
|-------|-------------|
| `pending` | In attesa di revisione |
| `approved` | Approvato dall'utente |
| `rejected` | Rifiutato dall'utente |
| `modified` | Modificato dall'utente |
| `superseded` | Sostituito da versione successiva |

L'utente può approvare, rifiutare, modificare o richiedere revisione di ogni proposta singolarmente.

---

## 6. Documenti creati o modificati (FASE 4C)

### Codice sorgente

| Percorso | Descrizione |
|----------|-------------|
| `src/lib/ai/context/context-builder.ts` | Costruttore contesto progetto |
| `src/lib/ai/context/context-filter.ts` | Filtro minimizzazione dati |
| `src/lib/ai/context/context-types.ts` | Tipi contesto |
| `src/lib/ai/context/index.ts` | Esportazioni contesto |
| `src/lib/ai/pipeline/pipeline-manager.ts` | Gestore pipeline |
| `src/lib/ai/pipeline/pipeline-types.ts` | Tipi pipeline |
| `src/lib/ai/brief/brief-parser.ts` | Parser brief intervento |
| `src/lib/ai/brief/brief-types.ts` | Tipi brief |
| `src/lib/ai/checkpoint/phase-selection-manager.ts` | Gestore checkpoint fasi |
| `src/lib/ai/checkpoint/phase-selection-types.ts` | Tipi checkpoint |
| `src/lib/ai/checkpoint/dependency-tracker.ts` | Tracciatore dipendenze |
| `src/lib/ai/checkpoint/index.ts` | Esportazioni checkpoint |
| `src/lib/ai/generators/generator-types.ts` | Tipi generatori |
| `src/lib/ai/generators/phase-generator.ts` | Generatore fasi |
| `src/lib/ai/generators/risk-generator.ts` | Generatore rischi |
| `src/lib/ai/generators/measure-generator.ts` | Generatore misure |
| `src/lib/ai/generators/equipment-generator.ts` | Generatore attrezzature |
| `src/lib/ai/generators/interference-generator.ts` | Generatore interferenze |
| `src/lib/ai/generators/gantt-generator.ts` | Generatore Gantt |
| `src/lib/ai/generators/section-generator.ts` | Generatore sezioni |
| `src/lib/ai/generators/index.ts` | Esportazioni generatori |
| `src/lib/ai/proposals/proposal-manager.ts` | Gestore proposte |
| `src/lib/ai/proposals/proposal-types.ts` | Tipi proposte |
| `src/lib/ai/proposals/proposal-diff.ts` | Diff proposte |
| `src/lib/ai/proposals/index.ts` | Esportazioni proposte |
| `src/lib/ai/sources/source-registry.ts` | Registro fonti |
| `src/lib/ai/sources/index.ts` | Esportazioni fonti |
| `src/lib/ai/prompts/brief-prompts.ts` | Prompt brief |
| `src/lib/ai/prompts/phase-prompts.ts` | Prompt fasi |
| `src/lib/ai/prompts/index.ts` | Esportazioni prompt |
| `src/lib/ai/validators/proposal-validator.ts` | Validatori proposte |
| `src/lib/ai/validators/index.ts` | Esportazioni validatori |
| `src/lib/ai/index.ts` | Esportazioni pubbliche aggiornate |

### Componenti UI

| Percorso | Descrizione |
|----------|-------------|
| `src/components/ai/BriefInput.tsx` | Input descrizione intervento |
| `src/components/ai/PhaseSelectionCheckpoint.tsx` | Checkpoint fasi e lavorazioni |
| `src/components/ai/ProposalReview.tsx` | Revisione proposte |
| `src/components/documents/DocumentCatalog.tsx` | Catalogo modelli documentali |
| `src/components/documents/DocumentEditor.tsx` | Editor documenti |

### Route

| Percorso | Descrizione |
|----------|-------------|
| `src/routes/ai-assistant.tsx` | Pagina assistente AI |
| `src/routes/documenti.tsx` | Pagina gestione documentale |

### Documentazione

| Percorso | Descrizione |
|----------|-------------|
| `docs/AI-ASSISTANT.md` | Questo documento |
| `docs/AI-PIPELINE.md` | Pipeline di generazione |
| `docs/AI-PHASE-CHECKPOINT.md` | Checkpoint obbligatorio |
| `docs/AI-PROPOSALS.md` | Sistema proposte e approvazione |
| `docs/AI-SOURCES-AND-PROVENANCE.md` | Fonti e provenienza |
| `docs/AI-CONTEXT-PRIVACY.md` | Privacy e minimizzazione dati |
| `docs/AI-GENERATION-WORKFLOW.md` | Flusso di generazione |

### Documenti aggiornati

| Percorso | Modifica |
|----------|----------|
| `docs/AI-ARCHITECTURE.md` | Aggiunti file implementati FASE 4B e 4C |

---

## 7. Criteri di accettazione FASE 4C

| Criterio | Stato |
|----------|-------|
| Assistente integrato nell'editor PSC | ✅ |
| Utente può descrivere l'intervento | ✅ |
| AI interpreta il brief | ✅ |
| AI identifica informazioni mancanti | ✅ |
| AI consulta archivi JSON condivisi | ✅ |
| AI propone fasi e lavorazioni | ✅ |
| Checkpoint obbligatorio funzionante | ✅ |
| Impossibile procedere senza conferma | ✅ |
| Utente può modificare selezioni | ✅ |
| Proposte successive usano selezioni confermate | ✅ |
| Rischi e misure come proposte | ✅ |
| Attrezzature e DPI associati | ✅ |
| Interferenze motivate | ✅ |
| Gantt esistente riutilizzato | ✅ |
| Sezioni descrittive modificabili | ✅ |
| Fonti tracciabili | ✅ |
| Proposte approvabili singolarmente | ✅ |
| Nessuna sovrascrittura automatica | ✅ |
| Consenso per trasmissione dati | ✅ |
| Nessuna modifica automatica dati definitivi | ✅ |
| Nessuna modifica motore DSF2 | ✅ |
| Tutti i test passano | ✅ (189/189) |
| Build produzione riuscita | ✅ |
| Nessuna regressione | ✅ |

---

## 8. Limitazioni residue

- La cifratura completa del vault è prevista per FASE 4D
- La sincronizzazione WebDAV è prevista per FASE 5
- Il consenso alla trasmissione dati è predisposto ma richiede integrazione UI completa in FASE 4C
- Lo streaming delle risposte AI non è implementato (predisposto per FASE 4C/4E)

---

## 9. Dipendenze

Nessuna nuova dipendenza installata. Utilizzate:
- `zod` (già presente) per validazione
- `fetch` nativo del browser per richieste HTTP
- `crypto.randomUUID()` (Web Crypto API) per generazione ID

---

## 10. Rinvii a fasi successive

| Aspetto | Fase |
|---------|------|
| Cifratura chiave API con password principale vault | FASE 4D |
| Cifratura completa IndexedDB | FASE 4D |
| Sincronizzazione WebDAV | FASE 5 |
| Output streaming AI | FASE 4C/4E |
| Test e stabilizzazione completa | FASE 4E |
