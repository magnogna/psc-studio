# Pipeline di Generazione AI — OpenPSC Studio (FASE 4C)

Questo documento descrive la pipeline di generazione assistita del PSC implementata nella FASE 4C.

## Stato

Implementazione completata (FASE 4C).

---

## 1. Architettura della pipeline

La pipeline è composta da passaggi sequenziali, ciascuno con input, output, validazione e stato propri. L'esecuzione è gestita da `PipelineManager` (`src/lib/ai/pipeline/pipeline-manager.ts`).

### Passaggi della pipeline

| ID | Nome | Descrizione | Checkpoint obbligatorio |
|----|------|-------------|-------------------------|
| `brief` | Interpretazione intervento | Analisi descrizione utente e estrazione dati strutturati | No |
| `phase-selection` | Selezione fasi e lavorazioni | Proposta fasi dal catalogo condiviso | **SÌ** |
| `risk-generation` | Generazione rischi | Proposta rischi per fasi confermate | No |
| `measure-generation` | Generazione misure preventive | Proposta misure per rischi identificati | No |
| `equipment-selection` | Selezione attrezzature | Proposta macchinari, attrezzature, DPI, materiali | No |
| `interference-analysis` | Analisi interferenze | Individuazione interferenze tra fasi e attrezzature | No |
| `gantt-generation` | Generazione cronoprogramma | Proposta programmazione temporale | No |
| `section-generation` | Redazione sezioni descrittive | Proposta bozze sezioni PSC | No |
| `consistency-check` | Verifica coerenza | Verifica completezza e coerenza contenuti | No |

---

## 2. Stati della pipeline

| Stato | Descrizione |
|-------|-------------|
| `idle` | Pipeline non avviata |
| `running` | Pipeline in esecuzione |
| `paused` | Pipeline in pausa |
| `completed` | Pipeline completata |
| `error` | Errore durante esecuzione |
| `checkpoint-required` | In attesa di approvazione checkpoint |

---

## 3. Stati dei singoli passaggi

| Stato | Descrizione |
|-------|-------------|
| `pending` | In attesa di esecuzione |
| `in-progress` | In esecuzione |
| `completed` | Completato con successo |
| `blocked` | Bloccato da errore |
| `skipped` | Saltato |

---

## 4. Flusso di esecuzione

```
1. Utente avvia la pipeline
2. Passaggio "brief": analisi descrizione intervento
3. Passaggio "phase-selection": proposta fasi e lavorazioni
4. CHECKPOINT OBBLIGATORIO: approvazione fasi e lavorazioni
5. Passaggio "risk-generation": proposta rischi
6. Passaggio "measure-generation": proposta misure
7. Passaggio "equipment-selection": proposta attrezzature
8. Passaggio "interference-analysis": proposta interferenze
9. Passaggio "gantt-generation": proposta cronoprogramma
10. Passaggio "section-generation": proposta sezioni descrittive
11. Passaggio "consistency-check": verifica coerenza
12. Pipeline completata
```

---

## 5. Regole di transizione

- Un passaggio può iniziare solo se il passaggio precedente è completato
- Se un passaggio richiede checkpoint, il passaggio successivo è bloccato fino ad approvazione
- Un passaggio fallito blocca la pipeline in stato `error`
- La pipeline può essere resettata in qualsiasi momento
- Le modifiche a fasi già approvate riaprono il checkpoint e richiedono nuova approvazione

---

## 6. File implementati

| Percorso | Descrizione |
|----------|-------------|
| `src/lib/ai/pipeline/pipeline-manager.ts` | Gestore stato e transizioni |
| `src/lib/ai/pipeline/pipeline-types.ts` | Tipi della pipeline |

---

## 7. Limitazioni

- L'auto-avanzamento non è implementato (disattivato per impostazione predefinita)
- La persistenza degli stati di pipeline tra sessioni non è implementata (prevista per FASE 4D con cifratura vault)
- Il tracciamento dipendenze è di base (previsto esteso per FASE 4D)
