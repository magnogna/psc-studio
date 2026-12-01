# Flusso di Approvazione AI — PSC Studio (FASE 4A)

Questo documento descrive il sistema di approvazione e controllo professionale per i contenuti generati dall'intelligenza artificiale in PSC Studio.

## Stato

Documento di analisi e progettazione (FASE 4A). Nessuna implementazione del codice AI è stata effettuata in questa fase.

---

## 1. Principio centrale

L'AI è uno strumento di supporto alla redazione del PSC, **non un sistema autonomo di produzione e approvazione del documento**.

Il professionista (coordinatore della sicurezza) deve mantenere il controllo sull'intero processo. Ogni contenuto generato dall'AI è inizialmente una **proposta temporanea** che richiede approvazione esplicita prima di diventare parte definitiva del progetto.

---

## 2. Stati delle proposte

Ogni elemento generato o proposto dall'AI ha uno stato tra i seguenti:

| Stato | Descrizione |
|-------|-------------|
| `pending` | Proposta in attesa di revisione da parte dell'utente. |
| `approved` | Approvato esplicitamente dall'utente. Diventa parte del progetto. |
| `rejected` | Rifiutato dall'utente. Non entra nel progetto. |
| `modified` | Modificato dall'utente prima dell'approvazione. Diventa parte del progetto una volta approvato. |
| `superseded` | Sostituito da una versione successiva o da una modifica manuale. |

---

## 3. Checkpoint obbligatorio: fasi e lavorazioni

Questo passaggio è un **requisito architetturale vincolante** e non può essere aggirato da alcun percorso automatico della pipeline.

### 3.1 Quando scatta

Dopo che l'AI ha analizzato il brief dell'intervento e consultato gli archivi JSON condivisi, ha individuato le fasi lavorative pertinenti e le relative lavorazioni.

### 3.2 Comportamento

La pipeline si **ferma**. Non prosegue automaticamente alla generazione di rischi, misure, interferenze, Gantt o sezioni descrittive.

Viene presentata all'utente una **schermata di verifica e approvazione interattiva**.

### 3.3 Contenuto della schermata

La schermata mostra una checklist interattiva organizzata per fasi lavorative e relative lavorazioni.

