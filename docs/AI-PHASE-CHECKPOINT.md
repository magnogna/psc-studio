# Checkpoint Obbligatorio: Fasi e Lavorazioni — OpenPSC Studio (FASE 4C)

Questo documento descrive il sistema di checkpoint obbligatorio per la selezione di fasi e lavorazioni nell'assistente AI di OpenPSC Studio.

## Stato

Implementazione completata (FASE 4C).

---

## 1. Principio

Il checkpoint obbligatorio è un requisito architetturale vincolante. L'AI non può procedere alla generazione di rischi, misure preventive, interferenze, attrezzature o Gantt senza che l'utente abbia approvato esplicitamente le fasi lavorative e le relative lavorazioni selezionate.

---

## 2. Flusso del checkpoint

```
1. AI propone fasi e lavorazioni basate sul brief
2. Pipeline si ferma (stato: checkpoint-required)
3. Schermata interattiva di verifica
4. Utente modifica selezioni
5. Utente clicca "Conferma fasi e lavorazioni e procedi"
6. Pipeline prosegue al passaggio successivo
```

---

## 3. Interfaccia del checkpoint

La schermata di checkpoint mostra:

- Checklist espandibile organizzata per fasi lavorative
- Ogni fase contiene le relative lavorazioni
- Per ogni elemento: nome, descrizione, identificativo catalogo, provenienza, motivazione, stato di selezione
- Pulsante "Conferma fasi e lavorazioni e procedi" per approvazione esplicita

---

## 4. Distinzione provenienza

Gli elementi sono etichettati visibilmente:

| Badge | Significato |
|-------|-------------|
| Catalogo | Elemento presente negli archivi JSON condivisi |
| Utente | Elemento aggiunto manualmente dall'utente |
| AI | Elemento proposto dall'AI non presente nel catalogo |

---

## 5. Azioni disponibili

L'utente può:

- Confermare o deselezionare una fase
- Confermare o deselezionare singole lavorazioni
- Aggiungere nuove fasi
- Aggiungere nuove lavorazioni
- Rimuovere elementi non pertinenti
- Modificare descrizioni
- Riordinare fasi e lavorazioni
- Consultare provenienza e motivazione
- Espandere e comprimere le fasi

---

## 6. Stati del checkpoint

| Stato | Descrizione |
|-------|-------------|
| `open` | Checkpoint aperto, in attesa di approvazione |
| `approved` | Checkpoint approvato, pipeline può procedere |
| `rejected` | Checkpoint rifiutato |

---

## 7. File implementati

| Percorso | Descrizione |
|----------|-------------|
| `src/lib/ai/checkpoint/phase-selection-manager.ts` | Gestore logica checkpoint |
| `src/lib/ai/checkpoint/phase-selection-types.ts` | Tipi dati checkpoint |
| `src/lib/ai/checkpoint/dependency-tracker.ts` | Tracciatore dipendenze |
| `src/lib/ai/checkpoint/index.ts` | Esportazioni modulo |
| `src/components/ai/PhaseSelectionCheckpoint.tsx` | Componente UI checkpoint |

---

## 8. Regole di approvazione

- **Vietato**: prosecuzione automatica dopo timeout
- **Vietato**: conferme implicite
- **Vietato**: generazione anticipata di contenuti successivi
- **Vietato**: modifiche automatiche alla selezione approvata
- **Vietato**: accettazione implicita di elementi proposti dall'AI
- **Obbligatorio**: azione esplicita "Conferma fasi e lavorazioni e procedi"
- **Obbligatorio**: distinzione visibile provenienza (catalogo/utente/AI)

---

## 9. Modifiche successive

Se l'utente modifica fasi o lavorazioni già approvate:

1. Il sistema identifica contenuti potenzialmente dipendenti
2. Segnala possibili incoerenze
3. Consente di riaprire il checkpoint
4. Non sovrascrive contenuti approvati o modificati manualmente
5. Non rigenera automaticamente contenuti downstream
6. Richiede nuova autorizzazione per rigenerazioni

---

## 10. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/AI-ASSISTANT.md` | Architettura assistente AI generale |
| `docs/AI-PIPELINE.md` | Pipeline di generazione |
| `docs/AI-PROPOSALS.md` | Sistema proposte e approvazione |
| `docs/AI-SOURCES-AND-PROVENANCE.md` | Fonti e provenienza |
