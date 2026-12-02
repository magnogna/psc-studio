# Flusso di Generazione AI — OpenPSC Studio (FASE 4C)

Questo documento descrive il flusso completo di generazione assistita del PSC implementato nella FASE 4C.

## Stato

Implementazione completata (FASE 4C).

---

## 1. Flusso completo

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Interpretazione intervento (brief)                        │
│    Input: descrizione utente → Output: dati strutturati      │
│    Checkpoint: utente verifica e completa dati mancanti      │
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
│    Input: fasi, lavorazioni, attrezzature → Output: interf. │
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

## 2. Controllo professionale

L'AI non deve mai:

- Dichiarare che un PSC è conforme alla normativa
- Dichiarare che un PSC è approvato da un ente certificatore
- Dichiarare che un PSC è pronto per la firma
- Presentare una valutazione di rischio come definitiva o professionale

Ogni contenuto generato deve essere accompagnato dall'avviso che richiede la valutazione del professionista competente.

---

## 3. Gestione delle modifiche successive

Se l'utente modifica una fase o una lavorazione già approvata:

1. Il sistema identifica i contenuti potenzialmente dipendenti
2. Segnala le possibili incoerenze
3. Indica quali rischi, misure, interferenze o attività del Gantt potrebbero richiedere revisione
4. Consente all'utente di scegliere se richiedere una nuova elaborazione
5. Non sovrascrive contenuti già approvati o modificati manualmente
6. Non rigenera automaticamente l'intero PSC

---

## 4. File implementati

| Percorso | Descrizione |
|----------|-------------|
| `src/lib/ai/pipeline/pipeline-manager.ts` | Gestore pipeline |
| `src/lib/ai/checkpoint/phase-selection-manager.ts` | Gestore checkpoint |
| `src/lib/ai/generators/` | Generatori contenuti |
| `src/lib/ai/proposals/proposal-manager.ts` | Gestore proposte |
| `src/components/ai/BriefInput.tsx` | Componente brief |
| `src/components/ai/PhaseSelectionCheckpoint.tsx` | Componente checkpoint |
| `src/components/ai/ProposalReview.tsx` | Componente revisione proposte |
| `src/routes/ai-assistant.tsx` | Pagina assistente AI |

---

## 5. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/AI-ASSISTANT.md` | Architettura assistente AI generale |
| `docs/AI-PIPELINE.md` | Pipeline di generazione dettagliata |
| `docs/AI-PHASE-CHECKPOINT.md` | Checkpoint obbligatorio |
| `docs/AI-PROPOSALS.md` | Sistema proposte e approvazione |