Per ogni fase sono visualizzate:
- Nome della fase;
- Descrizione;
- Identificativo nel catalogo condiviso (se presente);
- Motivazione della selezione (se proposta dall'AI);
- Provenienza (catalogo / utente / AI);
- Eventuali criticità o informazioni da verificare.

Per ogni lavorazione associata alla fase:
- Nome della lavorazione;
- Descrizione;
- Provenienza.

### 3.4 Azioni consentite all'utente

L'utente deve poter:

| Azione | Descrizione |
|--------|-------------|
| Confermare una fase | Selezionare la fase per includerla nel progetto. |
| Deselezionare una fase | Rimuovere una fase proposta. |
| Confermare una lavorazione | Includere la lavorazione nella fase. |
| Deselezionare una lavorazione | Rimuovere una lavorazione. |
| Aggiungere fasi mancanti | Inserire nuove fasi non proposte. |
| Aggiungere lavorazioni mancanti | Inserire nuove lavorazioni. |
| Rimuovere elementi non pertinenti | Eliminare elementi proposti dall'AI non rilevanti. |
| Modificare descrizioni | Modificare i testi delle fasi o lavorazioni. |
| Riordinare fasi e lavorazioni | Cambiare l'ordine di esecuzione. |
| Espandere/comprimere fasi | Navigare il dettaglio di ogni fase. |
| Consultare provenienza | Vedere se l'elemento viene dal catalogo, dall'utente o dall'AI. |

### 3.5 Distinzione provenienza

La schermata deve distinguere chiaramente:

| Badge | Significato |
|-------|-------------|
| **Catalogo** | Elemento presente negli archivi JSON condivisi. |
| **Utente** | Elemento aggiunto manualmente dall'utente. |
| **AI** | Elemento proposto dall'AI perché non presente nel catalogo. |

Gli elementi proposti dall'AI devono essere chiaramente identificati e accompagnati da motivazione e fonti, quando si tratta di contenuti tecnici.

### 3.6 Conferma obbligatoria

Deve essere presente un'azione esplicita, ad esempio:

> **"Conferma fasi e lavorazioni e procedi"**

Soltanto dopo questa conferma l'AI può passare alla fase successiva (generazione rischi, misure, ecc.).

**Non sono ammesse:**
- Prosecuzione automatica dopo un timeout.
- Conferme implicite.
- Generazione anticipata di rischi e misure.
- Modifiche automatiche alla selezione approvata.
- Accettazione implicita di elementi proposti dall'AI.

La selezione confermata diventa la base di riferimento per tutte le successive elaborazioni.

---

## 4. Approvazione contenuti successivi

Dopo il checkpoint delle fasi, l'AI può proporre:

- Rischi e misure preventive;
- Macchinari, attrezzature, DPI, materiali;
- Interferenze;
- Programmazione temporale (Gantt);
- Sezioni descrittive del PSC.

Per ogni gruppo di contenuti:

1. L'AI genera proposte con stato `pending`.
2. Le proposte sono presentate all'utente per revisione.
3. L'utente può:
   - **Accettare un singolo elemento** → stato `approved`;
   - **Rifiutare un singolo elemento** → stato `rejected`;
   - **Modificare un singolo elemento** → stato `modified`, poi `approved`;
   - **Accettare un gruppo di elementi** → tutti `approved`;
   - **Rifiutare un'intera proposta** → tutti `rejected`;
   - **Confrontare differenze** rispetto ai contenuti esistenti;
   - **Richiedere una revisione** → nuova generazione con feedback utente.

L'AI **non modifica mai direttamente i dati definitivi del progetto**. Tutte le generazioni sono inizialmente proposte temporanee.

---

## 5. Gestione delle modifiche successive

Il sistema mantiene il collegamento tra fasi, lavorazioni e contenuti generati successivamente.

Se l'utente modifica in seguito una fase o una lavorazione già approvata, l'applicazione deve:

1. **Identificare i contenuti potenzialmente dipendenti** (rischi, misure, interferenze, attività Gantt, sezioni descrittive).
2. **Segnalare le possibili incoerenze** all'utente.
3. **Indicare quali contenuti potrebbero richiedere una revisione**.
4. **Consentire all'utente di scegliere** se richiedere una nuova elaborazione dell'AI per i contenuti dipendenti.

**Non deve:**
- Sovrascrivere automaticamente contenuti già approvati o modificati manualmente.
- Rigenerare automaticamente l'intero PSC.
- Modificare contenuti senza consenso esplicito.

### 5.1 Dependency tracker

Il sistema tiene traccia delle dipendenze:

```
Fase approvata → Rischi collegati → Misure collegate → Attività Gantt collegate → Sezioni descrittive collegate
```

Se un nodo viene modificato, i nodi dipendenti vengono contrassegnati come "da verificare".

---

## 6. Modello dati per proposte e approvazioni

### 6.1 Proposta generica

```typescript
interface AIProposal<T = unknown> {
  id: string;                     // UUID locale
  type: "phase" | "work-operation" | "risk" | "measure" | "equipment" | "ppe" | "material" | "procedure" | "gantt" | "section";
  status: ProposalStatus;         // pending, approved, rejected, modified, superseded
  source: "catalog" | "user" | "ai";
  catalogId?: string;             // ID elemento nel catalogo condiviso
  catalogVersion?: string;        // versione catalogo al momento della selezione
  data: T;                        // contenuto della proposta
  justification?: string;         // motivazione AI (se source === "ai")
  sources?: SourceReference[];    // riferimenti fonti
  createdAt: string;              // ISO 8601 UTC
  reviewedAt?: string;            // data revisione utente
}
```

### 6.2 Checkpoint fasi e lavorazioni

```typescript
interface PhaseSelectionCheckpoint {
  id: string;
  interventionDescription: string; // testo fornito dall'utente
  phases: PhaseProposal[];         // fasi selezionate/proposte
  status: "open" | "approved" | "rejected";
  approvedAt?: string;             // data conferma esplicita utente
  userModifications: boolean;      // true se utente ha modificato la selezione AI
}
```

### 6.3 Riferimento fonte

```typescript
interface SourceReference {
  authority: string;        // es. "INAIL", "Normattiva", "Produttore X"
  title: string;
  url?: string;
  version?: string;
  accessedAt: string;       // data consultazione
  pageOrSection?: string;
  contentSupported: string;
  license?: string;
  verified: boolean;        // true se fonte verificabile
}
```

---

## 7. Controllo professionale

### 7.1 Cosa l'AI NON deve mai dichiarare

L'AI non deve dichiarare che:

- Un PSC è conforme alla normativa;
- Un PSC è approvato da un ente certificatore;
- Un PSC è pronto per la firma;
- Una valutazione di rischio è definitiva o professionale.

### 7.2 Cosa l'AI deve sempre comunicare

Ogni contenuto generato deve essere accompagnato dall'avviso che richiede la valutazione del professionista competente.

---

## 8. Persistenza delle approvazioni

Le approvazioni e le proposte vengono memorizzate localmente (IndexedDB) insieme ai dati del progetto, non negli archivi condivisi pubblici.

Gli aggiornamenti dei cataloghi condivisi **non** modificano automaticamente gli elementi già approvati nei progetti locali.

---

## 9. File correlati

| Documento | Contenuto |
|-----------|-----------|
| `docs/AI-ARCHITECTURE.md` | Architettura di alto livello, moduli, principi |
| `docs/AI-DATA-FLOW.md` | Flussi dati tra applicazione, utente e OpenRouter |
| `docs/AI-PRIVACY-SECURITY.md` | Sicurezza, chiave API, consenso, privacy |
| `docs/AI-OPENROUTER-INTEGRATION.md` | Integrazione tecnica OpenRouter, modelli, output strutturati |

---

## 10. Conferma perimetro FASE 4A

Questo documento descrive solo il flusso di approvazione progettato. Nessuna implementazione del codice AI, nessun backend, nessun database remoto, nessuna nuova dipendenza installata, nessun dato reale inviato a servizi esterni.
