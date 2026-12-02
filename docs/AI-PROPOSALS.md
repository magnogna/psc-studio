# Sistema Proposte e Approvazione — OpenPSC Studio (FASE 4C)

Questo documento descrive il sistema di gestione delle proposte AI e del processo di approvazione professionale implementato nella FASE 4C.

## Stato

Implementazione completata (FASE 4C).

---

## 1. Principio

L'AI non modifica mai direttamente i dati definitivi del progetto. Tutte le generazioni sono trattate come **proposte temporanee** che richiedono approvazione esplicita da parte del professionista prima di diventare parte del progetto.

---

## 2. Stati delle proposte

| Stato | Descrizione |
|-------|-------------|
| `pending` | Proposta in attesa di revisione da parte dell'utente |
| `approved` | Approvato esplicitamente dall'utente, diventa parte del progetto |
| `rejected` | Rifiutato dall'utente, non entra nel progetto |
| `modified` | Modificato dall'utente prima dell'approvazione |
| `superseded` | Sostituito da una versione successiva |

---

## 3. Campi di una proposta

Ogni proposta contiene:

| Campo | Descrizione |
|-------|-------------|
| `id` | Identificativo univoco (UUID) |
| `type` | Tipologia (fase, rischio, misura, attrezzatura, DPI, materiale, procedura, Gantt, sezione) |
| `status` | Stato attuale della proposta |
| `source` | Provenienza (catalog, user, ai) |
| `catalogId` | Identificativo nel catalogo condiviso, se presente |
| `catalogVersion` | Versione del catalogo al momento della selezione |
| `data` | Contenuto della proposta |
| `justification` | Motivazione della proposta AI |
| `sources` | Riferimenti alle fonti utilizzate |
| `createdAt` | Data e ora di creazione |
| `reviewedAt` | Data e ora di revisione da parte utente |
| `reviewedBy` | Ruolo utente che ha revisionato |
| `parentId` | Identificativo della proposta genitore (es. fase per un rischio) |

---

## 4. Operazioni sulle proposte

| Operazione | Descrizione |
|------------|-------------|
| `createProposal` | Crea una nuova proposta in stato `pending` |
| `approveProposal` | Approva una proposta in stato `pending` |
| `rejectProposal` | Rifiuta una proposta in stato `pending` |
| `modifyProposal` | Modifica una proposta (diventa `modified`) |
| `approveModifiedProposal` | Approva una proposta modificata |
| `supersedeProposal` | Sostituisce una proposta con una nuova versione |

---

## 5. Gerarchia delle proposte

Le proposte possono avere relazioni genitore/figlio:

- Una fase lavorativa (genitore) può avere lavorazioni (figli)
- Un rischio (genitore) può avere misure preventive (figli)
- Una lavorazione (genitore) può avere attrezzature e DPI (figli)

Il sistema traccia queste relazioni tramite il campo `parentId`.

---

## 6. File implementati

| Percorso | Descrizione |
|----------|-------------|
| `src/lib/ai/proposals/proposal-manager.ts` | Gestore logica proposte |
| `src/lib/ai/proposals/proposal-types.ts` | Tipi dati proposte |
| `src/lib/ai/proposals/proposal-diff.ts` | Calcolo differenze proposte |
| `src/lib/ai/proposals/index.ts` | Esportazioni modulo |
| `src/components/ai/ProposalReview.tsx` | Componente UI revisione proposte |

---

## 7. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/AI-ASSISTANT.md` | Architettura assistente AI generale |
| `docs/AI-PHASE-CHECKPOINT.md` | Checkpoint obbligatorio fasi e lavorazioni |
| `docs/AI-SOURCES-AND-PROVENANCE.md` | Fonti e provenienza |
